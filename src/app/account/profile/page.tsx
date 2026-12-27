import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { link } from "../../../components/ui.tsx";
import { currentUser } from "../../../lib/session.ts";
import { ProfileForm } from "./ProfileForm.tsx";

export const metadata: Metadata = { title: "Profile", robots: { index: false } };
export default async function Page() {
  const user = await currentUser();
  if (!user) redirect("/account");
  return (
    <>
      <h1 className="display mb-2 text-[2.2rem]">Profile</h1>
      <p className="mb-7 max-w-[40em] text-slate">Everybody can see this next to your packages.</p>
      <ProfileForm name={user.name === user.login ? "" : user.name} login={user.login} bio={user.bio} />
      <h2 className="display mt-14 mb-2 text-[1.5rem]">Verification</h2>
      <p className="max-w-[40em] text-slate">{user.verified ? "Your account is verified." : "Your account isn't verified. The Lynx maintainers choose verified accounts themselves, so there is nothing to apply for."} <a className={link} href="/verified">What it means</a></p>
    </>
  );
}
