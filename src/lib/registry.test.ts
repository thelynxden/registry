import assert from "node:assert/strict";
import { before, test } from "node:test";
import { gzipSync } from "node:zlib";
import { pack } from "tar-stream";
import { InvalidArchive, readArchive } from "./archive.ts";
import { type Database, local, postgres } from "./db.ts";
import { createSession, createToken, deleteToken, dependentsOf, endSession, latestOf, publish, Refused, search, sessionUser, signIn, tokensOf, tokenUser, versionsOf } from "./registry.ts";

type Files = Record<string, string>;
async function tarball(files: Files, change?: (p: ReturnType<typeof pack>) => void) {
  const tar = pack();
  for (const [name, text] of Object.entries(files)) tar.entry({ name }, text);
  change?.(tar);
  tar.finalize();
  return gzipSync(Buffer.concat(await Array.fromAsync(tar as AsyncIterable<Buffer>)));
}
const yaml = (name: string, version = "1.0.0", rest = "") => `Project:\n  Name: ${name}\n  Version: ${version}\n  Description: Does ${name}\nSource:\n  Entry: src/main.lynx\nOutput:\n  Type: Library\n${rest}`;
const library = (name: string, version?: string, rest?: string): Files => ({ "lynx.yaml": yaml(name, version, rest), "src/main.lynx": "export integer one()\n{\n    return 1;\n}\n", "README.md": `# ${name}` });
const refused = (status: number) => (e: unknown) => e instanceof Refused && e.status === status;
const invalid = (part: string) => (e: unknown) => e instanceof InvalidArchive && e.message.includes(part);

let db: Database;
// In CI also against a real, empty Postgres server
before(async () => { db = process.env.TEST_DATABASE_URL ? await postgres(process.env.TEST_DATABASE_URL) : await local(); });
const upload = async (user: Awaited<ReturnType<typeof signIn>>, files: Files) => { const bytes = await tarball(files); return publish(db, user, await readArchive(bytes), bytes); };

test("an archive is read", async () => {
  const a = await readArchive(await tarball(library("text-tools", "1.2.0", "Dependencies:\n  - Name: strings\n    Version: 0.1.0\n")));
  assert.deepEqual([a.name, a.version, a.description, a.readme], ["text-tools", "1.2.0", "Does text-tools", "# text-tools"]);
  assert.deepEqual(a.dependencies, [{ name: "strings", version: "0.1.0" }]);
  assert.equal(a.files.length, 3);
});

test("archives that Den would not accept are refused", async () => {
  const bad = async (files: Files, part: string, change?: (p: ReturnType<typeof pack>) => void) => assert.rejects(readArchive(await tarball(files, change)), invalid(part));
  const ok = library("a");
  for (const name of ["../x", "/x", "a/../b", "c:x", "a\\b", "./x"]) await bad({ ...ok, [name]: "" }, "not a plain file");
  await bad(ok, "not a plain file", p => p.entry({ name: "link", type: "symlink", linkname: "/etc/passwd" }));
  await bad(ok, "twice", p => p.entry({ name: "README.md" }, "again"));
  await bad({ "src/main.lynx": "" }, "no lynx.yaml");
  await bad({ "lynx.yaml": yaml("a") }, "is not in the package");
  await bad({ ...ok, "lynx.yaml": "a: [" }, "not valid YAML");
  await bad({ ...ok, "lynx.yaml": "just text" }, "not a package name");
  await bad(library("Upper"), "not a package name");
  await bad(library("lynx"), "reserved");
  await bad(library("a", "v1.0.0"), "semantic version");
  await bad(library("a", "1.0.0+build"), "semantic version");
  await bad({ ...ok, "lynx.yaml": yaml("a").replace("Library", "Executable") }, "only libraries");
  await bad(library("a", "1.0.0", "Dependencies:\n  - Name: b\n    Path: ../b\n"), "directory or git");
  await bad(library("a", "1.0.0", "Dependencies:\n  - Name: a\n    Version: 1.0.0\n"), "itself");
  await assert.rejects(readArchive(Buffer.from("not gzip")), invalid("not a package archive"));
  await assert.rejects(readArchive(gzipSync(Buffer.alloc(40 * 1024 * 1024))), invalid("more than 32 MB"));
});

test("versions are published once, by their owner", async () => {
  const ada = await signIn(db, 1, "ada"), eve = await signIn(db, 2, "eve");
  await upload(ada, library("maths"));
  await assert.rejects(upload(ada, library("maths")), refused(409));
  await assert.rejects(upload(eve, library("maths", "9.0.0")), refused(403));
  for (const v of ["1.10.0", "1.9.0", "2.0.0-beta.1"]) await upload(ada, library("maths", v));
  const versions = await versionsOf(db, "maths");
  assert.deepEqual(versions.map(v => v.version), ["2.0.0-beta.1", "1.10.0", "1.9.0", "1.0.0"]);
  assert.equal(latestOf(versions)!.version, "1.10.0");
});

test("dependencies must be in the registry, and a refused package leaves nothing behind", async () => {
  const ada = await signIn(db, 1, "ada");
  const needs = (v: string) => library("shapes", "0.1.0", `Dependencies:\n  - Name: maths\n    Version: ${v}\n`);
  await assert.rejects(upload(ada, needs("7.0.0")), invalid("not in the registry"));
  assert.equal((await db.query("select 1 from packages where name = 'shapes'")).rows.length, 0);
  await upload(ada, needs("1.0.0"));
  assert.deepEqual(await dependentsOf(db, "maths"), ["shapes"]);
});

test("search looks at names and descriptions, and takes odd input as text", async () => {
  assert.deepEqual((await search(db, "math")).map(s => [s.name, s.version]), [["maths", "1.10.0"]]);
  assert.deepEqual((await search(db, "DOES shapes")).map(s => s.name), ["shapes"]);
  for (const odd of ["%", "_", "\\", "'; drop table users; --", ""]) assert.deepEqual(await search(db, odd), []);
});

test("sessions and tokens work until they end, and are not stored", async () => {
  const ada = await signIn(db, 1, "ada-renamed"), eve = await signIn(db, 2, "eve");
  const session = await createSession(db, ada);
  assert.deepEqual(await sessionUser(db, session), { id: ada.id, login: "ada-renamed" });
  await endSession(db, session);
  assert.equal(await sessionUser(db, session), null);
  const token = await createToken(db, ada, " laptop ");
  assert.equal((await tokenUser(db, token))!.id, ada.id);
  const [listed] = await tokensOf(db, ada);
  assert.ok(listed!.name === "laptop" && listed!.last_used_at && !JSON.stringify(await db.query("select * from tokens")).includes(token));
  await deleteToken(db, eve, listed!.id);
  assert.ok(await tokenUser(db, token), "somebody else cannot delete it");
  await deleteToken(db, ada, listed!.id);
  assert.equal(await tokenUser(db, token), null);
  await assert.rejects(createToken(db, ada, "  "), refused(400));
});
