// What maintainers can do, through the command line tool in admin/. Every change is written to `audit`.
import { ACCOUNT, type Account, createToken, deleteToken, findAccount, tokensOf, type User } from "./accounts.ts";
import { NAME } from "./archive.ts";
import type { Database, Queries } from "./db.ts";
import { dependentsOf, downloadsOf, list, ownersOf, refreshPackage, siteSettings, versionsOf } from "./packages.ts";
import { Refused } from "./refused.ts";

type Input = Record<string, unknown>;
type Command = (q: Queries, input: Input, by: User) => Promise<unknown>;

function text(input: Input, key: string, max = 200): string {
  const value = input[key];
  if (typeof value !== "string" || !value.trim()) throw new Refused(400, `\`${key}\` is missing`);
  if (value.length > max) throw new Refused(400, `\`${key}\` has more than ${max} characters`);
  return value.replaceAll("\0", "").trim();
}
async function account(q: Queries, input: Input): Promise<User> {
  const name = text(input, "account");
  return await findAccount(q, name) ?? fail(404, `there is no account \`${name}\`; people appear here after they sign in once, and teams are written team:name`);
}
async function packageName(q: Queries, input: Input): Promise<string> {
  const name = text(input, "package");
  if (!(await q.query("select 1 from packages where name = $1", [name])).rows.length) fail(404, `there is no package \`${name}\``);
  return name;
}
const fail = (status: number, message: string): never => { throw new Refused(status, message); };
const count = async (q: Queries, sql: string) => (await q.query<{ n: number }>(`select count(*)::int as n from ${sql}`)).rows[0]!.n;
const set = (q: Queries, key: string, value: unknown) => q.query("insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value", [key, JSON.stringify(value)]);
const label = (u: { kind: string; login: string }) => u.kind === "team" ? `team:${u.login}` : u.login;

/** Commands that only look. */
const READ: Record<string, Command> = {
  async overview(q) {
    const [people, teams, verified, packages, versions, downloads, site] = await Promise.all([
      count(q, "users where kind = 'person'"), count(q, "users where kind = 'team'"), count(q, "users where verified_at is not null"), count(q, "packages"), count(q, "versions"),
      q.query<{ n: number }>("select coalesce(sum(count), 0)::int as n from downloads where day > current_date - 30"), siteSettings(q)]);
    return { people, teams, verified, packages, versions, downloads: downloads.rows[0]!.n, ...site };
  },
  async accounts(q, input) {
    const like = `%${String(input.query ?? "").toLowerCase().replace(/[\\%_]/g, "\\$&")}%`;
    return (await q.query(`select ${ACCOUNT} as account, u.blocked_at is not null as blocked, u.created_at, (select count(*)::int from owners o where o.user_id = u.id) as packages
      from users u where (lower(u.login) like $1 or lower(coalesce(u.display_name, '')) like $1) and ($2 = false or u.verified_at is not null) order by u.id desc limit 100`, [like, input.verified === true])).rows;
  },
  async account(q, input) {
    const of = await account(q, input);
    const { rows } = await q.query<{ blocked: boolean; created_at: Date }>("select blocked_at is not null as blocked, created_at from users where id = $1", [of.id]);
    return { ...of, ...rows[0], packages: (await list(q, { owner: of, size: 100 })).packages, tokens: await tokensOf(q, of) };
  },
  packages: async (q, input) => (await list(q, { q: String(input.query ?? ""), size: 100 })).packages,
  async package(q, input) {
    const name = await packageName(q, input);
    const [versions, owners, dependents, downloads, site] = await Promise.all([versionsOf(q, name), ownersOf(q, name), dependentsOf(q, name), downloadsOf(q, name), siteSettings(q)]);
    return { name, versions, owners, dependents, downloads, featured: site.featured.includes(name) };
  },
  log: async q => (await q.query("select at, actor, action, detail from audit order by id desc limit 50")).rows,
};

const flag = (column: "verified_at" | "blocked_at", on: boolean): Command => async (q, input) => {
  const of = await account(q, input);
  if (column === "blocked_at" && on && of.maintainer) fail(400, "a maintainer cannot be blocked");
  await q.query(`update users set ${column} = ${on ? `coalesce(${column}, now())` : "null"} where id = $1`, [of.id]);
  if (column === "blocked_at" && on) await q.query("delete from sessions where user_id = $1", [of.id]);
  return { account: label(of), name: of.name };
};

/** Commands that change something. */
const WRITE: Record<string, Command> = {
  verify: flag("verified_at", true), unverify: flag("verified_at", false), block: flag("blocked_at", true), unblock: flag("blocked_at", false),
  /** Maintainers choose any name, so the rules for display names do not apply. */
  async profile(q, input) {
    const of = await account(q, input);
    if (typeof input.name === "string") await q.query("update users set display_name = nullif($1, '') where id = $2", [input.name.trim().slice(0, 40), of.id]);
    if (typeof input.bio === "string") await q.query("update users set bio = $1 where id = $2", [input.bio.trim().slice(0, 200), of.id]);
    return { account: label(of) };
  },
  async createTeam(q, input) {
    const login = text(input, "team", 39).toLowerCase();
    if (!/^[a-z][a-z0-9-]*$/.test(login)) fail(400, "a team's name has lowercase letters, digits and `-`");
    const { rows } = await q.query("insert into users (kind, login, display_name) values ('team', $1, $2) on conflict do nothing returning id", [login, text(input, "name", 40)]);
    if (!rows.length) fail(409, `there already is a team \`${login}\``);
    return { account: `team:${login}` };
  },
  async createToken(q, input) {
    const of = await account(q, input);
    if (of.kind !== "team") fail(400, "tokens can only be made for teams; people sign in themselves");
    return { account: label(of), token: await createToken(q, of, text(input, "name", 60)) };
  },
  async deleteToken(q, input) {
    const of = await account(q, input), id = Number(input.id);
    if (!(await tokensOf(q, of)).some(t => t.id === id)) fail(404, `${label(of)} has no token ${input.id}`);
    await deleteToken(q, of, id);
    return { account: label(of), id };
  },
  async addOwner(q, input) {
    const name = await packageName(q, input), of = await account(q, input);
    await q.query("insert into owners (package, user_id) values ($1, $2) on conflict do nothing", [name, of.id]);
    return { package: name, account: label(of) };
  },
  async removeOwner(q, input) {
    const name = await packageName(q, input), of = await account(q, input);
    const owners = await ownersOf(q, name), is = (o: Account) => o.kind === of.kind && o.login === of.login;
    if (!owners.some(is)) fail(404, `${label(of)} does not own \`${name}\``);
    if (owners.length === 1) fail(400, "a package needs an owner; add the new one first");
    await q.query("delete from owners where package = $1 and user_id = $2", [name, of.id]);
    return { package: name, account: label(of) };
  },
  async remove(q, input) {
    const name = await packageName(q, input), version = input.version === undefined ? null : text(input, "version");
    const { rows } = await q.query<{ version: string }>("delete from versions where package = $1 and ($2::text is null or version = $2) returning version", [name, version]);
    if (!rows.length) fail(404, `\`${name}\` has no version ${version}`);
    for (const row of rows) await q.query("insert into removed (package, version) values ($1, $2) on conflict do nothing", [name, row.version]);
    await refreshPackage(q, name);
    return { package: name, versions: rows.map(r => r.version) };
  },
  async feature(q, input) {
    const name = await packageName(q, input), { featured } = await siteSettings(q);
    if (!featured.includes(name) && featured.length >= 6) fail(400, "at most 6 packages can be featured; unfeature one first");
    await set(q, "featured", [...new Set([...featured, name])]);
    return { package: name };
  },
  async unfeature(q, input) {
    const name = text(input, "package");
    if (!NAME.test(name)) fail(400, "this is not a package name");
    await set(q, "featured", (await siteSettings(q)).featured.filter(f => f !== name));
    return { package: name };
  },
  /** Without a text, the announcement goes away. */
  async announce(q, input) {
    const announcement = input.text === undefined ? "" : text(input, "text", 280);
    await set(q, "announcement", announcement);
    return { text: announcement };
  },
};

export async function administer(db: Database, by: User, action: string, input: Input): Promise<unknown> {
  if (!by.maintainer) throw new Refused(403, "only maintainers can do this");
  if (Object.hasOwn(READ, action)) return READ[action]!(db, input, by);
  if (!Object.hasOwn(WRITE, action)) throw new Refused(404, `there is no command \`${action}\`; update the tool with git pull`);
  return db.transaction(async q => {
    const result = await WRITE[action]!(q, input, by) as Record<string, unknown>;
    // Everything but the token itself
    const { token: _, ...detail } = result;
    await q.query("insert into audit (actor, action, detail) values ($1, $2, $3)", [by.login, action, JSON.stringify(detail)]);
    return result;
  });
}
