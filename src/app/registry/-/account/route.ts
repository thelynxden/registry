import { revokeToken } from "../../../../lib/accounts.ts";
import { answer, authorized, bearer, json } from "../../../../lib/api.ts";
import { db } from "../../../../lib/db.ts";

/** Whose token it is. */
export const GET = (request: Request) => answer(async () => {
  const { login, kind, name, verified } = await authorized(await db(), request);
  return json({ login, kind, name, verified });
});
/** `den logout`: the token ends. */
export const DELETE = (request: Request) => answer(async () => {
  const token = bearer(request);
  if (token) await revokeToken(await db(), token);
  return new Response(null, { status: 204 });
});
