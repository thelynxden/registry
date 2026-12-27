import semver from "semver";
import { type Archive, InvalidArchive, type Requirement } from "./archive.ts";
import type { Database, Queries } from "./db.ts";
import { hashOf, secret } from "./secrets.ts";

export interface User { id: number; login: string }

/** A request the registry refuses, with the HTTP status that says why. */
export class Refused extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const MAX_TOKENS = 20, PUBLISHES_PER_HOUR = 60;

/** `github_id` stays the same when somebody renames their account. */
export async function signIn(db: Database, githubId: number, login: string): Promise<User> {
  const { rows } = await db.query<User>(
    "insert into users (github_id, login) values ($1, $2) on conflict (github_id) do update set login = excluded.login returning id::int, login", [githubId, login]);
  return rows[0]!;
}

export const SESSION_DAYS = 30;
export async function createSession(db: Database, user: User): Promise<string> {
  const session = secret();
  await db.query("delete from sessions where expires_at < now()");
  await db.query("insert into sessions (hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))", [hashOf(session), user.id, SESSION_DAYS]);
  return session;
}
export async function sessionUser(db: Database, session: string): Promise<User | null> {
  const { rows } = await db.query<User>("select u.id::int, u.login from sessions s join users u on u.id = s.user_id where s.hash = $1 and s.expires_at > now()", [hashOf(session)]);
  return rows[0] ?? null;
}
export const endSession = (db: Database, session: string) => db.query("delete from sessions where hash = $1", [hashOf(session)]);

export interface Token { id: number; name: string; ending: string; created_at: Date; last_used_at: Date | null }
/** The token itself is only ever returned here. */
export async function createToken(db: Database, user: User, name: string): Promise<string> {
  const title = name.trim().slice(0, 60);
  if (!title) throw new Refused(400, "Give the token a name, such as the computer it is for.");
  if ((await tokensOf(db, user)).length >= MAX_TOKENS) throw new Refused(400, `You have ${MAX_TOKENS} tokens. Delete one you no longer use first.`);
  const token = `den_${secret()}`;
  await db.query("insert into tokens (user_id, name, hash, ending) values ($1, $2, $3, $4)", [user.id, title, hashOf(token), token.slice(-4)]);
  return token;
}
export const tokensOf = async (db: Database, user: User) =>
  (await db.query<Token>("select id::int, name, ending, created_at, last_used_at from tokens where user_id = $1 order by id desc", [user.id])).rows;
export const deleteToken = (db: Database, user: User, id: number) => db.query("delete from tokens where id = $1 and user_id = $2", [id, user.id]);
export async function tokenUser(db: Database, token: string): Promise<User | null> {
  const { rows } = await db.query<User>("update tokens t set last_used_at = now() from users u where t.hash = $1 and u.id = t.user_id returning u.id::int, u.login", [hashOf(token)]);
  return rows[0] ?? null;
}

/** Adds a version. The first person to publish a name owns it. */
export function publish(db: Database, user: User, archive: Archive, bytes: Buffer): Promise<void> {
  return db.transaction(async q => {
    const recent = await q.query<{ n: number }>("select count(*)::int as n from versions where published_by = $1 and published_at > now() - interval '1 hour'", [user.id]);
    if (recent.rows[0]!.n >= PUBLISHES_PER_HOUR) throw new Refused(429, "you published many versions in the last hour; try again later");
    const created = await q.query("insert into packages (name) values ($1) on conflict do nothing returning name", [archive.name]);
    if (created.rows.length) await q.query("insert into owners (package, user_id) values ($1, $2)", [archive.name, user.id]);
    const owned = await q.query("select 1 from owners where package = $1 and user_id = $2", [archive.name, user.id]);
    if (!owned.rows.length) throw new Refused(403, `\`${archive.name}\` belongs to somebody else; choose another name`);
    await requireAll(q, archive.dependencies);
    const added = await q.query(
      `insert into versions (package, version, sha256, description, readme, entry, dependencies, files, size, archive, published_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) on conflict do nothing returning version`,
      [archive.name, archive.version, archive.sha256, archive.description, archive.readme, archive.entry, JSON.stringify(archive.dependencies), JSON.stringify(archive.files), bytes.length, bytes, user.id]);
    if (!added.rows.length) throw new Refused(409, `\`${archive.name}\` ${archive.version} is already published`);
  });
}

async function requireAll(q: Queries, dependencies: Requirement[]) {
  for (const { name, version } of dependencies) {
    const { rows } = await q.query("select 1 from versions where package = $1 and version = $2", [name, version]);
    if (!rows.length) throw new InvalidArchive(`the dependency \`${name}\` ${version} is not in the registry`);
  }
}

export interface Version { version: string; sha256: string; dependencies: Requirement[]; size: number; published_at: Date; publisher: string }
/** Every version of a package, newest version first; empty when there is no such package. */
export async function versionsOf(db: Database, name: string): Promise<Version[]> {
  const { rows } = await db.query<Version>("select v.version, v.sha256, v.dependencies, v.size, v.published_at, u.login as publisher from versions v join users u on u.id = v.published_by where v.package = $1", [name]);
  return rows.sort((a, b) => semver.rcompare(a.version, b.version));
}
/** The version to show and to install: the highest, but a prerelease only when there is nothing else. */
export const latestOf = <T extends { version: string }>(versions: T[]) => versions.find(v => !semver.prerelease(v.version)) ?? versions[0];

export async function archiveOf(db: Database, name: string, version: string): Promise<{ archive: Uint8Array; sha256: string } | null> {
  const { rows } = await db.query<{ archive: Uint8Array; sha256: string }>("select archive, sha256 from versions where package = $1 and version = $2", [name, version]);
  return rows[0] ?? null;
}

export interface Details { description: string; readme: string; entry: string; files: { path: string; size: number }[] }
export async function detailsOf(db: Database, name: string, version: string): Promise<Details | null> {
  const { rows } = await db.query<Details>("select description, readme, entry, files from versions where package = $1 and version = $2", [name, version]);
  return rows[0] ?? null;
}
export const ownersOf = async (db: Database, name: string) =>
  (await db.query<{ login: string }>("select u.login from owners o join users u on u.id = o.user_id where o.package = $1 order by u.login", [name])).rows.map(r => r.login);
export const dependentsOf = async (db: Database, name: string) =>
  (await db.query<{ package: string }>("select distinct package from versions where dependencies @> $1::jsonb order by package limit 50", [JSON.stringify([{ name }])])).rows.map(r => r.package);

export interface Summary { name: string; version: string; description: string; published_at: Date }
/** One line for each package, from its latest version. */
function summarize(rows: Summary[]): Summary[] {
  const groups = Map.groupBy(rows, r => r.name);
  return [...groups.values()].map(list => latestOf(list.sort((a, b) => semver.rcompare(a.version, b.version)))!);
}
const SUMMARY = "select package as name, version, description, published_at from versions";

export async function search(db: Database, text: string, limit = 50): Promise<Summary[]> {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return [];
  // Every word is in the name or in a description
  const like = words.map(w => `%${w.replace(/[\\%_]/g, "\\$&")}%`);
  const where = like.map((_, i) => `(v.package like $${i + 1} or lower(v.description) like $${i + 1})`).join(" and ");
  const { rows } = await db.query<Summary>(`${SUMMARY} where package in (select v.package from versions v where ${where} limit 500)`, like);
  const rank = (s: Summary) => s.name === words.join("-") || s.name === words[0] ? 0 : s.name.startsWith(words[0]!) ? 1 : words.some(w => s.name.includes(w)) ? 2 : 3;
  return summarize(rows).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, limit);
}
export async function newest(db: Database, limit = 8): Promise<Summary[]> {
  const { rows } = await db.query<Summary>(`${SUMMARY} where package in (select package from versions group by package order by max(published_at) desc limit $1)`, [limit]);
  return summarize(rows).sort((a, b) => +b.published_at - +a.published_at);
}
export async function packagesOf(db: Database, user: User): Promise<Summary[]> {
  const { rows } = await db.query<Summary>(`${SUMMARY} where package in (select package from owners where user_id = $1)`, [user.id]);
  return summarize(rows).sort((a, b) => a.name.localeCompare(b.name));
}
