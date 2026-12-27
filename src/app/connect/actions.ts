"use server";
import { redirect } from "next/navigation";
import { answerLogin } from "../../lib/accounts.ts";
import { db } from "../../lib/db.ts";
import { Refused } from "../../lib/refused.ts";
import { currentUser } from "../../lib/session.ts";

export async function decide(form: FormData) {
  const user = await currentUser(), code = String(form.get("code") ?? ""), approve = form.get("answer") === "approve";
  if (!user) redirect("/account");
  let done = approve ? "approved" : "refused";
  try { await answerLogin(await db(), user, code, approve); }
  catch (error) { if (!(error instanceof Refused)) throw error; done = error.status === 403 ? "forbidden" : "expired"; }
  redirect(`/connect?done=${done}`);
}
