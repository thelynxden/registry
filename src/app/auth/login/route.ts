import { redirect } from "next/navigation";
import { db } from "../../../lib/db.ts";
import { signIn } from "../../../lib/accounts.ts";
import { hashOf, secret } from "../../../lib/secrets.ts";
import { developmentLogin, rememberSignIn, returnTo, siteUrl, startSession } from "../../../lib/session.ts";

export async function GET(request: Request) {
  const next = returnTo(new URL(request.url).searchParams.get("next"));
  if (developmentLogin()) {
    const login = new URL(request.url).searchParams.get("as") ?? "developer";
    // Negative numbers are never GitHub's
    await startSession(await signIn(await db(), -[...login].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) % 1e9, login));
    redirect(next);
  }
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) return new Response("Signing in is not set up yet.", { status: 503 });
  // The state ties the answer to this browser, and the verifier ties the code to this server (PKCE)
  const state = secret(), verifier = secret();
  await rememberSignIn(`${state}.${verifier}.${next}`);
  const challenge = Buffer.from(hashOf(verifier), "hex").toString("base64url");
  redirect(`https://github.com/login/oauth/authorize?${new URLSearchParams({
    client_id: clientId, redirect_uri: `${siteUrl()}/auth/callback`, state, code_challenge: challenge, code_challenge_method: "S256",
  })}`);
}
