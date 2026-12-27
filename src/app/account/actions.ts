"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "../../lib/db.ts";
import { createToken, deleteToken, endSession, Refused } from "../../lib/registry.ts";
import { currentUser, forgetSession, sessionCookie } from "../../lib/session.ts";

export interface Created { token?: string; error?: string }
export async function create(_: Created, form: FormData): Promise<Created> {
  const user = await currentUser();
  if (!user) return { error: "You are signed out. Sign in again." };
  try {
    const token = await createToken(await db(), user, String(form.get("name") ?? ""));
    revalidatePath("/account");
    return { token };
  } catch (error) {
    if (error instanceof Refused) return { error: error.message };
    throw error;
  }
}
export async function remove(form: FormData) {
  const user = await currentUser(), id = Number(form.get("id"));
  if (user && Number.isSafeInteger(id)) await deleteToken(await db(), user, id);
  revalidatePath("/account");
}
export async function signOut() {
  const session = await sessionCookie();
  if (session) await endSession(await db(), session);
  await forgetSession();
  redirect("/");
}
