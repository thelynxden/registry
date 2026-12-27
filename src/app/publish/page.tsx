import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Command } from "../../components/Command.tsx";
import { MAX_ARCHIVE } from "../../lib/archive.ts";
import { registryUrl } from "../../lib/session.ts";

export const metadata: Metadata = { title: "Publish a package", description: "How to publish a Lynx library so that others can add it with den add." };
export const dynamic = "force-dynamic";
const mono = "rounded-[5px] bg-snow/70 px-1.5 py-0.5 font-mono text-[0.9em]";

export default function Publish() {
  return (
    <div className="max-w-[760px] pt-8">
      <h1 className="display animate-focus text-[clamp(2.2rem,5vw,3.6rem)]">Publish a package.</h1>
      <p className="mt-4 text-xl/[1.45] text-slate">Any Lynx library can be a package. It takes a few minutes the first time and one command after that.</p>
      <ol className="mt-10 grid gap-9">
        <Step title="Make it a library">
          <p>Create one with <code className={mono}>den new my-library --library</code>, or set the output type of a project you have. <code className={mono}>lynx.yaml</code> holds what people see here:</p>
          <pre tabIndex={0} className="overflow-x-auto rounded-xl bg-snow px-5 py-4 font-mono text-[14.5px]/[1.65]">{`Project:
  Name: my-library
  Version: 0.1.0
  Description: What it does, in one sentence

Output:
  Type: Library`}</pre>
          <p>A <code className={mono}>README.md</code> next to it becomes the package's page.</p>
        </Step>
        <Step title="Get a token">
          <p><a className="underline decoration-eye" href="/account">Sign in with GitHub</a> and create a token. It lets Den publish as you, so keep it to yourself.</p>
        </Step>
        <Step title="Tell Den about it">
          <p>Set two environment variables. In PowerShell:</p>
          <Command text={`$env:LYNX_REGISTRY = "${registryUrl()}"`} />
          <Command text={`$env:LYNX_REGISTRY_TOKEN = "your token"`} />
          <p>In other shells:</p>
          <Command text={`export LYNX_REGISTRY=${registryUrl()}`} />
          <Command text={`export LYNX_REGISTRY_TOKEN="your token"`} />
        </Step>
        <Step title="Publish">
          <p>Run this in the library's folder:</p>
          <Command text="den publish" />
          <p>For the next version, raise <code className={mono}>Version</code> and run it again.</p>
        </Step>
      </ol>
      <h2 className="display mt-16 mb-4 text-[1.9rem]">Rules</h2>
      <ul className="grid list-disc gap-2 pl-5 text-slate">
        <li>The first person to publish a name owns it. Only its owner can publish more versions.</li>
        <li>A published version can never change, so nobody's build breaks. Fix mistakes in a new version.</li>
        <li>Everything in the folder is uploaded, except <code className={mono}>.git</code>, <code className={mono}>.lynx</code> and the build output. Check that it holds no passwords.</li>
        <li>A package can depend only on other packages in the registry.</li>
        <li>An archive can have at most {MAX_ARCHIVE / 1024 / 1024} MB, compressed.</li>
        <li>Harmful packages, and names meant to be mistaken for another package, are removed.</li>
      </ul>
    </div>
  );
}
function Step({ title, children }: { title: string; children: ReactNode }) {
  return <li className="grid gap-3"><h2 className="text-[1.35rem] font-[650]">{title}</h2>{children}</li>;
}
