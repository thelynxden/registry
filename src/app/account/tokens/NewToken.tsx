"use client";
import { KeyRound } from "lucide-react";
import { useActionState } from "react";
import { Command } from "../../../components/Command.tsx";
import { create, type Created } from "../actions.ts";

export function NewToken() {
  const [state, action, pending] = useActionState<Created, FormData>(create, {});
  return (
    <div className="grid gap-3">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <label className="grid flex-[1_1_240px] gap-1 font-semibold">What is it for?
          <input name="name" required maxLength={60} autoComplete="off" placeholder="GitHub Actions" aria-describedby={state.error ? "token-error" : undefined} className="rounded-[10px] border-2 border-ink bg-snow px-4 py-2.5 font-normal placeholder:text-slate" />
        </label>
        <button disabled={pending} className="inline-flex items-center gap-2 rounded-[10px] bg-ink px-5 py-3 font-semibold text-snow hover:bg-eye-deep disabled:opacity-60"><KeyRound />{pending ? "Creating" : "Create token"}</button>
      </form>
      <div aria-live="polite">
        {state.error && <p id="token-error" className="font-semibold text-error">{state.error}</p>}
        {state.token && <div className="grid gap-2"><p className="font-semibold">Copy your token now. It is not shown again.</p><Command text={state.token} label="token" /></div>}
      </div>
    </div>
  );
}
