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
}
export interface Requirement { name: string; version: string }

/** An archive the registry does not accept; the message goes to the publisher. */
export class InvalidArchive extends Error {}

export const NAME = /^[a-z][a-z0-9_-]*$/;
export const MAX_ARCHIVE = 4 * 1024 * 1024;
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

export async function readArchive(bytes: Buffer): Promise<Archive> {
  const texts = new Map<string, string>(), files: Archive["files"] = [], seen = new Set<string>();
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
      if (name === "lynx.yaml" || /^readme\.md$/i.test(name)) {
        const parts: Buffer[] = [];
        for await (const part of entry) parts.push(part as Buffer);
        texts.set(name === "lynx.yaml" ? name : "readme", Buffer.concat(parts).toString("utf8"));
      } else entry.resume();
    }
  } catch (error) {
    if (error instanceof InvalidArchive) throw error;
    return fail("the archive is broken");
  }
  const config = readConfig(texts.get("lynx.yaml") ?? fail("the archive has no lynx.yaml"));
  if (!seen.has(config.entry)) fail(`the module \`${config.entry}\` of \`Source.Entry\` is not in the package`);
  return {
    ...config, files,
    // Postgres text cannot hold NUL
    readme: (texts.get("readme") ?? "").replaceAll("\0", "").slice(0, MAX_README),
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
  const entry = String(source.Entry ?? "src/main.lynx").replace(/^\.\//, "");
  return { name, version, entry, dependencies, description: String(project.Description ?? "").replaceAll("\0", "").slice(0, 300) };
}
