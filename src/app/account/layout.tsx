import { LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { currentUser } from "../../lib/session.ts";
import { Menu } from "./Menu.tsx";
import { signOut } from "./actions.ts";
import { Avatar, link, outline, profile, Verified } from "../../components/ui.tsx";

/** The menu at the side of every account page. Signed out, `/account` shows the sign-in and the others go there. */
export default async function Layout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  if (!user) return children;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-8 pt-10 md:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="grid content-start gap-6">
        <div className="flex items-center gap-3"><Avatar account={user} /><div className="min-w-0"><p className="leading-tight font-[650] wrap-anywhere">{user.name}{user.verified && <> <Verified /></>}</p><a className={`text-base ${link}`} href={profile(user)}>Public profile</a></div></div>
        <Menu />
        <form action={signOut}><button className={outline}><LogOut />Sign out</button></form>
      </aside>
      <div className="max-w-[760px] min-w-0">{children}</div>
    </div>
  );
}
