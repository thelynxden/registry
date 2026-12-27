import { tokenUser, type User } from "./accounts.ts";
import { InvalidArchive } from "./archive.ts";
import type { Database } from "./db.ts";
import { Refused } from "./refused.ts";

export const text = (status: number, message: string) => new Response(message + "\n", { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
export const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
/** Runs a handler, and turns what it refuses into an answer that programs can show. */
export async function answer(handler: () => Promise<Response>): Promise<Response> {
  try { return await handler(); }
  catch (error) {
    if (error instanceof InvalidArchive) return text(422, error.message);
    if (error instanceof Refused) return text(error.status, error.message);
    throw error;
  }
}
export const bearer = (request: Request) => request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
export async function authorized(db: Database, request: Request, admin = false): Promise<User> {
  const token = bearer(request);
  if (!token) throw new Refused(401, admin ? "sign in first: den-admin setup" : "sign in first: den login");
  return await tokenUser(db, token, admin) ?? refuse(admin);
}
const refuse = (admin: boolean): never => { throw new Refused(401, `this sign-in is no longer valid: ${admin ? "den-admin setup" : "den login"}`); };

/** The body, or null when it is larger than `max`. */
export async function read(request: Request, max: number): Promise<Buffer | null> {
  if (Number(request.headers.get("content-length")) > max) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > max) return null;
    parts.push(part);
  }
  return Buffer.concat(parts);
}
export async function body(request: Request): Promise<Record<string, unknown>> {
  const bytes = await read(request, 16 * 1024);
  let value: unknown;
  try { value = JSON.parse(bytes?.toString("utf8") ?? ""); } catch { /* answered below */ }
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Refused(400, "send a JSON object of at most 16 KB");
  return value as Record<string, unknown>;
}

const started = new Map<string, { n: number; until: number }>();
/** At most `max` calls in ten minutes from one address. The count is this server's own, and ends with it. */
export function limit(request: Request, max: number) {
  const now = Date.now(), from = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (started.size > 10_000) for (const [key, entry] of started) if (entry.until < now) started.delete(key);
  const entry = started.get(from);
  if (!entry || entry.until < now) return void started.set(from, { n: 1, until: now + 600_000 });
  if (++entry.n > max) throw new Refused(429, "too many sign-ins from this address; try again in ten minutes");
}
