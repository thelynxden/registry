import type { Metadata } from "next";
import { PackageList } from "../../components/PackageList.tsx";
import { Time } from "../../components/Time.tsx";
import { db } from "../../lib/db.ts";
import { packagesOf, tokensOf } from "../../lib/registry.ts";
import { currentUser } from "../../lib/session.ts";
import { remove, signOut } from "./actions.ts";
import { NewToken } from "./NewToken.tsx";

export const metadata: Metadata = { title: "Account", robots: { index: false } };
const outline = "rounded-[10px] px-4 py-2 font-semibold shadow-[inset_0_0_0_1.5px_var(--color-ink)] hover:bg-ink hover:text-snow";

export default async function Account({ searchParams }: { searchParams: Promise<{ failed?: string }> }) {
  const user = await currentUser();
  if (!user) return (
    <div className="max-w-[640px] pt-[clamp(32px,8vh,90px)]">
      <h1 className="display text-[clamp(2.2rem,5vw,3.6rem)]">Sign in to publish.</h1>
      <p className="mt-4 mb-7 text-xl/[1.45] text-slate">You need an account only to publish packages. Den sees your public GitHub name and nothing else.</p>
      {(await searchParams).failed && <p role="alert" className="mb-5 font-semibold text-error">GitHub didn't confirm the sign-in. Try again.</p>}
      <a href="/auth/login" className="inline-block rounded-[10px] bg-ink px-6 py-3.5 text-lg font-semibold text-snow hover:bg-eye-deep">Sign in with GitHub</a>
    </div>
  );
  const database = await db(), [packages, tokens] = await Promise.all([packagesOf(database, user), tokensOf(database, user)]);
  return (
    <div className="max-w-[860px] pt-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="display text-[clamp(2.2rem,5vw,3.6rem)] wrap-anywhere">{user.login}</h1>
        <form action={signOut}><button className={outline}>Sign out</button></form>
      </div>
      <h2 className="display mt-12 mb-5 text-[1.9rem]">Your packages</h2>
      {packages.length ? <PackageList packages={packages} /> : <p className="text-slate">You haven't published anything yet. <a className="underline decoration-eye" href="/publish">Here is how</a>.</p>}
      <h2 className="display mt-14 mb-2 text-[1.9rem]">Tokens</h2>
      <p className="mb-5 max-w-[40em] text-slate">Den publishes with a token, from <code className="font-mono text-[0.92em]">LYNX_REGISTRY_TOKEN</code>. Whoever has it can publish as you, so delete one you no longer use.</p>
      <NewToken />
      {tokens.length > 0 && (
        <ul className="mt-6 divide-y divide-silver border-y border-silver">
          {tokens.map(t => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
              <div><p className="font-semibold wrap-anywhere">{t.name}</p><p className="text-base text-slate">Ends with <span className="font-mono">{t.ending}</span>, created <Time date={t.created_at} />, {t.last_used_at ? <>last used <Time date={t.last_used_at} /></> : "never used"}</p></div>
              <form action={remove}><input type="hidden" name="id" value={t.id} /><button aria-label={`Delete the token ${t.name}`} className={outline}>Delete</button></form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
