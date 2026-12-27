import { Command } from "../components/Command.tsx";
import { PackageList } from "../components/PackageList.tsx";
import { Search } from "../components/Search.tsx";
import { db } from "../lib/db.ts";
import { newest } from "../lib/registry.ts";

export const dynamic = "force-dynamic";
export default async function Home() {
  const packages = await newest(await db());
  const example = packages[0]?.name ?? "package";
  return (
    <>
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
      <section>
        <h2 className="display mb-5 text-[1.9rem]">Newest</h2>
        {packages.length ? <PackageList packages={packages} /> : (
          <div className="rounded-2xl bg-snow p-8">
            <p className="text-xl font-[650]">Nothing is published yet.</p>
            <p className="mt-1 mb-5 text-slate">Yours can be the first package in the Den.</p>
            <a href="/publish" className="inline-block rounded-[10px] bg-ink px-5 py-3 font-semibold text-snow hover:bg-eye-deep">Publish a package</a>
          </div>
        )}
      </section>
    </>
  );
}
const pascal = (name: string) => name.split(/[-_]/).filter(Boolean).map(w => w[0]!.toUpperCase() + w.slice(1)).join("");
