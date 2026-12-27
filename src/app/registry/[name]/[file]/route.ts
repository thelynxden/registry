// The registry protocol that Den speaks: docs/Registry.md in the lynx repository.
import { answer, authorized, read, text } from "../../../../lib/api.ts";
import { isVersion, MAX_ARCHIVE, NAME, readArchive } from "../../../../lib/archive.ts";
import { db } from "../../../../lib/db.ts";
import { archiveOf, countDownload, publish, versionsOf } from "../../../../lib/packages.ts";

type Context = { params: Promise<{ name: string; file: string }> };
const versionIn = (file: string) => {
  const version = file.endsWith(".tar.gz") ? file.slice(0, -".tar.gz".length) : "";
  return isVersion(version) ? version : null;
};

export async function GET(request: Request, { params }: Context) {
  const { name, file } = await params;
  if (!NAME.test(name)) return text(404, "there is no such package");
  const database = await db();
  if (file === "index.json") {
    const versions = await versionsOf(database, name);
    if (!versions.length) return text(404, "there is no such package");
    const index = { name, versions: versions.toReversed().map(({ version, sha256, dependencies }) => ({ version, sha256, dependencies })) };
    // A new version shows within a minute
    return Response.json(index, { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } });
  }
  const version = versionIn(file);
  const found = version && await archiveOf(database, name, version);
  if (!found) return text(404, "there is no such version");
  // Not kept by caches in between: a removed package must be gone, and downloads are counted here
  const headers = { "Content-Type": "application/gzip", "Cache-Control": "no-cache", ETag: `"${found.sha256}"` };
  if (request.headers.get("if-none-match") === headers.ETag) return new Response(null, { status: 304, headers });
  if (request.method === "GET") await countDownload(database, name, version);
  return new Response(new Uint8Array(found.archive), { headers });
}

export const PUT = (request: Request, { params }: Context) => answer(async () => {
  const { name, file } = await params, database = await db(), user = await authorized(database, request), version = versionIn(file);
  if (!version) return text(400, "the address must end with <name>/<version>.tar.gz");
  const bytes = await read(request, MAX_ARCHIVE);
  if (!bytes) return text(413, `the archive is larger than ${MAX_ARCHIVE / 1024 / 1024} MB`);
  const archive = await readArchive(bytes);
  if (archive.name !== name || archive.version !== version) return text(400, `lynx.yaml says \`${archive.name}\` ${archive.version}, but the address says \`${name}\` ${version}`);
  await publish(database, user, archive, bytes);
  return text(201, `published ${name} ${version}`);
});
