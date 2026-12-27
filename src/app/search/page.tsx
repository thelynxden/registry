import type { Metadata } from "next";
import { PackageList } from "../../components/PackageList.tsx";
import { Search } from "../../components/Search.tsx";
import { db } from "../../lib/db.ts";
import { search } from "../../lib/registry.ts";

export const metadata: Metadata = { title: "Search", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams, query = String(q ?? "").slice(0, 100).trim();
  const found = await search(await db(), query);
  return (
    <div className="pt-8">
      <h1 className="display mb-6 text-[clamp(2rem,4vw,3rem)]">{query ? `Packages for "${query}"` : "Search packages"}</h1>
      <div className="mb-8 max-w-[760px]"><Search query={query} /></div>
      {found.length ? <PackageList packages={found} /> : query && <p className="text-slate">Nothing matches. Try a shorter word: search looks at names and descriptions.</p>}
    </div>
  );
}
