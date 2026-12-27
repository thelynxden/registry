import assert from "node:assert/strict";
import { before, test } from "node:test";
import { gzipSync } from "node:zlib";
import { pack } from "tar-stream";
import { administer } from "./admin.ts";
import { answerLogin, createSession, createToken, deleteToken, endSession, findAccount, finishLogin, sessionUser, signIn, startLogin, tokensOf, tokenUser, updateProfile, type User } from "./accounts.ts";
import { InvalidArchive, readArchive, readFile } from "./archive.ts";
import { type Database, local, postgres } from "./db.ts";
import { checksOf, countDownload, dependentsOf, detailsOf, latestOf, list, publish, siteSettings, topics, versionsOf } from "./packages.ts";
import { Refused } from "./refused.ts";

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
process.env.DEV_MAINTAINERS = "root";
const refused = (status: number) => (e: unknown) => e instanceof Refused && e.status === status;
const invalid = (part: string) => (e: unknown) => e instanceof InvalidArchive && e.message.includes(part);

let db: Database;
// In CI also against a real, empty Postgres server
before(async () => { db = process.env.TEST_DATABASE_URL ? await postgres(process.env.TEST_DATABASE_URL) : await local(); });
const upload = async (user: User, files: Files) => { const bytes = await tarball(files); return publish(db, user, await readArchive(bytes), bytes); };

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
  assert.deepEqual((await list(db, { q: "math" })).packages.map(s => [s.name, s.version]), [["maths", "1.10.0"]]);
  assert.deepEqual((await list(db, { q: "DOES shapes" })).packages.map(s => s.name), ["shapes"]);
  for (const odd of ["%", "_", "\\", "'; drop table users; --"]) assert.equal((await list(db, { q: odd })).total, 0);
  assert.equal((await list(db, { size: 1 })).total, 2);
});

test("sessions and tokens work until they end, and are not stored", async () => {
  const ada = await signIn(db, 1, "ada-renamed"), eve = await signIn(db, 2, "eve");
  const session = await createSession(db, ada);
  assert.deepEqual(await sessionUser(db, session), ada);
  assert.deepEqual([ada.login, ada.name, ada.verified, ada.maintainer], ["ada-renamed", "ada-renamed", false, false]);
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

test("a package's details come from its archive", async () => {
  const ada = await signIn(db, 1, "ada");
  const files = library("parsers"), main = "/** One. */\nexport integer one() { return 1; }\nexport integer two() { return 2; }\n/** Three. */\n@Json\nexport struct Three {}\nexport { one };\n";
  files["src/main.lynx"] = main;
  files["lynx.yaml"] = files["lynx.yaml"]!.replace("Source:", "  License: MIT\n  Repository: https://example.com/p\n  Keywords: [text, parsing, text]\nSource:");
  await upload(ada, files);
  const d = (await detailsOf(db, "parsers", "1.0.0"))!;
  assert.deepEqual([d.license, d.repository, d.keywords, d.exported, d.documented], ["MIT", "https://example.com/p", ["text", "parsing"], 3, 2]);
  assert.deepEqual(checksOf(d).filter(c => !c.passed).map(c => c.title), ["Has a README", "Documents what it exports"]);
  assert.deepEqual((await list(db, { keyword: "parsing" })).packages.map(p => p.name), ["parsers"]);
  assert.deepEqual(await topics(db), [{ keyword: "parsing", n: 1 }, { keyword: "text", n: 1 }]);
  const bytes = await tarball(files);
  assert.equal((await readFile(bytes, "src/main.lynx"))!.toString(), main);
  assert.equal(await readFile(bytes, "../secret"), null);
  for (const bad of ["Repository: javascript:alert(1)", "Repository: http://example.com", "Keywords: [Upper]", "Keywords: [aa, bb, cc, dd, ee, ff]"])
    await assert.rejects(readArchive(await tarball({ ...files, "lynx.yaml": library("p")["lynx.yaml"]!.replace("Source:", `  ${bad}\nSource:`) })), InvalidArchive);
  await countDownload(db, "parsers", "1.0.0"); await countDownload(db, "parsers", "1.0.0");
  assert.deepEqual((await list(db, { sort: "downloads", size: 1 })).packages.map(p => [p.name, p.downloads, p.owner.login]), [["parsers", 2, "ada"]]);
});

test("a computer signs in only after somebody approves its code, once", async () => {
  const ada = await signIn(db, 1, "ada");
  const { code, secret } = await startLogin(db, "laptop <b>", false);
  assert.match(code, /^[B-Z]{4}-[B-Z]{4}$/);
  assert.equal(await finishLogin(db, secret), null);
  await assert.rejects(finishLogin(db, "guess"), refused(410));
  await answerLogin(db, ada, code, true);
  await assert.rejects(answerLogin(db, await signIn(db, 2, "eve"), code, true), refused(410), "nobody else can take it over");
  const { token, user } = (await finishLogin(db, secret))!;
  assert.deepEqual([user.id, (await tokenUser(db, token))!.id], [ada.id, ada.id]);
  await assert.rejects(finishLogin(db, secret), refused(410));
  assert.equal((await tokensOf(db, ada))[0]!.name, "laptop b");
  const no = await startLogin(db, "x", false);
  await answerLogin(db, ada, no.code, false);
  await assert.rejects(finishLogin(db, no.secret), refused(410));
  const late = await startLogin(db, "x", false);
  await db.query("update logins set expires_at = now() - interval '1 second'");
  await assert.rejects(answerLogin(db, ada, late.code, true), refused(410));
});

test("only maintainers administer, and only with an admin sign-in", async () => {
  const ada = await signIn(db, 1, "ada"), root = await signIn(db, 9, "root");
  const asAdmin = await startLogin(db, "desk", true);
  await assert.rejects(answerLogin(db, ada, asAdmin.code, true), refused(403));
  await answerLogin(db, root, asAdmin.code, true);
  const { token } = (await finishLogin(db, asAdmin.secret))!;
  assert.equal(await tokenUser(db, token), null, "an admin token cannot publish");
  assert.equal((await tokenUser(db, token, true))!.login, "root");
  assert.equal(await tokenUser(db, await createToken(db, root, "normal"), true), null, "a normal token cannot administer");
  for (const action of ["overview", "verify"]) await assert.rejects(administer(db, ada, action, { account: "ada" }), refused(403));
  for (const action of ["constructor", "__proto__", "nope"]) await assert.rejects(administer(db, root, action, {}), refused(404));
  delete process.env.DEV_MAINTAINERS;
  assert.equal(await tokenUser(db, token, true), null, "a former maintainer's token does nothing");
  process.env.DEV_MAINTAINERS = "root";
});

test("maintainers verify, block, move, feature and remove", async () => {
  const root = await signIn(db, 9, "root"), run = (action: string, input = {}) => administer(db, root, action, input);
  const lynx = (await findAccount(db, "team:lynx"))!;
  assert.deepEqual([lynx.name, lynx.verified], ["Team Lynx", true]);
  await run("verify", { account: "ada" });
  assert.equal((await findAccount(db, "ADA"))!.verified, true);
  assert.deepEqual((await list(db, { verified: true })).total, 3);
  await run("unverify", { account: "ada" });
  assert.equal((await list(db, { verified: true })).total, 0);

  const { token } = await run("createToken", { account: "team:lynx", name: "releases" }) as { token: string }, team = (await tokenUser(db, token))!;
  await assert.rejects(run("createToken", { account: "ada", name: "x" }), refused(400), "nobody makes tokens for other people");
  await upload(team, library("official"));
  await run("addOwner", { package: "parsers", account: "team:lynx" });
  await run("removeOwner", { package: "parsers", account: "ada" });
  await assert.rejects(run("removeOwner", { package: "parsers", account: "team:lynx" }), refused(400));
  assert.deepEqual((await list(db, { owner: team, sort: "name" })).packages.map(p => p.name), ["official", "parsers"]);

  await run("feature", { package: "official" }); await run("announce", { text: "Hello" });
  assert.deepEqual(await siteSettings(db), { announcement: "Hello", featured: ["official"] });
  await run("announce");
  assert.equal((await siteSettings(db)).announcement, "");

  const eve = await signIn(db, 2, "eve"), session = await createSession(db, eve), hers = await createToken(db, eve, "t");
  await run("block", { account: "eve" });
  assert.deepEqual([await sessionUser(db, session), await tokenUser(db, hers)], [null, null]);
  await assert.rejects(signIn(db, 2, "eve"), refused(403));
  await assert.rejects(run("block", { account: "root" }), refused(400));

  await run("remove", { package: "maths", version: "1.10.0" });
  assert.equal((await list(db, { q: "maths" })).packages[0]!.version, "1.9.0", "lists show the version that is now the latest");
  const ada = await signIn(db, 1, "ada");
  await assert.rejects(upload(ada, library("maths", "1.10.0")), refused(409), "a removed version stays taken");
  await run("remove", { package: "official" });
  assert.equal((await versionsOf(db, "official")).length, 0);
  const log = await run("log") as { action: string; actor: string }[];
  assert.ok(log[0]!.action === "remove" && log[0]!.actor === "root" && !JSON.stringify(log).includes(token));
});

test("names cannot pretend to be the project, and a login has one owner", async () => {
  const ada = await signIn(db, 1, "ada");
  await updateProfile(db, ada, "  Ada   Lovelace ", "Maths.\nEngines.");
  assert.deepEqual([(await findAccount(db, "ada"))!.name, (await findAccount(db, "ada"))!.bio], ["Ada Lovelace", "Maths. Engines."]);
  for (const bad of ["Team Lynx", "teamlynx", "Lynx Team", "LYNX-TEAM", "Ｌｙｎｘ Team", "Ada ✓", "Ada (official)", "The official one", "Ada\u202e", "<b>", "x".repeat(41)]) await assert.rejects(updateProfile(db, ada, bad, ""), refused(400), bad);
  await updateProfile(db, ada, "", "");
  assert.equal((await findAccount(db, "ada"))!.name, "ada");
  const other = await signIn(db, 77, "Ada");
  assert.equal((await findAccount(db, "ada"))!.id, other.id, "GitHub gave the name to somebody else");
  assert.equal((await signIn(db, 1, "countess")).id, ada.id);
});
