import type { Metadata } from "next";
import { link, title, Verified } from "../../components/ui.tsx";

export const metadata: Metadata = { title: "Verified accounts", description: "What the verified badge in the Den means, and who gives it." };
export default function Page() {
  return (
    <div className="max-w-[720px] pt-8">
      <h1 className={title}>Verified accounts <Verified /></h1>
      <p className="mt-4 text-xl/[1.45] text-slate">The badge means that the Lynx maintainers know who is behind an account.</p>
      <div className="prose mt-10">
        <h2>Who gets one</h2>
        <p>Maintainers of Lynx choose verified accounts themselves. You can't apply for a badge, and nobody can buy one.</p>
        <h2>What it doesn't mean</h2>
        <p>Nobody has checked the code of a verified account's packages. Read a package before you depend on it, whoever publishes it.</p>
        <h2>What to look for</h2>
        <p>The badge is always next to the account's name, on its profile and its packages. Lynx's own packages come from <a href="/teams/lynx">Team Lynx</a>. If somebody else claims to be the project, <a className={link} href="https://github.com/thelynxden/registry/issues">report it</a>.</p>
      </div>
    </div>
  );
}
