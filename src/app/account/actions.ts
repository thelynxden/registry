"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "../../lib/db.ts";
import { createToken, deleteToken, endSession, updateProfile } from "../../lib/accounts.ts";
import { Refused } from "../../lib/refused.ts";
import { currentUser, forgetSession, sessionCookie } from "../../lib/session.ts";

export interface Created { token?: string; error?: string }
export async function create(_: Created, form: FormData): Promise<Created> {
  const user = await currentUser();
  if (!user) return { error: "You are signed out. Sign in again." };
  try {
    const token = await createToken(await db(), user, String(form.get("name") ?? ""));
    revalidatePath("/account/tokens");
    return { token };
  } catch (error) {
    if (error instanceof Refused) return { error: error.message };
    throw error;
  }
}
export async function remove(form: FormData) {
  const user = await currentUser(), id = Number(form.get("id"));
  if (user && Number.isSafeInteger(id)) await deleteToken(await db(), user, id);
  revalidatePath("/account/tokens");
}
export interface Saved { name: string; bio: string; error?: string; at?: number }
export async function save(_: Saved, form: FormData): Promise<Saved> {
  const user = await currentUser(), name = String(form.get("name") ?? ""), bio = String(form.get("bio") ?? "");
  if (!user) return { name, bio, error: "You are signed out. Sign in again.", at: Date.now() };
  try {
    await updateProfile(await db(), user, name, bio);
    revalidatePath("/account", "layout");
    return { name: name.trim(), bio: bio.trim(), at: Date.now() };
  } catch (error) {
    if (error instanceof Refused) return { name, bio, error: error.message, at: Date.now() };
    throw error;
  }
}
export async function signOut() {
  const session = await sessionCookie();
  if (session) await endSession(await db(), session);
  await forgetSession();
  redirect("/");
}
