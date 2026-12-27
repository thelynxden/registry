import { MAINTAINERS } from "../data/maintainers.ts";
import type { Database, Queries } from "./db.ts";
import { Refused } from "./refused.ts";
import { hashOf, secret } from "./secrets.ts";

/** A person, who signs in with GitHub, or a team, which only has tokens. */
export interface User { id: number; login: string; kind: "person" | "team"; name: string; bio: string; verified: boolean; maintainer: boolean }
/** What pages show of an account. */
export interface Account { login: string; kind: "person" | "team"; name: string; verified: boolean }

/** SQL for an `Account` from the users table `u`. */
export const ACCOUNT = "json_build_object('login', u.login, 'kind', u.kind, 'name', coalesce(u.display_name, u.login), 'verified', u.verified_at is not null)";
const USER = "u.id::int, u.login, u.kind, coalesce(u.display_name, u.login) as name, u.bio, u.verified_at is not null as verified, u.github_id::float8 as github";
type Row = Omit<User, "maintainer"> & { github: number | null };

function user({ github, ...rest }: Row): User {
  const development = process.env.NODE_ENV !== "production" && (process.env.DEV_MAINTAINERS ?? "").split(",").includes(rest.login);
  return { ...rest, maintainer: rest.kind === "person" && (MAINTAINERS.includes(github ?? 0) || development) };
}
const one = (rows: Row[]) => rows[0] ? user(rows[0]) : null;

/** The GitHub number stays the same when somebody renames their account. */
export function signIn(db: Database, githubId: number, login: string): Promise<User> {
  return db.transaction(async q => {
    // GitHub gives a name to somebody else after its owner renames: the old account must not keep it here
    await q.query("update users set login = login || '~' || id where kind = 'person' and lower(login) = lower($1) and github_id <> $2", [login, githubId]);
    if ((await q.query("select 1 from users where github_id = $1 and blocked_at is not null", [githubId])).rows.length) throw new Refused(403, "This account is blocked.");
    await q.query("insert into users (github_id, login) values ($1, $2) on conflict (github_id) do update set login = excluded.login", [githubId, login]);
    return one((await q.query<Row>(`select ${USER} from users u where u.github_id = $1`, [githubId])).rows)!;
  });
}

/** `ada` for a person, `team:lynx` for a team. */
export async function findAccount(q: Queries, name: string): Promise<User | null> {
  const team = name.startsWith("team:");
  return one((await q.query<Row>(`select ${USER} from users u where u.kind = $1 and lower(u.login) = lower($2)`, [team ? "team" : "person", team ? name.slice(5) : name.replace(/^@/, "")])).rows);
}

export const SESSION_DAYS = 30;
export async function createSession(db: Database, of: User): Promise<string> {
  const session = secret();
  await db.query("delete from sessions where expires_at < now()");
  await db.query("insert into sessions (hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))", [hashOf(session), of.id, SESSION_DAYS]);
  return session;
}
export const sessionUser = async (db: Database, session: string) =>
  one((await db.query<Row>(`select ${USER} from sessions s join users u on u.id = s.user_id where s.hash = $1 and s.expires_at > now() and u.blocked_at is null`, [hashOf(session)])).rows);
export const endSession = (db: Database, session: string) => db.query("delete from sessions where hash = $1", [hashOf(session)]);
export const endAllSessions = (db: Database, of: User) => db.query("delete from sessions where user_id = $1", [of.id]);

/** Letters, digits, spaces and a few marks: nothing that looks like a badge, and no name that claims to be the project. */
export function checkDisplayName(of: User, text: string): string | null {
  const name = text.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!name) return null;
  if (name.length > 40) throw new Refused(400, "A display name has at most 40 characters.");
  if (!/^[\p{L}\p{M}\p{N} .,'’&-]+$/u.test(name)) throw new Refused(400, "Use letters, digits, spaces and . , ' & - in a display name.");
  if (!of.verified && /lynx\s*(team|lang|den)|team\s*lynx|official|maintainer|verified/i.test(name.replace(/[.,'’&-]/g, " "))) throw new Refused(400, "Only verified accounts can have a name like this.");
  return name;
}
export async function updateProfile(db: Database, of: User, displayName: string, bio: string) {
  const name = checkDisplayName(of, displayName), about = bio.replaceAll("\0", "").replace(/\s+/g, " ").trim();
  if (about.length > 200) throw new Refused(400, "The text about you has at most 200 characters.");
  await db.query("update users set display_name = $1, bio = $2 where id = $3", [name, about, of.id]);
}

const MAX_TOKENS = 20, ADMIN_TOKEN_DAYS = 90;
export interface Token { id: number; name: string; ending: string; admin: boolean; created_at: Date; last_used_at: Date | null; expires_at: Date | null }
/** The token itself is only ever returned here. */
export async function createToken(q: Queries, of: User, name: string, admin = false): Promise<string> {
  const title = name.replaceAll("\0", "").trim().slice(0, 60);
  if (!title) throw new Refused(400, "Give the token a name, such as the computer it is for.");
  if ((await tokensOf(q, of)).length >= MAX_TOKENS) throw new Refused(400, `You have ${MAX_TOKENS} tokens. Delete one you no longer use first.`);
  const token = `${admin ? "admin" : "den"}_${secret()}`;
  await q.query("insert into tokens (user_id, name, hash, ending, admin, expires_at) values ($1, $2, $3, $4, $5, now() + make_interval(days => $6))", [of.id, title, hashOf(token), token.slice(-4), admin, admin ? ADMIN_TOKEN_DAYS : null]);
  return token;
}
export const tokensOf = async (q: Queries, of: User) =>
  (await q.query<Token>("select id::int, name, ending, admin, created_at, last_used_at, expires_at from tokens where user_id = $1 and (expires_at is null or expires_at > now()) order by id desc", [of.id])).rows;
export const deleteToken = (db: Queries, of: User, id: number) => db.query("delete from tokens where id = $1 and user_id = $2", [id, of.id]);
export const revokeToken = (db: Database, token: string) => db.query("delete from tokens where hash = $1", [hashOf(token)]);
/** Whose token it is. An admin token works only for administration, and a normal one never does. */
export async function tokenUser(db: Database, token: string, admin = false): Promise<User | null> {
  const { rows } = await db.query<Row>(
    `update tokens t set last_used_at = now() from users u where t.hash = $1 and t.admin = $2 and (t.expires_at is null or t.expires_at > now()) and u.id = t.user_id and u.blocked_at is null returning ${USER}`, [hashOf(token), admin]);
  const found = one(rows);
  // Somebody who is no longer a maintainer keeps the token, but not what it could do
  return found && (!admin || found.maintainer) ? found : null;
}

// Signing in from a program (docs/Registry.md in the lynx repository): it gets a code to show and a secret to
// ask with; the person approves the code in the browser; the program's next question is answered with a token.
export const LOGIN_MINUTES = 10;
const LETTERS = "BCDFGHJKLMNPQRSTVWXZ", MAX_WAITING = 1000;
export const LOGIN_CODE = /^[B-Z]{4}-[B-Z]{4}$/;
export async function startLogin(db: Database, device: string, admin: boolean): Promise<{ code: string; secret: string }> {
  await db.query("delete from logins where expires_at < now()");
  const { rows } = await db.query<{ n: number }>("select count(*)::int as n from logins");
  if (rows[0]!.n >= MAX_WAITING) throw new Refused(429, "too many people are signing in; try again in a few minutes");
  const random = crypto.getRandomValues(new Uint32Array(8)), letters = [...random].map(n => LETTERS[n % LETTERS.length]).join("");
  const code = `${letters.slice(0, 4)}-${letters.slice(4)}`, key = secret();
  await db.query("insert into logins (code, secret_hash, device, admin, expires_at) values ($1, $2, $3, $4, now() + make_interval(mins => $5))",
    [code, hashOf(key), device.replace(/[^\p{L}\p{N} ._()-]/gu, "").trim().slice(0, 60) || "a computer", admin, LOGIN_MINUTES]);
  return { code, secret: key };
}
export interface Waiting { code: string; device: string; admin: boolean; approved: boolean }
export const waitingLogin = async (db: Database, code: string) =>
  (await db.query<Waiting>("select code, device, admin, user_id is not null as approved from logins where code = $1 and expires_at > now()", [code])).rows[0] ?? null;
export async function answerLogin(db: Database, by: User, code: string, approve: boolean) {
  const waiting = await waitingLogin(db, code);
  if (!waiting || waiting.approved) throw new Refused(410, "This code is no longer valid. Start again in the terminal.");
  if (!approve) return void await db.query("delete from logins where code = $1", [code]);
  if (waiting.admin && !by.maintainer) throw new Refused(403, "Only maintainers of the site can approve this.");
  await db.query("update logins set user_id = $1 where code = $2 and user_id is null", [by.id, code]);
}
/** The token once the login is approved, `null` while it waits. Each login gives one token. */
export function finishLogin(db: Database, key: string): Promise<{ token: string; user: User } | null> {
  return db.transaction(async q => {
    const { rows } = await q.query<{ user_id: string | null; device: string; admin: boolean }>("select user_id::text, device, admin from logins where secret_hash = $1 and expires_at > now() for update", [hashOf(key)]);
    const login = rows[0];
    if (!login) throw new Refused(410, "this sign-in was refused or took too long");
    if (!login.user_id) return null;
    await q.query("delete from logins where secret_hash = $1", [hashOf(key)]);
    const by = one((await q.query<Row>(`select ${USER} from users u where u.id = $1 and u.blocked_at is null`, [login.user_id])).rows);
    if (!by || (login.admin && !by.maintainer)) throw new Refused(403, "this account cannot do that");
    // Signing in again from the same computer replaces its token
    await q.query("delete from tokens where user_id = $1 and name = $2 and admin = $3", [by.id, login.device, login.admin]);
    return { token: await createToken(q, by, login.device, login.admin), user: by };
  });
}
