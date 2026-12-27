import { timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { db } from "../../../lib/db.ts";
import { signIn } from "../../../lib/accounts.ts";
import { Refused } from "../../../lib/refused.ts";
import { returnTo, siteUrl, startSession, takeSignIn } from "../../../lib/session.ts";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function GET(request: Request) {
  const answer = new URL(request.url).searchParams;
  const [state = "", verifier = "", next] = (await takeSignIn())?.split(".") ?? [];
  const code = answer.get("code");
  if (!code || !state || !same(answer.get("state") ?? "", state)) redirect("/account?failed=1");
  const user = await whoIs(code, verifier).catch(error => { console.error("GitHub sign-in failed:", error); return null; });
  if (!user) redirect("/account?failed=1");
  const account = await signIn(await db(), user.id, user.login).catch(error => { if (error instanceof Refused) return null; throw error; });
  if (!account) redirect("/account?failed=blocked");
  await startSession(account);
  redirect(returnTo(next));
}

/** Exchanges the code and asks GitHub whose it is. The access token is then dropped: nothing else needs it. */
async function whoIs(code: string, verifier: string): Promise<{ id: number; login: string } | null> {
  const signal = AbortSignal.timeout(10_000);
  const exchange = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST", signal, headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: process.env.GITHUB_CLIENT_ID, client_secret: process.env.GITHUB_CLIENT_SECRET, code, code_verifier: verifier, redirect_uri: `${siteUrl()}/auth/callback` }),
  });
  const { access_token: token } = await exchange.json() as { access_token?: string };
  if (!token) return null;
  const answer = await fetch("https://api.github.com/user", { signal, headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "lynx-registry" } });
  if (!answer.ok) return null;
  const { id, login } = await answer.json() as { id?: unknown; login?: unknown };
  return typeof id === "number" && typeof login === "string" ? { id, login } : null;
}
