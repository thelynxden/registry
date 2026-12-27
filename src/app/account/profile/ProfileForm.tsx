"use client";
import { useActionState } from "react";
import { field, solid } from "../../../components/ui.tsx";
import { save, type Saved } from "../actions.ts";

export function ProfileForm({ name, login, bio }: { name: string; login: string; bio: string }) {
  const [state, action, pending] = useActionState<Saved, FormData>(save, { name, bio });
  return (
    <form action={action} className="grid max-w-[520px] gap-5">
      <label className="grid gap-1 font-semibold">Display name
        <input key={`n${state.at}`} name="name" defaultValue={state.name} maxLength={40} autoComplete="name" placeholder={login} aria-describedby="name-help" className={field} />
        <span id="name-help" className="text-base font-normal text-slate">Leave it empty to show {login}, your GitHub name.</span>
      </label>
      <label className="grid gap-1 font-semibold">About you
        <textarea key={`b${state.at}`} name="bio" defaultValue={state.bio} maxLength={200} rows={3} className={field} />
      </label>
      <div className="flex flex-wrap items-center gap-4"><button disabled={pending} className={solid}>{pending ? "Saving" : "Save"}</button>
        <p aria-live="polite" className={`font-semibold ${state.error ? "text-error" : "text-eye-deep"}`}>{pending ? "" : state.error ?? (state.at ? "Saved" : "")}</p></div>
    </form>
  );
}
