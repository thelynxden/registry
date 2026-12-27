import { finishLogin } from "../../../../../lib/accounts.ts";
import { answer, body, json } from "../../../../../lib/api.ts";
import { db } from "../../../../../lib/db.ts";

/** 202 while the person has not answered, then the token, once. */
export const POST = (request: Request) => answer(async () => {
  const { secret } = await body(request);
  const done = await finishLogin(await db(), String(secret ?? ""));
  return done ? json({ token: done.token, login: done.user.login, name: done.user.name }) : json({ waiting: true }, 202);
});
