import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { NAME } from "../lib/archive.ts";
import { db } from "../lib/db.ts";
import { dependentsOf, detailsOf, latestOf, ownersOf, versionsOf } from "../lib/registry.ts";
import { Command } from "./Command.tsx";
import { Readme } from "./Readme.tsx";
import { Time } from "./Time.tsx";

const size = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const link = "underline decoration-eye";

/** A package's page, for one version or the latest. */
export async function Package({ name, version }: { name: string; version?: string }) {
  if (!NAME.test(name)) notFound();
  const database = await db();
  const versions = await versionsOf(database, name), latest = latestOf(versions);
  const shown = version ? versions.find(v => v.version === version) : latest;
  if (!shown || !latest) notFound();
  const [details, owners, dependents] = await Promise.all([detailsOf(database, name, shown.version), ownersOf(database, name), dependentsOf(database, name)]);
  if (!details) notFound();
  // The page already has the package's name as its title
  const lines = details.readme.trim().split("\n"), titled = lines[0]?.replace(/^#\s+/, "").trim().toLowerCase() === name;
  const readme = (titled ? lines.slice(1) : lines).join("\n").trim();
  return (
    <div className="pt-8">
      <h1 className="display text-[clamp(2.2rem,5vw,3.6rem)] wrap-anywhere">{name}</h1>
      <p className="mt-3 max-w-[40em] text-xl/[1.45] text-slate">{details.description || "No description"}</p>
      {shown !== latest && <p className="mt-5 w-fit rounded-xl bg-snow px-4 py-2.5">This is version {shown.version}. The latest is <a className={link} href={`/packages/${name}`}>{latest.version}</a>.</p>}
      <div className="mt-6 max-w-[560px]"><Command text={shown === latest ? `den add ${name}` : `den add ${name}@${shown.version}`} /></div>
      <div className="mt-10 grid gap-x-16 gap-y-12 md:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">{readme ? <Readme text={readme} /> : <p className="text-slate">This package has no README.md.</p>}</div>
        <aside className="grid content-start gap-7 md:row-start-1 md:col-start-2">
          <Block title="Version">
            <p><span className="font-mono">{shown.version}</span>, <Time date={shown.published_at} /></p>
            <p className="text-slate">{size(shown.size)}, {details.files.length} {details.files.length === 1 ? "file" : "files"}, published by {shown.publisher}</p>
          </Block>
          <Block title="Owners">{owners.map(o => <p key={o}><a className={link} href={`https://github.com/${encodeURIComponent(o)}`} rel="nofollow noopener">{o}</a></p>)}</Block>
          <Block title="Depends on">
            {shown.dependencies.length ? shown.dependencies.map(d => <p key={d.name}><a className={`${link} font-mono`} href={`/packages/${d.name}`}>{d.name}</a> <span className="text-slate">{d.version} or newer</span></p>) : <p className="text-slate">Nothing</p>}
          </Block>
          {dependents.length > 0 && <Block title="Used by">{dependents.map(d => <p key={d}><a className={`${link} font-mono`} href={`/packages/${d}`}>{d}</a></p>)}</Block>}
          <Block title={versions.length === 1 ? "1 version" : `${versions.length} versions`}>
            <ul className="max-h-72 overflow-y-auto" tabIndex={versions.length > 8 ? 0 : undefined}>
              {versions.map(v => <li key={v.version} className="flex justify-between gap-4 py-0.5"><a className={`font-mono ${v === shown ? "font-semibold" : link}`} aria-current={v === shown ? "page" : undefined} href={v === latest ? `/packages/${name}` : `/packages/${name}/${v.version}`}>{v.version}</a><span className="text-slate"><Time date={v.published_at} /></span></li>)}
            </ul>
          </Block>
          <details>
            <summary className="font-[650]">Files and checksum</summary>
            <ul className="mt-2 grid gap-1 font-mono text-[14px]">{details.files.map(f => <li key={f.path} className="flex justify-between gap-3"><span className="wrap-anywhere">{f.path}</span><span className="shrink-0 text-slate">{size(f.size)}</span></li>)}</ul>
            <p className="mt-3 text-base text-slate">SHA-256 of <a className={link} href={`/registry/${name}/${shown.version}.tar.gz`}>the archive</a></p>
            <p className="font-mono text-[14px] wrap-anywhere">{shown.sha256}</p>
          </details>
        </aside>
      </div>
    </div>
  );
}
function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className="text-base"><h2 className="mb-1 text-[1.05rem] font-[650]">{title}</h2>{children}</section>;
}
