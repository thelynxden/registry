import { ArrowDownAZ, ArrowLeft, ArrowRight, Clock, Download, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import { PackageList } from "../../components/PackageList.tsx";
import { Search } from "../../components/Search.tsx";
import { outline, plural, SideNav, title, Verified } from "../../components/ui.tsx";
import { KEYWORD } from "../../lib/archive.ts";
import { db } from "../../lib/db.ts";
import { type Filter, list, PAGE, topics } from "../../lib/packages.ts";

type Params = Record<string, string | string[] | undefined>;
const SORTS = { new: "Recently updated", downloads: "Most downloaded", name: "Name" };
const ICONS = { new: <Clock />, downloads: <Download />, name: <ArrowDownAZ /> };
const one = (v: string | string[] | undefined) => String(Array.isArray(v) ? v[0] : v ?? "").slice(0, 100).trim();

export async function generateMetadata({ searchParams }: { searchParams: Promise<Params> }): Promise<Metadata> {
  const p = await searchParams, topic = one(p.topic);
  return { title: KEYWORD.test(topic) ? `Packages about ${topic}` : "Packages", description: "Every package for the Lynx programming language.", robots: one(p.q) ? { index: false } : undefined };
}
export default async function Browse({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams, q = one(p.q), topic = KEYWORD.test(one(p.topic)) ? one(p.topic) : "", verified = one(p.verified) === "1";
  const sort = Object.hasOwn(SORTS, one(p.sort)) ? one(p.sort) as keyof typeof SORTS : undefined, page = Math.min(1000, Math.max(1, Math.trunc(Number(one(p.page))) || 1));
  const database = await db(), filter: Filter = { q, keyword: topic || undefined, verified, sort, page };
  const [{ packages, total }, found] = await Promise.all([list(database, filter), topics(database, 20)]);
  /** This page with some choices changed. A new choice starts at the first page. */
  const to = (change: Record<string, string>) => {
    const next = new URLSearchParams(Object.entries({ q, topic, verified: verified ? "1" : "", sort: sort ?? "", ...change }).filter(([, v]) => v));
    return `/packages${next.size ? `?${next}` : ""}`;
  };
  const pages = Math.ceil(total / PAGE);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-8 pt-8 md:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="grid content-start gap-7 max-md:row-start-2">
        <SideNav heading label="Sort by" items={Object.entries(SORTS).map(([key, text]) => ({ href: to({ sort: key }), text, icon: ICONS[key as keyof typeof ICONS], current: key === (sort ?? (q ? "" : "new")) }))} />
        <SideNav heading label="Published by" items={[{ href: to({ verified: "" }), text: "Everyone", icon: <UsersRound />, current: !verified }, { href: to({ verified: "1" }), text: "Verified accounts", icon: <Verified />, current: verified }]} />
        {found.length > 0 && <SideNav heading label="Topics" items={[{ href: to({ topic: "" }), text: "All topics", current: !topic }, ...found.map(t => ({ href: to({ topic: t.keyword }), text: t.keyword, note: t.n, current: t.keyword === topic }))]} />}
      </aside>
      <div className="min-w-0 max-md:contents">
        <div className="max-md:row-start-1">
          <h1 className={title}>{topic ? `About ${topic}` : "Packages"}</h1>
          <div className="mt-6 max-w-[760px]"><Search query={q} /></div>
        </div>
        <div className="mt-6 max-md:row-start-3 max-md:mt-0">
          <p className="mb-3 text-slate" aria-live="polite">{plural(total, "package")}{q && <> for "{q}"</>}</p>
          {packages.length ? <PackageList packages={packages} /> : <p>Nothing matches. {q ? "Try a shorter word: search looks at names, descriptions and topics." : ""} <a className="underline decoration-eye" href="/packages">Show every package</a></p>}
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-6 flex items-center gap-4">
              {page > 1 && <a className={outline} href={to({ page: String(page - 1) })}><ArrowLeft />Previous</a>}
              <span className="text-slate">Page {page} of {pages}</span>
              {page < pages && <a className={outline} href={to({ page: String(page + 1) })}>Next<ArrowRight /></a>}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
