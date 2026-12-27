import type { ReactNode } from "react";
import type { Account } from "../lib/accounts.ts";

/** A link or label with an icon in front of it. */
export const withIcon = "inline-flex items-center gap-1.5 align-bottom";
export const link = "underline decoration-eye";
export const solid = "inline-flex items-center justify-center gap-2 rounded-[10px] bg-ink px-5 py-3 font-semibold text-snow hover:bg-eye-deep disabled:opacity-60";
export const outline = "inline-flex items-center justify-center gap-2 rounded-[10px] px-4 py-2 font-semibold shadow-[inset_0_0_0_1.5px_var(--color-ink)] hover:bg-ink hover:text-snow";
export const field = "w-full rounded-[10px] border-2 border-ink bg-snow px-4 py-2.5 font-normal placeholder:text-slate";
export const mono = "rounded-[5px] bg-snow/70 px-1.5 py-0.5 font-mono text-[0.9em]";
export const title = "display text-[clamp(2.2rem,5vw,3.6rem)] wrap-anywhere";

export const size = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

/** Only maintainers give this out: see /verified. */
export function Verified() {
  return (
    <svg viewBox="0 0 20 20" role="img" aria-label="Verified" className="inline-block size-[1em] shrink-0 align-[-0.12em]">
      <title>Verified by the Lynx maintainers</title>
      <path fill="var(--color-eye-deep)" d="M10 0l2.4 1.9 3-.4 1.1 2.9 2.9 1.1-.4 3L20 10l-1 1.5.4 3-2.9 1.1-1.1 2.9-3-.4L10 20l-2.4-1.9-3 .4-1.1-2.9-2.9-1.1.4-3L0 10l1-1.5-.4-3 2.9-1.1 1.1-2.9 3 .4z" />
      <path fill="none" stroke="var(--color-snow)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" d="M6 10.3l2.8 2.8L14.2 7.4" />
    </svg>
  );
}
export const profile = (a: { kind: string; login: string }) => `/${a.kind === "team" ? "teams" : "users"}/${encodeURIComponent(a.login)}`;
export function AccountLink({ account, plain }: { account: Account; plain?: boolean }) {
  const text = <>{account.name}{account.verified && <> <Verified /></>}</>;
  return plain ? <span>{text}</span> : <a className={link} href={profile(account)}>{text}</a>;
}
export function Avatar({ account, large }: { account: Account; large?: boolean }) {
  const box = large ? "size-20 rounded-2xl text-4xl" : "size-10 rounded-[10px] text-lg";
  if (account.kind === "team" && account.login === "lynx") return <span className={`${box} grid shrink-0 place-items-center bg-snow`}><img src="/mark.png" alt="" className="w-3/4" /></span>;
  return <span aria-hidden className={`${box} grid shrink-0 place-items-center bg-ink font-[750] text-snow [font-stretch:116%]`}>{[...account.name][0]?.toUpperCase()}</span>;
}

export interface Item { href: string; text: ReactNode; icon?: ReactNode; current?: boolean; note?: ReactNode }
/** Links down the side, or in rows on a phone. */
export function SideNav({ label, items, heading }: { label: string; items: Item[]; heading?: boolean }) {
  return (
    <nav aria-label={label}>
      {heading && <h2 className="mb-1.5 text-[1.05rem] font-[650]">{label}</h2>}
      <ul className="flex flex-wrap gap-1 md:grid md:gap-0.5">
        {items.map(i => (
          <li key={i.href}><a href={i.href} aria-current={i.current ? "page" : undefined}
            className="flex justify-between gap-3 rounded-lg px-3 py-1.5 hover:bg-snow/70 aria-[current]:bg-snow aria-[current]:font-semibold md:-ml-3"><span className={i.icon ? "inline-flex items-center gap-2" : "wrap-anywhere"}>{i.icon}{i.text}</span>{i.note !== undefined && <span className="text-slate">{i.note}</span>}</a></li>
        ))}
      </ul>
    </nav>
  );
}
export function Block({ title, children }: { title: ReactNode; children: ReactNode }) {
  return <section className="text-base"><h2 className="mb-1 text-[1.05rem] font-[650]">{title}</h2>{children}</section>;
}
