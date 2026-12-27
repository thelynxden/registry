import { Search as Icon } from "lucide-react";

/** A plain form: it works before any JavaScript runs. */
export function Search({ small, query = "" }: { small?: boolean; query?: string }) {
  return (
    <form action="/packages" role="search" className="flex gap-2">
      <div className="relative min-w-0 flex-1">
      <Icon className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate ${small ? "left-3" : "left-5 text-xl"}`} />
      <input name="q" type="search" defaultValue={query} aria-label="Search packages" placeholder="Search packages" title={small ? "Press / to search" : undefined} autoComplete="off" spellCheck={false} maxLength={100}
        className={`w-full rounded-[10px] bg-snow placeholder:text-slate ${small ? "py-2 pr-3 pl-10 text-base" : "border-2 border-ink py-4 pr-3 pl-13 text-xl max-sm:pl-12 max-sm:text-lg"}`} />
      </div>
      {!small && <button className="rounded-[10px] bg-ink px-4 sm:px-6 text-lg font-semibold text-snow hover:bg-eye-deep">Search</button>}
    </form>
  );
}
