import { redirect } from "next/navigation";

/** Where the search used to be. */
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  redirect(`/packages?${new URLSearchParams({ q: String((await searchParams).q ?? "") })}`);
}
