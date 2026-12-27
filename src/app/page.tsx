import { ArrowRight, Upload } from "lucide-react";
import { Command } from "../components/Command.tsx";
import { PackageList } from "../components/PackageList.tsx";
import { Search } from "../components/Search.tsx";
import { AccountLink, Block, link, SideNav, solid, Verified, withIcon } from "../components/ui.tsx";
import { db } from "../lib/db.ts";
import { list, siteSettings, topics } from "../lib/packages.ts";

export const dynamic = "force-dynamic";
export default async function Home() {
  const database = await db(), site = await siteSettings(database);
  const [{ packages }, popular, featured, found] = await Promise.all([
    list(database, { size: 10 }), list(database, { sort: "downloads", size: 5 }), site.featured.length ? list(database, { names: site.featured, sort: "name" }) : { packages: [] }, topics(database)]);
  const example = featured.packages[0]?.name ?? packages[0]?.name ?? "package";
  return (
    <>
      {site.announcement && <p role="status" className="mt-2 rounded-xl border-l-4 border-eye bg-snow px-5 py-3">{site.announcement}</p>}
      <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-16 gap-y-10 pt-[clamp(36px,9vh,100px)] pb-[clamp(48px,8vh,90px)] md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div>
          <h1 className="display animate-focus text-[clamp(2.6rem,5.4vw,4.4rem)]">Packages for Lynx.</h1>
          <p className="mt-5 mb-8 max-w-[30em] text-xl/[1.45] text-slate">Find a library, add it with one command, and publish your own from the project it lives in.</p>
          <Search />
        </div>
        <div className="grid gap-3">
          <p className="font-semibold">Add one to your project</p>
          <Command text={`den add ${example}`} />
          <p className="mt-3 font-semibold">Then import it</p>
          <Command text={`import * as ${pascal(example)} from "${example}";`} label="import" />
        </div>
      </section>
      {featured.packages.length > 0 && (
        <section className="mb-16">
          <h2 className="display mb-5 text-[1.9rem]">Picked by the maintainers</h2>
          <ul className="grid gap-x-10 gap-y-6 rounded-2xl bg-ink p-7 text-snow sm:grid-cols-2 md:grid-cols-3">
            {featured.packages.map(p => <li key={p.name} className="relative"><a href={`/packages/${p.name}`} className="font-mono text-[1.15rem] font-medium wrap-anywhere after:absolute after:inset-0 hover:underline">{p.name}</a><p className="text-silver">{p.description}</p></li>)}
          </ul>
        </section>
      )}
      {packages.length ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-12 md:grid-cols-[minmax(0,1fr)_260px]">
          <section>
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-4"><h2 className="display text-[1.9rem]">Recently updated</h2><a className={`${link} ${withIcon}`} href="/packages">All packages<ArrowRight /></a></div>
            <PackageList packages={packages} />
          </section>
          <aside className="grid content-start gap-8">
            {found.length > 0 && <SideNav heading label="Topics" items={found.map(t => ({ href: `/packages?topic=${t.keyword}`, text: t.keyword, note: t.n }))} />}
            <Block title="Most downloaded"><ol className="grid gap-2">{popular.packages.map(p => <li key={p.name}><a className={`${link} font-mono`} href={`/packages/${p.name}`}>{p.name}</a><br /><span className="text-slate"><AccountLink account={p.owner} plain /></span></li>)}</ol></Block>
            <Block title={<>Verified accounts <Verified /></>}><p className="text-slate">The Lynx maintainers know who is behind these. <a className={link} href="/verified">What it means</a></p></Block>
          </aside>
        </div>
      ) : (
        <div className="rounded-2xl bg-snow p-8">
          <p className="text-xl font-[650]">Nothing is published yet.</p>
          <p className="mt-1 mb-5 text-slate">Yours can be the first package in the Den.</p>
          <a href="/publish" className={solid}><Upload />Publish a package</a>
        </div>
      )}
    </>
  );
}
const pascal = (name: string) => name.split(/[-_]/).filter(Boolean).map(w => w[0]!.toUpperCase() + w.slice(1)).join("");
