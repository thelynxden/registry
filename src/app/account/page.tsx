import type { Metadata } from "next";
import { Github } from "../../components/brands.tsx";
import { PackageList } from "../../components/PackageList.tsx";
import { link, solid, title } from "../../components/ui.tsx";
import { db } from "../../lib/db.ts";
import { list } from "../../lib/packages.ts";
import { currentUser } from "../../lib/session.ts";

export const metadata: Metadata = { title: "Account", robots: { index: false } };
const FAILED: Record<string, string> = { "1": "GitHub didn't confirm the sign-in. Try again.", blocked: "This account is blocked. If you think that is a mistake, open an issue on GitHub." };

export default async function Account({ searchParams }: { searchParams: Promise<{ failed?: string }> }) {
  const user = await currentUser(), { failed } = await searchParams;
  if (!user) return (
    <div className="max-w-[640px] pt-[clamp(32px,8vh,90px)]">
      <h1 className={title}>Sign in to publish.</h1>
      <p className="mt-4 mb-7 text-xl/[1.45] text-slate">You need an account only to publish packages. Den sees your public GitHub name and nothing else.</p>
      {failed && Object.hasOwn(FAILED, failed) && <p role="alert" className="mb-5 font-semibold text-error">{FAILED[failed]}</p>}
      <a href="/auth/login" className={`${solid} text-lg`}><Github />Sign in with GitHub</a>
    </div>
  );
  const { packages } = await list(await db(), { owner: user, sort: "name", size: 100 });
  return (
    <>
      <h1 className="display mb-5 text-[2.2rem]">Your packages</h1>
      {packages.length ? <PackageList packages={packages} /> : <p className="text-slate">You haven't published anything yet. <a className={link} href="/publish">Here is how</a>.</p>}
    </>
  );
}
