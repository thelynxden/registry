// The registry protocol that Den speaks: docs/Registry.md in the lynx repository.
import { InvalidArchive, isVersion, MAX_ARCHIVE, NAME, readArchive } from "../../../../lib/archive.ts";
import { db } from "../../../../lib/db.ts";
import { archiveOf, publish, Refused, tokenUser, versionsOf } from "../../../../lib/registry.ts";

type Context = { params: Promise<{ name: string; file: string }> };
const text = (status: number, message: string) => new Response(message + "\n", { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
const versionIn = (file: string) => {
  const version = file.endsWith(".tar.gz") ? file.slice(0, -".tar.gz".length) : "";
  return isVersion(version) ? version : null;
};

export async function GET(_: Request, { params }: Context) {
  const { name, file } = await params;
  if (!NAME.test(name)) return text(404, "there is no such package");
  if (file === "index.json") {
    const versions = await versionsOf(await db(), name);
    if (!versions.length) return text(404, "there is no such package");
    const index = { name, versions: versions.toReversed().map(({ version, sha256, dependencies }) => ({ version, sha256, dependencies })) };
    // A new version shows within a minute
    return Response.json(index, { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } });
  }
  const version = versionIn(file);
  const found = version && await archiveOf(await db(), name, version);
  if (!found) return text(404, "there is no such version");
  return new Response(new Uint8Array(found.archive), {
    // Published versions never change
    headers: { "Content-Type": "application/gzip", "Cache-Control": "public, max-age=31536000, immutable", ETag: `"${found.sha256}"` },
  });
}

/** The body, or null when it is larger than an archive may be. */
async function read(request: Request): Promise<Buffer | null> {
  if (Number(request.headers.get("content-length")) > MAX_ARCHIVE) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > MAX_ARCHIVE) return null;
    parts.push(part);
  }
  return Buffer.concat(parts);
}

export async function PUT(request: Request, { params }: Context) {
  const { name, file } = await params;
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return text(401, "publishing needs a token: set LYNX_REGISTRY_TOKEN");
  const database = await db();
  const user = await tokenUser(database, token);
  if (!user) return text(401, "this token does not exist or was deleted");
  const version = versionIn(file);
  if (!version) return text(400, "the address must end with <name>/<version>.tar.gz");
  const bytes = await read(request);
  if (!bytes) return text(413, `the archive is larger than ${MAX_ARCHIVE / 1024 / 1024} MB`);
  try {
    const archive = await readArchive(bytes);
    if (archive.name !== name || archive.version !== version) return text(400, `lynx.yaml says \`${archive.name}\` ${archive.version}, but the address says \`${name}\` ${version}`);
    await publish(database, user, archive, bytes);
    return text(201, `published ${name} ${version}`);
  } catch (error) {
    if (error instanceof InvalidArchive) return text(422, error.message);
    if (error instanceof Refused) return text(error.status, error.message);
    throw error;
  }
}
