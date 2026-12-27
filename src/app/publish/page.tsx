import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Command } from "../../components/Command.tsx";
import { link, mono, SideNav, title } from "../../components/ui.tsx";
import { MAX_ARCHIVE } from "../../lib/archive.ts";

export const metadata: Metadata = { title: "Publish a package", description: "How to publish a Lynx library so that others can add it with den add." };
const pre = "overflow-x-auto rounded-xl bg-snow px-5 py-4 font-mono text-[14.5px]/[1.65]";
const PARTS = { library: "Make it a library", login: "Sign in", publish: "Publish", details: "Make it easy to find", ci: "Publish from CI", rules: "Rules" };

export default function Publish() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-8 pt-10 md:grid-cols-[220px_minmax(0,1fr)]">
      <aside><div className="md:sticky md:top-8"><SideNav heading label="On this page" items={Object.entries(PARTS).map(([id, text]) => ({ href: `#${id}`, text }))} /></div></aside>
      <div className="max-w-[760px] min-w-0">
        <h1 className={title}>Publish a package.</h1>
        <p className="mt-4 text-xl/[1.45] text-slate">Any Lynx library can be a package. It takes a few minutes the first time and one command after that.</p>
        <div className="mt-10 grid gap-12">
          <Part id="library">
            <p>Create one with <code className={mono}>den new my-library --library</code>, or set the output type of a project you have. <code className={mono}>lynx.yaml</code> needs at least this:</p>
            <pre tabIndex={0} className={pre}>{`Project:
  Name: my-library
  Version: 0.1.0
  Description: What it does, in one sentence

Output:
  Type: Library`}</pre>
          </Part>
          <Part id="login">
            <Command text="den login" />
            <p>Your browser opens. Sign in with GitHub, check that the code matches the one in your terminal, and approve. Den remembers it on that computer.</p>
          </Part>
          <Part id="publish">
            <p>Run this in the library's folder:</p>
            <Command text="den publish" />
            <p>For the next version, raise <code className={mono}>Version</code> and run it again.</p>
          </Part>
          <Part id="details">
            <p>These are optional. They show on the package's page, and topics help people find it:</p>
            <pre tabIndex={0} className={pre}>{`Project:
  License: MIT
  Repository: https://github.com/you/my-library
  Keywords:
    - text
    - parsing`}</pre>
            <p>A <code className={mono}>README.md</code> in the same folder becomes the front page. The Quality tab of your package shows what is still missing.</p>
          </Part>
          <Part id="ci">
            <p>Where there is no browser, <a className={link} href="/account/tokens">make a token</a>, store it as a secret, and give it to Den as <code className={mono}>LYNX_REGISTRY_TOKEN</code>.</p>
          </Part>
          <Part id="rules">
            <ul className="grid list-disc gap-2 pl-5 text-slate">
              <li>The first person to publish a name owns it. Only its owners can publish more versions.</li>
              <li>A published version can never change, so nobody's build breaks. Fix mistakes in a new version.</li>
              <li>Everything in the folder is uploaded, except <code className={mono}>.git</code>, <code className={mono}>.lynx</code> and the build output. Check that it holds no passwords.</li>
              <li>A package can depend only on other packages in the registry.</li>
              <li>An archive can have at most {MAX_ARCHIVE / 1024 / 1024} MB, compressed.</li>
              <li>Harmful packages, and names meant to be mistaken for another package, are removed.</li>
            </ul>
          </Part>
        </div>
      </div>
    </div>
  );
}
const Part = ({ id, children }: { id: keyof typeof PARTS; children: ReactNode }) => <section id={id} className="grid scroll-mt-8 gap-3"><h2 className="text-[1.5rem] font-[700] [font-stretch:116%]">{PARTS[id]}</h2>{children}</section>;
