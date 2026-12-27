import { Download } from "lucide-react";
import type { Summary } from "../lib/packages.ts";
import { Time } from "./Time.tsx";
import { AccountLink, withIcon } from "./ui.tsx";

export function PackageList({ packages }: { packages: Summary[] }) {
  return (
    <ul className="divide-y divide-silver border-y border-silver">
      {packages.map(p => (
        <li key={p.name} className="relative grid gap-x-6 gap-y-1 py-4 hover:bg-snow/60 sm:grid-cols-[1fr_auto] sm:px-3">
          <div className="min-w-0">
            <a href={`/packages/${p.name}`} className="font-mono text-[1.15rem] font-medium wrap-anywhere after:absolute after:inset-0">{p.name}</a> <span className="ml-1 font-mono text-base text-slate">{p.version}</span>
            <p className="text-slate">{p.description || "No description"}</p>
            {p.keywords.length > 0 && <p className="relative z-10 mt-1 flex w-fit flex-wrap gap-x-3 text-base">{p.keywords.map(k => <a key={k} className="text-eye-deep hover:underline" href={`/packages?topic=${k}`}>{k}</a>)}</p>}
          </div>
          <p className="text-base text-slate sm:text-right"><AccountLink account={p.owner} plain /><br className="hidden sm:block" /><span className="sm:hidden">, </span><Time date={p.published_at} /><br className="hidden sm:block" /><span className="sm:hidden">, </span><span className={withIcon} title="Downloads in 30 days"><Download aria-label="Downloads in 30 days" />{p.downloads.toLocaleString("en")}</span></p>
        </li>
      ))}
    </ul>
  );
}
