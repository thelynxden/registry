import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "./db.ts";
import { createSession, SESSION_DAYS, sessionUser, type User } from "./accounts.ts";

const secure = () => siteUrl().startsWith("https:");
/** `__Host-` cookies can only be set by this host, over HTTPS. */
const name = (base: string) => secure() ? `__Host-${base}` : base;
export const siteUrl = () => (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const registryUrl = () => `${siteUrl()}/registry`;

const options = (maxAge: number) => ({ httpOnly: true, secure: secure(), sameSite: "lax" as const, path: "/", maxAge });

export const sessionCookie = async () => (await cookies()).get(name("session"))?.value;
/** The signed-in user, looked up once for each request. */
export const currentUser = cache(async (): Promise<User | null> => {
  const session = await sessionCookie();
  return session ? sessionUser(await db(), session) : null;
});
export async function startSession(user: User) {
  (await cookies()).set(name("session"), await createSession(await db(), user), options(SESSION_DAYS * 86400));
}
export const forgetSession = async () => { (await cookies()).set(name("session"), "", options(0)); };

/** Where a sign-in may return to. Nothing else, so a link cannot send people to another site. */
export const returnTo = (next: string | null | undefined) => next && /^\/connect\?code=[B-Z]{4}-[B-Z]{4}$/.test(next) ? next : "/account";

/** What a sign-in that is under way has to come back with. */
export const rememberSignIn = async (value: string) => { (await cookies()).set(name("signin"), value, options(600)); };
export async function takeSignIn(): Promise<string | undefined> {
  const jar = await cookies(), value = jar.get(name("signin"))?.value;
  jar.set(name("signin"), "", options(0));
  return value;
}

/** Sign-in without GitHub, for development and tests; never in a production build. */
export const developmentLogin = () => process.env.NODE_ENV !== "production" && !process.env.GITHUB_CLIENT_ID;
