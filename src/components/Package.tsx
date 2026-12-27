import { BookOpen, CircleCheck, CircleDashed, Download, File, Files as FilesIcon, Flag, HardDrive, History, ListChecks, Network, Scale, Tag, CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { NAME, readFile } from "../lib/archive.ts";
import { db } from "../lib/db.ts";
import { archiveOf, checksOf, dependentsOf, detailsOf, downloadsOf, latestOf, ownersOf, versionsOf } from "../lib/packages.ts";
import { Github } from "./brands.tsx";
import { Command } from "./Command.tsx";
import { outlineOf, Readme } from "./Readme.tsx";
import { Time } from "./Time.tsx";
import { AccountLink, Avatar, Block, link, SideNav, size, title, withIcon } from "./ui.tsx";

export interface Query { tab?: string; file?: string }
const TABS = { readme: "Readme", files: "Files", versions: "Versions", dependencies: "Dependencies", quality: "Quality" };
type Tab = keyof typeof TABS;
const ICONS = { readme: BookOpen, files: FilesIcon, versions: History, dependencies: Network, quality: ListChecks };
const MAX_SHOWN = 200 * 1024;

export async function describe(name: string, version?: string): Promise<Metadata> {
  const about = NAME.test(name) ? await versionsOf(await db(), name) : [], shown = version ?? latestOf(about)?.version;
  const details = shown ? await detailsOf(await db(), name, shown) : null;
  return { title: version ? `${name} ${version}` : name, description: details?.description || `The Lynx package ${name}: how to add it, its versions and what it depends on.`, alternates: { canonical: `/packages/${name}` } };
}

/** A package's page, for one version or the latest. */
export async function Package({ name, version, query }: { name: string; version?: string; query: Query }) {
  if (!NAME.test(name)) notFound();
  const database = await db();
  const versions = await versionsOf(database, name), latest = latestOf(versions);
  const shown = version ? versions.find(v => v.version === version) : latest;
  if (!shown || !latest) notFound();
  const [details, owners, dependents, downloads] = await Promise.all([detailsOf(database, name, shown.version), ownersOf(database, name), dependentsOf(database, name), downloadsOf(database, name)]);
  if (!details) notFound();
  const tab: Tab = query.tab && Object.hasOwn(TABS, query.tab) ? query.tab as Tab : "readme";
  const base = shown === latest ? `/packages/${name}` : `/packages/${name}/${shown.version}`, checks = checksOf(details), passed = checks.filter(c => c.passed).length;
  // The page already has the package's name as its title
  const lines = details.readme.trim().split("\n"), titled = lines[0]?.replace(/^#\s+/, "").trim().toLowerCase() === name;
  const readme = (titled ? lines.slice(1) : lines).join("\n").trim(), outline = tab === "readme" ? outlineOf(readme) : [];
  const counts: Partial<Record<Tab, ReactNode>> = { files: details.files.length, versions: versions.length, dependencies: shown.dependencies.length, quality: `${passed}/${checks.length}` };
  const add = <Command text={shown === latest ? `den add ${name}` : `den add ${name}@${shown.version}`} />;
  return (
    <div className="pt-8">
      <h1 className={title}>{name}</h1>
      <p className="mt-3 max-w-[40em] text-xl/[1.45] text-slate">{details.description || "No description"}</p>
      {details.keywords.length > 0 && <p className="mt-3 flex flex-wrap gap-2 text-base">{details.keywords.map(k => <a key={k} href={`/packages?topic=${k}`} className="rounded-lg bg-snow px-2.5 py-0.5 hover:bg-ink hover:text-snow">{k}</a>)}</p>}
      {shown !== latest && <p className="mt-5 w-fit rounded-xl bg-snow px-4 py-2.5">This is version {shown.version}. The latest is <a className={link} href={`/packages/${name}`}>{latest.version}</a>.</p>}
      <div className="mt-6 md:hidden">{add}</div>
      <nav aria-label="Package" className="mt-8 flex gap-1 overflow-x-auto border-b border-silver">
        {(Object.keys(TABS) as Tab[]).map(t => { const Icon = ICONS[t]; return <a key={t} href={t === "readme" ? base : `${base}?tab=${t}`} aria-current={t === tab ? "page" : undefined} className="inline-flex shrink-0 items-center gap-2 border-b-[3px] border-transparent px-3.5 py-2.5 hover:border-silver aria-[current]:border-eye aria-[current]:font-semibold"><Icon />{TABS[t]}{counts[t] !== undefined && <span className="text-base font-normal text-slate">{counts[t]}</span>}</a>; })}
      </nav>
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-12 md:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {tab === "readme" && (readme ? <Readme text={readme} /> : <p className="text-slate">This package has no README.md.</p>)}
          {tab === "files" && <Files name={name} version={shown.version} base={base} files={details.files} open={query.file} />}
          {tab === "versions" && (
            <ul className="divide-y divide-silver border-y border-silver">
              {versions.map(v => (
                <li key={v.version} className="flex flex-wrap items-baseline justify-between gap-x-6 py-3">
                  <p><a className={`font-mono text-[1.1rem] ${link}`} href={v === latest ? `/packages/${name}` : `/packages/${name}/${v.version}`}>{v.version}</a>{v === latest && <span className="ml-3 font-semibold text-eye-deep">Latest</span>}</p>
                  <p className="text-base text-slate"><Time date={v.published_at} /> by <AccountLink account={v.publisher} />, {size(v.size)}</p>
                </li>
              ))}
            </ul>
          )}
          {tab === "dependencies" && (
            <div className="grid gap-10 sm:grid-cols-2">
              <section><h2 className="mb-3 text-[1.35rem] font-[650]">Depends on</h2>{shown.dependencies.length ? shown.dependencies.map(d => <p key={d.name} className="py-1"><a className={`${link} font-mono`} href={`/packages/${d.name}`}>{d.name}</a> <span className="text-slate">{d.version} or newer</span></p>) : <p className="text-slate">Nothing. Adding this package adds only this package.</p>}</section>
              <section><h2 className="mb-3 text-[1.35rem] font-[650]">Used by</h2>{dependents.length ? dependents.map(d => <p key={d} className="py-1"><a className={`${link} font-mono`} href={`/packages/${d}`}>{d}</a></p>) : <p className="text-slate">No other package here yet.</p>}</section>
            </div>
          )}
          {tab === "quality" && (
            <>
              <p className="mb-5 max-w-[40em] text-slate">Simple facts that make a package easier to find and use. They say nothing about whether its code is correct or safe.</p>
              <ul className="divide-y divide-silver border-y border-silver">
                {checks.map(c => <li key={c.title} className="flex gap-4 py-3"><span className={`inline-flex w-24 shrink-0 items-center gap-1.5 self-start font-semibold ${c.passed ? "text-eye-deep" : "text-slate"}`}>{c.passed ? <CircleCheck /> : <CircleDashed />}{c.passed ? "Yes" : "Not yet"}</span><div><p className="font-semibold">{c.title}</p>{!c.passed && <p className="text-base text-slate">{c.help}</p>}</div></li>)}
              </ul>
            </>
          )}
        </div>
        <aside className="grid content-start gap-7">
          <div className="max-md:hidden">{add}</div>
          {outline.length > 2 && <div className="max-md:hidden"><SideNav heading label="On this page" items={outline.map(o => ({ href: `#${o.id}`, text: o.text }))} /></div>}
          <Block title="Owners"><ul className="mt-2 grid gap-2">{owners.map(o => <li key={o.kind + o.login} className="flex items-center gap-3"><Avatar account={o} /><AccountLink account={o} /></li>)}</ul></Block>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-base">
            <Fact icon={<Tag />} term="Version"><span className="font-mono">{shown.version}</span></Fact>
            <Fact icon={<CalendarDays />} term="Published"><Time date={shown.published_at} /></Fact>
            <Fact icon={<Scale />} term="License">{details.license || <span className="text-slate">Not stated</span>}</Fact>
            <Fact icon={<HardDrive />} term="Size">{size(shown.size)}</Fact>
            <Fact icon={<Download />} term="Downloads">{downloads.toLocaleString("en")} in 30 days</Fact>
            <Fact icon={<ListChecks />} term="Quality"><a className={link} href={`${base}?tab=quality`}>{passed} of {checks.length}</a></Fact>
          </dl>
          {details.repository && <Block title="Source"><p className="flex items-start gap-1.5">{/^https:\/\/github\.com\//.test(details.repository) && <span className="pt-[0.2em]"><Github /></span>}<a className={`${link} wrap-anywhere`} rel="nofollow ugc noopener noreferrer" href={details.repository}>{details.repository.slice("https://".length).replace(/\/$/, "")}</a></p></Block>}
          <details className="text-base"><summary className="font-[650]">Checksum</summary><p className="mt-1 text-slate">SHA-256 of <a className={link} href={`/registry/${name}/${shown.version}.tar.gz`}>the archive</a></p><p className="font-mono text-[14px] wrap-anywhere">{shown.sha256}</p></details>
          <p className="text-base"><a className={`${link} ${withIcon}`} href={`https://github.com/thelynxden/registry/issues/new?title=${encodeURIComponent(`Report: ${name} ${shown.version}`)}`}><Flag />Report this package</a></p>
        </aside>
      </div>
    </div>
  );
}
const Fact = ({ term, icon, children }: { term: string; icon: ReactNode; children: ReactNode }) => <div><dt className={`${withIcon} font-[650]`}>{icon}{term}</dt><dd>{children}</dd></div>;

async function Files({ name, version, base, files, open }: { name: string; version: string; base: string; files: { path: string; size: number }[]; open?: string }) {
  const file = files.find(f => f.path === open);
  if (!file) return (
    <ul className="divide-y divide-silver border-y border-silver font-mono text-[15px]">
      {files.map(f => <li key={f.path} className="flex justify-between gap-4 py-2"><a className={`${link} ${withIcon} wrap-anywhere`} href={`${base}?tab=files&file=${encodeURIComponent(f.path)}`}><File />{f.path}</a><span className="shrink-0 text-slate">{size(f.size)}</span></li>)}
    </ul>
  );
  const archive = file.size <= MAX_SHOWN ? await archiveOf(await db(), name, version) : null, bytes = archive && await readFile(archive.archive, file.path);
  const text = bytes && !bytes.includes(0) ? bytes.toString("utf8").replace(/\r?\n$/, "").split(/\r?\n/) : null;
  return (
    <>
      <p className="mb-3 flex flex-wrap justify-between gap-x-6"><span className="font-mono font-medium wrap-anywhere">{file.path}</span><a className={link} href={`${base}?tab=files`}>All files</a></p>
      {text ? (
        <div tabIndex={0} role="region" aria-label={file.path} className="overflow-x-auto rounded-xl bg-snow py-4 font-mono text-[14.5px]/[1.65]">
          <ol className="w-max min-w-full">{text.map((l, i) => <li key={i} id={`L${i + 1}`} className="flex pr-5 whitespace-pre target:bg-eye/15"><a href={`#L${i + 1}`} aria-label={`Line ${i + 1}`} className="w-14 shrink-0 pr-4 text-right text-slate select-none">{i + 1}</a><code>{l || " "}</code></li>)}</ol>
        </div>
      ) : <p className="text-slate">{file.size > MAX_SHOWN ? "This file is too large to show here." : "This file is not text."} It is in <a className={link} href={`/registry/${name}/${version}.tar.gz`}>the archive</a>.</p>}
    </>
  );
}
