/** A plain form: it works before any JavaScript runs. */
export function Search({ small, query = "" }: { small?: boolean; query?: string }) {
  return (
    <form action="/packages" role="search" className="flex gap-2">
      <input name="q" type="search" defaultValue={query} aria-label="Search packages" placeholder="Search packages" title={small ? "Press / to search" : undefined} autoComplete="off" spellCheck={false} maxLength={100}
        className={`min-w-0 flex-1 rounded-[10px] bg-snow placeholder:text-slate ${small ? "px-3.5 py-2 text-base" : "border-2 border-ink px-5 py-4 text-xl"}`} />
      {!small && <button className="rounded-[10px] bg-ink px-6 text-lg font-semibold text-snow hover:bg-eye-deep">Search</button>}
    </form>
  );
}
