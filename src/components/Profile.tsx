import { UsersRound } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findAccount } from "../lib/accounts.ts";
import { db } from "../lib/db.ts";
import { list } from "../lib/packages.ts";
import { Github } from "./brands.tsx";
import { PackageList } from "./PackageList.tsx";
import { Avatar, link, plural, title, Verified, withIcon } from "./ui.tsx";

type Kind = "person" | "team";
const LOGIN = /^[A-Za-z0-9-]{1,39}$/;
const find = async (kind: Kind, login: string) => LOGIN.test(login) ? findAccount(await db(), kind === "team" ? `team:${login}` : login) : null;
export async function describeAccount(kind: Kind, login: string): Promise<Metadata> {
  const account = await find(kind, login);
  return { title: account?.name ?? "Not found", description: account ? account.bio || `Lynx packages by ${account.name}.` : undefined };
}
export async function Profile({ kind, login }: { kind: Kind; login: string }) {
  const account = await find(kind, login);
  if (!account) notFound();
  const { packages, total } = await list(await db(), { owner: account, sort: "name", size: 100 });
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 pt-10 md:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="grid content-start gap-4">
        <Avatar account={account} large />
        <div>
          <h1 className={title.replace("clamp(2.2rem,5vw,3.6rem)", "2rem")}>{account.name}{account.verified && <> <Verified /></>}</h1>
          <p className="mt-1 text-slate">{account.kind === "team" ? <span className={withIcon}><UsersRound />Team</span> : <a className={`${link} ${withIcon}`} rel="nofollow noopener" href={`https://github.com/${account.login}`}><Github />{account.login} on GitHub</a>}</p>
        </div>
        {account.bio && <p className="wrap-anywhere">{account.bio}</p>}
        {account.verified && <p className="text-base text-slate">Verified by the Lynx maintainers. <a className={link} href="/verified">What it means</a></p>}
      </aside>
      <section className="min-w-0">
        <h2 className="display mb-5 text-[1.9rem]">{plural(total, "package")}</h2>
        {packages.length ? <PackageList packages={packages} /> : <p className="text-slate">Nothing published yet.</p>}
      </section>
    </div>
  );
}
