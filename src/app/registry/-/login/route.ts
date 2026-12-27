import { LOGIN_MINUTES, startLogin } from "../../../../lib/accounts.ts";
import { answer, body, json, limit } from "../../../../lib/api.ts";
import { db } from "../../../../lib/db.ts";
import { siteUrl } from "../../../../lib/session.ts";

/** Starts a `den login`: a code for the person, and a secret for the program to ask with. */
export const POST = (request: Request) => answer(async () => {
  limit(request, 20);
  const { device, admin } = await body(request);
  const { code, secret } = await startLogin(await db(), typeof device === "string" ? device : "", admin === true);
  return json({ code, secret, url: `${siteUrl()}/connect?code=${code}`, interval: 2, expires_in: LOGIN_MINUTES * 60 });
});
