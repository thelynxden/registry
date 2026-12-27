import type { Summary } from "../lib/registry.ts";
import { Time } from "./Time.tsx";

export function PackageList({ packages }: { packages: Summary[] }) {
  return (
    <ul className="divide-y divide-silver border-y border-silver">
      {packages.map(p => (
        <li key={p.name} className="relative grid gap-x-6 py-4 hover:bg-snow/60 sm:grid-cols-[1fr_auto] sm:px-3">
          <div className="min-w-0">
            <a href={`/packages/${p.name}`} className="font-mono text-[1.15rem] font-medium wrap-anywhere after:absolute after:inset-0">{p.name}</a>
            <p className="text-slate">{p.description || "No description"}</p>
          </div>
          <p className="text-base text-slate sm:text-right"><span className="font-mono">{p.version}</span><br className="hidden sm:block" /> <Time date={p.published_at} /></p>
        </li>
      ))}
    </ul>
  );
}
