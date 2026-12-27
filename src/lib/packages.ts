import semver from "semver";
import { ACCOUNT, type Account, type User } from "./accounts.ts";
import { type Archive, InvalidArchive, type Requirement } from "./archive.ts";
import type { Database, Queries } from "./db.ts";
import { Refused } from "./refused.ts";

const PUBLISHES_PER_HOUR = 60;

/** The version to show and to install: the highest, but a prerelease only when there is nothing else. `versions` starts with the highest. */
export const latestOf = <T extends { version: string }>(versions: T[]) => versions.find(v => !semver.prerelease(v.version)) ?? versions[0];
const highestFirst = <T extends { version: string }>(rows: T[]) => rows.sort((a, b) => semver.rcompare(a.version, b.version));

/** Copies what lists show from a package's latest version. A package without versions is deleted, and its name is free again. */
export async function refreshPackage(q: Queries, name: string) {
  const latest = latestOf(highestFirst((await q.query<{ version: string }>("select version from versions where package = $1", [name])).rows));
  if (latest) return void await q.query(
    "update packages p set latest = v.version, description = v.description, keywords = v.keywords, updated_at = v.published_at from versions v where p.name = $1 and v.package = $1 and v.version = $2", [name, latest.version]);
  for (const statement of ["delete from owners where package = $1", "delete from downloads where package = $1", "delete from packages where name = $1"]) await q.query(statement, [name]);
}
/** Packages from before `packages` had these columns. */
export async function refreshPackages(q: Queries) {
  for (const { name } of (await q.query<{ name: string }>("select name from packages where latest is null")).rows) await refreshPackage(q, name);
}

/** Adds a version. The first account to publish a name owns it. */
export function publish(db: Database, user: User, archive: Archive, bytes: Buffer): Promise<void> {
  return db.transaction(async q => {
    const recent = await q.query<{ n: number }>("select count(*)::int as n from versions where published_by = $1 and published_at > now() - interval '1 hour'", [user.id]);
    if (recent.rows[0]!.n >= PUBLISHES_PER_HOUR) throw new Refused(429, "you published many versions in the last hour; try again later");
    const created = await q.query("insert into packages (name) values ($1) on conflict do nothing returning name", [archive.name]);
    if (created.rows.length) await q.query("insert into owners (package, user_id) values ($1, $2)", [archive.name, user.id]);
    const owned = await q.query("select 1 from owners where package = $1 and user_id = $2", [archive.name, user.id]);
    if (!owned.rows.length) throw new Refused(403, `\`${archive.name}\` belongs to somebody else; choose another name`);
    for (const { name, version } of archive.dependencies) {
      const { rows } = await q.query("select 1 from versions where package = $1 and version = $2", [name, version]);
      if (!rows.length) throw new InvalidArchive(`the dependency \`${name}\` ${version} is not in the registry`);
    }
    if ((await q.query("select 1 from removed where package = $1 and version = $2", [archive.name, archive.version])).rows.length)
      throw new Refused(409, `\`${archive.name}\` ${archive.version} was removed; publish a new version instead`);
    const a = archive, added = await q.query(
      `insert into versions (package, version, sha256, description, readme, entry, dependencies, files, size, archive, published_by, license, repository, keywords, exported, documented)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) on conflict do nothing returning version`,
      [a.name, a.version, a.sha256, a.description, a.readme, a.entry, JSON.stringify(a.dependencies), JSON.stringify(a.files), bytes.length, bytes, user.id, a.license, a.repository, JSON.stringify(a.keywords), a.exported, a.documented]);
    if (!added.rows.length) throw new Refused(409, `\`${a.name}\` ${a.version} is already published`);
    await refreshPackage(q, a.name);
  });
}

export interface Version { version: string; sha256: string; dependencies: Requirement[]; size: number; published_at: Date; publisher: Account }
/** Every version of a package, highest first; empty when there is no such package. */
export async function versionsOf(db: Queries, name: string): Promise<Version[]> {
  return highestFirst((await db.query<Version>(`select v.version, v.sha256, v.dependencies, v.size, v.published_at, ${ACCOUNT} as publisher from versions v join users u on u.id = v.published_by where v.package = $1`, [name])).rows);
}
export async function archiveOf(db: Queries, name: string, version: string): Promise<{ archive: Uint8Array; sha256: string } | null> {
  return (await db.query<{ archive: Uint8Array; sha256: string }>("select archive, sha256 from versions where package = $1 and version = $2", [name, version])).rows[0] ?? null;
}
export interface Details { description: string; readme: string; entry: string; files: { path: string; size: number }[]; license: string; repository: string; keywords: string[]; exported: number | null; documented: number | null }
export async function detailsOf(db: Queries, name: string, version: string): Promise<Details | null> {
  return (await db.query<Details>("select description, readme, entry, files, license, repository, keywords, exported, documented from versions where package = $1 and version = $2", [name, version])).rows[0] ?? null;
}
export const ownersOf = async (db: Queries, name: string) =>
  (await db.query<{ owner: Account }>(`select ${ACCOUNT} as owner from owners o join users u on u.id = o.user_id where o.package = $1 order by u.login`, [name])).rows.map(r => r.owner);
export const dependentsOf = async (db: Queries, name: string) =>
  (await db.query<{ name: string }>("select p.name from packages p join versions v on v.package = p.name and v.version = p.latest where v.dependencies @> $1::jsonb order by p.name limit 100", [JSON.stringify([{ name }])])).rows.map(r => r.name);

/** Den keeps what it downloads, so this counts computers and CI runs, not builds. */
export const countDownload = (db: Queries, name: string, version: string) =>
  db.query("insert into downloads (package, version, day, count) values ($1, $2, current_date, 1) on conflict (package, version, day) do update set count = downloads.count + 1", [name, version]);
export const downloadsOf = async (db: Queries, name: string) =>
  (await db.query<{ n: number }>("select coalesce(sum(count), 0)::int as n from downloads where package = $1 and day > current_date - 30", [name])).rows[0]!.n;

export interface Check { title: string; passed: boolean; help: string }
/** Simple facts that make a package easier to trust and use. */
export function checksOf(d: Details): Check[] {
  const checks = [
    { title: "Has a README", passed: d.readme.trim().length > 40, help: "Add a README.md that shows how to use the package." },
    { title: "Has a description", passed: d.description.trim() !== "", help: "Set Project.Description in lynx.yaml." },
    { title: "Names its license", passed: d.license !== "", help: "Set Project.License, for example to MIT." },
    { title: "Links to its source", passed: d.repository !== "", help: "Set Project.Repository to an https:// address." },
    { title: "Has keywords", passed: d.keywords.length > 0, help: "Set Project.Keywords, so that people find it by topic." },
  ];
  // Unknown for versions from before it was counted
  if (d.exported) checks.push({ title: "Documents what it exports", passed: d.documented! / d.exported >= 0.8, help: `${d.documented} of ${d.exported} exported declarations have a /** comment */.` });
  return checks;
}

export interface Summary { name: string; version: string; description: string; keywords: string[]; published_at: Date; owner: Account; downloads: number }
export interface Filter { q?: string; keyword?: string; verified?: boolean; sort?: "new" | "name" | "downloads"; owner?: { kind: string; login: string }; names?: string[]; page?: number; size?: number }
export const PAGE = 25;
/** One page of packages, and how many there are on all pages. */
export async function list(db: Queries, filter: Filter): Promise<{ packages: Summary[]; total: number }> {
  const values: unknown[] = [], where = ["p.latest is not null"], value = (v: unknown) => `$${values.push(v)}`;
  const words = (filter.q ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6), like = (w: string) => w.replace(/[\\%_]/g, "\\$&");
  for (const word of words) { const at = value(`%${like(word)}%`); where.push(`(p.name like ${at} or lower(p.description) like ${at} or p.keywords::text like ${at})`); }
  if (filter.keyword) where.push(`p.keywords @> ${value(JSON.stringify([filter.keyword]))}::jsonb`);
  if (filter.names) where.push(`p.name = any(${value(filter.names)}::text[])`);
  if (filter.verified) where.push("exists (select 1 from owners o join users u on u.id = o.user_id where o.package = p.name and u.verified_at is not null)");
  if (filter.owner) where.push(`exists (select 1 from owners o join users u on u.id = o.user_id where o.package = p.name and u.kind = ${value(filter.owner.kind)} and lower(u.login) = lower(${value(filter.owner.login)}))`);
  const total = (await db.query<{ n: number }>(`select count(*)::int as n from packages p where ${where.join(" and ")}`, values)).rows[0]!.n;
  let order = { name: "p.name", downloads: "downloads desc, p.name", new: "p.updated_at desc, p.name" }[filter.sort ?? "new"];
  if (words.length && !filter.sort) { const exact = value(words.join("-")), start = value(`${like(words[0]!)}%`), inside = value(`%${like(words[0]!)}%`); order = `case when p.name = ${exact} then 0 when p.name like ${start} then 1 when p.name like ${inside} then 2 else 3 end, p.name`; }
  const size = filter.size ?? PAGE;
  // The owner that a list names: a verified one first
  const { rows } = await db.query<Summary>(`
    select p.name, p.latest as version, p.description, p.keywords, p.updated_at as published_at,
      (select ${ACCOUNT} from owners o join users u on u.id = o.user_id where o.package = p.name order by u.verified_at is null, u.id limit 1) as owner,
      (select coalesce(sum(d.count), 0)::int from downloads d where d.package = p.name and d.day > current_date - 30) as downloads
    from packages p where ${where.join(" and ")} order by ${order} limit ${size} offset ${Math.max(0, (filter.page ?? 1) - 1) * size}`, values);
  return { packages: rows, total };
}
export const topics = async (db: Queries, limit = 12) =>
  (await db.query<{ keyword: string; n: number }>("select k as keyword, count(*)::int as n from packages, jsonb_array_elements_text(keywords) k group by k order by n desc, k limit $1", [limit])).rows;

export interface SiteSettings { announcement: string; featured: string[] }
export async function siteSettings(db: Queries): Promise<SiteSettings> {
  const found = Object.fromEntries((await db.query<{ key: string; value: unknown }>("select key, value from settings")).rows.map(r => [r.key, r.value]));
  return { announcement: typeof found.announcement === "string" ? found.announcement : "", featured: Array.isArray(found.featured) ? found.featured.map(String) : [] };
}
