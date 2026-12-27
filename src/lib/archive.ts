import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import semver from "semver";
import { extract } from "tar-stream";
import { parse } from "yaml";

/** What the registry reads from a published archive (docs/Registry.md in the lynx repository). */
export interface Archive {
  name: string; version: string; description: string; entry: string; readme: string;
  dependencies: Requirement[]; files: { path: string; size: number }[]; sha256: string;
  license: string; repository: string; keywords: string[];
  /** How many declarations the Lynx files export, and how many of these have a documentation comment. */
  exported: number; documented: number;
}
export interface Requirement { name: string; version: string }

/** An archive the registry does not accept; the message goes to the publisher. */
export class InvalidArchive extends Error {}

export const NAME = /^[a-z][a-z0-9_-]*$/;
export const MAX_ARCHIVE = 4 * 1024 * 1024;
export const KEYWORD = /^[a-z0-9][a-z0-9-]{1,23}$/;
const MAX_UNPACKED = 32 * 1024 * 1024, MAX_FILES = 2000, MAX_README = 256 * 1024, MAX_NAME = 64;
/** Names that would be taken for the language's own. */
const RESERVED = new Set(["lynx", "lynxc", "den", "core", "stdlib", "std"]);

const fail = (message: string): never => { throw new InvalidArchive(message); };

export function checkName(name: string) {
  if (!NAME.test(name)) fail(`\`${name}\` is not a package name: use lowercase letters, digits, \`-\` and \`_\`, starting with a letter`);
  if (name.length > MAX_NAME) fail(`package names have at most ${MAX_NAME} characters`);
  if (RESERVED.has(name)) fail(`the name \`${name}\` is reserved`);
}

/** A semantic version, without `v` or build metadata: two versions that differ only there are equal. */
export const isVersion = (text: string) => semver.valid(text) === text;

/** Every file of an archive, with the content of those that `wanted` picks. */
async function unpackArchive(bytes: Buffer, wanted: (path: string) => boolean) {
  const texts = new Map<string, Buffer>(), files: Archive["files"] = [], seen = new Set<string>();
  let tar: Buffer;
  try {
    tar = await promisify(gunzip)(bytes, { maxOutputLength: MAX_UNPACKED });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") return fail(`the package has more than ${MAX_UNPACKED / 1024 / 1024} MB of files`);
    return fail("this is not a package archive (a gzip-compressed tar)");
  }
  const unpack = extract();
  Readable.from([tar]).on("error", () => {}).pipe(unpack);
  try {
    for await (const entry of unpack) {
      const { name, type, size = 0 } = entry.header;
      // The same rules as Den's, which refuses to unpack anything else
      if (type !== "file" || !name || /[\\:\0]/.test(name) || name.split("/").some(part => part === "" || part === "." || part === "..")) fail(`the archive has an entry that is not a plain file in the package: ${JSON.stringify(name)}`);
      if (seen.has(name)) fail(`the archive has \`${name}\` twice`);
      seen.add(name);
      files.push({ path: name, size });
      if (files.length > MAX_FILES) fail(`the package has more than ${MAX_FILES} files`);
      if (wanted(name)) {
        const parts: Buffer[] = [];
        for await (const part of entry) parts.push(part as Buffer);
        texts.set(name, Buffer.concat(parts));
      } else entry.resume();
    }
  } catch (error) {
    if (error instanceof InvalidArchive) throw error;
    return fail("the archive is broken");
  }
  return { files, seen, texts };
}

/** One file of a published archive; null when it has no such file. */
export async function readFile(archive: Uint8Array, path: string): Promise<Buffer | null> {
  return (await unpackArchive(Buffer.from(archive), name => name === path)).texts.get(path) ?? null;
}

const EXPORT = /(\*\/\s*(?:@\w+(?:\([^)\n]{0,200}\))?\s*)*)?^export\s+(?!\{)/gm;

export async function readArchive(bytes: Buffer): Promise<Archive> {
  const isReadme = (name: string) => /^readme\.md$/i.test(name);
  const { files, seen, texts } = await unpackArchive(bytes, name => name === "lynx.yaml" || isReadme(name) || name.endsWith(".lynx"));
  const config = readConfig(texts.get("lynx.yaml")?.toString("utf8") ?? fail("the archive has no lynx.yaml"));
  let exported = 0, documented = 0;
  for (const [name, text] of texts) if (name.endsWith(".lynx")) for (const m of text.toString("utf8").matchAll(EXPORT)) { exported++; if (m[1]) documented++; }
  const readme = [...texts].find(([name]) => isReadme(name))?.[1].toString("utf8") ?? "";
  if (!seen.has(config.entry)) fail(`the module \`${config.entry}\` of \`Source.Entry\` is not in the package`);
  return {
    ...config, files, exported, documented,
    // Postgres text cannot hold NUL
    readme: readme.replaceAll("\0", "").slice(0, MAX_README),
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

function readConfig(text: string) {
  let yaml: unknown;
  try { yaml = parse(text); } catch { return fail("lynx.yaml is not valid YAML"); }
  const map = (value: unknown) => (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const project = map(map(yaml).Project), source = map(map(yaml).Source), output = map(map(yaml).Output);
  const name = String(project.Name ?? ""), version = String(project.Version ?? "");
  checkName(name);
  if (!isVersion(version)) fail(`\`Project.Version\` is \`${version}\`, which is not a semantic version such as 1.2.0`);
  if (output.Type !== "Library") fail("only libraries can be published: set `Output: Type: Library` in lynx.yaml");
  const listed = map(yaml).Dependencies ?? [];
  if (!Array.isArray(listed)) return fail("`Dependencies` in lynx.yaml is not a list");
  const dependencies = listed.map((item): Requirement => {
    const dependency = map(item), of = String(dependency.Name ?? "");
    if (dependency.Path !== undefined || dependency.Git !== undefined) fail(`\`${of}\` comes from a directory or git; a published package can only depend on registry packages`);
    const minimum = String(dependency.Version ?? "");
    if (!NAME.test(of) || !isVersion(minimum)) fail(`the dependency \`${of}\` needs a name and a version`);
    if (of === name) fail("a package cannot depend on itself");
    return { name: of, version: minimum };
  });
  const words = Array.isArray(project.Keywords) ? project.Keywords.map(String) : [];
  if (words.length > 5) fail("a package has at most 5 keywords");
  for (const word of words) if (!KEYWORD.test(word)) fail(`\`${word}\` is not a keyword: use 2 to 24 lowercase letters, digits and \`-\``);
  const repository = String(project.Repository ?? "");
  if (repository && !/^https:\/\/[^\s"'<>]{3,200}$/.test(repository)) fail("`Project.Repository` must be an https:// address");
  const license = String(project.License ?? "").replaceAll("\0", "").slice(0, 80);
  const entry = String(source.Entry ?? "src/main.lynx").replace(/^\.\//, "");
  return { name, version, entry, dependencies, license, repository, keywords: [...new Set(words)], description: String(project.Description ?? "").replaceAll("\0", "").slice(0, 300) };
}
