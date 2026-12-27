import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Command } from "../../../components/Command.tsx";
import { Time } from "../../../components/Time.tsx";
import { mono, outline } from "../../../components/ui.tsx";
import { tokensOf } from "../../../lib/accounts.ts";
import { db } from "../../../lib/db.ts";
import { currentUser } from "../../../lib/session.ts";
import { remove } from "../actions.ts";
import { NewToken } from "./NewToken.tsx";

export const metadata: Metadata = { title: "Computers and tokens", robots: { index: false } };
export default async function Page() {
  const user = await currentUser();
  if (!user) redirect("/account");
  const tokens = await tokensOf(await db(), user);
  return (
    <>
      <h1 className="display mb-2 text-[2.2rem]">Computers and tokens</h1>
      <p className="mb-5 max-w-[40em] text-slate">Each of these can publish as you. Sign out the ones you no longer use.</p>
      {tokens.length ? (
        <ul className="divide-y divide-silver border-y border-silver">
          {tokens.map(t => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
              <div><p className="font-semibold wrap-anywhere">{t.name}{t.admin && <span className="ml-2 rounded-md bg-ink px-2 py-0.5 text-base font-normal text-snow">Site administration</span>}</p><p className="text-base text-slate">Ends with <span className="font-mono">{t.ending}</span>, since <Time date={t.created_at} />, {t.last_used_at ? <>last used <Time date={t.last_used_at} /></> : "never used"}{t.expires_at && <>, until <Time date={t.expires_at} /></>}</p></div>
              <form action={remove}><input type="hidden" name="id" value={t.id} /><button aria-label={`Sign out ${t.name}`} className={outline}><LogOut />Sign out</button></form>
            </li>
          ))}
        </ul>
      ) : <p className="font-semibold">No computer is signed in.</p>}
      <h2 className="display mt-12 mb-2 text-[1.5rem]">Sign in on a computer</h2>
      <p className="mb-3 text-slate">Run this, and approve it in your browser. Den remembers it.</p>
      <Command text="den login" />
      <h2 className="display mt-12 mb-2 text-[1.5rem]">Make a token for CI</h2>
      <p className="mb-4 max-w-[40em] text-slate">Where there is no browser, Den reads a token from <code className={mono}>LYNX_REGISTRY_TOKEN</code>. Keep it in your CI's secrets.</p>
      <NewToken />
    </>
  );
}
