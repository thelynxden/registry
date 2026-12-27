import { ArrowRight, Check, X } from "lucide-react";
import type { Metadata } from "next";
import { Github } from "../../components/brands.tsx";
import { field, link, outline, solid, title } from "../../components/ui.tsx";
import { LOGIN_CODE, waitingLogin } from "../../lib/accounts.ts";
import { db } from "../../lib/db.ts";
import { currentUser } from "../../lib/session.ts";
import { decide } from "./actions.ts";

export const metadata: Metadata = { title: "Sign in on a computer", robots: { index: false }, referrer: "no-referrer" };
const DONE: Record<string, [string, string]> = {
  approved: ["You're signed in.", "Go back to the terminal. You can close this page."],
  refused: ["Sign-in refused.", "The computer got no access to your account."],
  expired: ["This code is no longer valid.", "Codes work once, for ten minutes. Start again in the terminal."],
  forbidden: ["You can't approve this.", "Only maintainers of the site can sign in to its administration."],
};

export default async function Connect({ searchParams }: { searchParams: Promise<{ code?: string; done?: string }> }) {
  const { code: given, done } = await searchParams, code = String(given ?? "").trim().toUpperCase();
  const message = done && Object.hasOwn(DONE, done) ? DONE[done] : undefined;
  if (message) return <Page heading={message[0]}><p className="text-xl/[1.45] text-slate">{message[1]}</p></Page>;
  if (!LOGIN_CODE.test(code)) return (
    <Page heading="Sign in on a computer">
      <form className="grid max-w-[420px] gap-4"><label className="grid gap-1 font-semibold">The code in your terminal<input name="code" required autoComplete="off" spellCheck={false} placeholder="BCDF-GHJK" defaultValue={code} className={`${field} font-mono text-xl uppercase`} /></label><button className={`${solid} w-fit`}>Continue<ArrowRight /></button></form>
    </Page>
  );
  const user = await currentUser();
  if (!user) return (
    <Page heading="Sign in to continue."><p className="mb-6 text-xl/[1.45] text-slate">Then you can approve the computer that shows the code <span className="font-mono text-ink">{code}</span>.</p><a className={solid} href={`/auth/login?${new URLSearchParams({ next: `/connect?code=${code}` })}`}><Github />Sign in with GitHub</a></Page>
  );
  const waiting = await waitingLogin(await db(), code);
  if (!waiting || waiting.approved) return <Page heading={DONE.expired![0]}><p className="text-xl/[1.45] text-slate">{DONE.expired![1]}</p></Page>;
  return (
    <Page heading={waiting.admin ? "Let this computer run the site?" : "Let this computer publish as you?"}>
      <p className="mb-3">Check that your terminal shows the same code:</p>
      <p className="w-fit rounded-xl bg-ink px-6 py-4 font-mono text-[2rem] tracking-[0.08em] text-snow">{code}</p>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1"><dt className="text-slate">Computer</dt><dd className="font-semibold wrap-anywhere">{waiting.device}</dd><dt className="text-slate">Account</dt><dd className="font-semibold wrap-anywhere">{user.name} <span className="font-normal text-slate">({user.login})</span></dd></dl>
      <p className="mt-6 max-w-[36em]">{waiting.admin ? "It will be able to change every account and package on the site for 90 days." : <>It will be able to publish packages in your name until you <a className={link} href="/account/tokens">sign it out</a>.</>} <strong>Refuse if you didn't just start this yourself</strong>, even if somebody asked you to approve it.</p>
      <form action={decide} className="mt-7 flex flex-wrap gap-3"><input type="hidden" name="code" value={code} /><button name="answer" value="approve" className={solid}><Check />Approve</button><button name="answer" value="refuse" className={`${outline} px-5 py-3`}><X />Refuse</button></form>
    </Page>
  );
}
const Page = ({ heading, children }: { heading: string; children: React.ReactNode }) => <div className="max-w-[680px] pt-[clamp(32px,8vh,90px)]"><h1 className={`${title} mb-6`}>{heading}</h1>{children}</div>;
