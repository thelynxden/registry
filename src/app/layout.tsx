import { BadgeCheck, BookOpen, CircleUserRound, Flag, House, Package, Upload } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Discord, Github } from "../components/brands.tsx";
import { Slash } from "../components/Slash.tsx";
import { Search } from "../components/Search.tsx";
import { siteUrl } from "../lib/session.ts";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Den, packages for Lynx", template: "%s, Den" },
  description: "Find and publish packages for the Lynx programming language.",
  openGraph: { siteName: "Den", type: "website" },
};
export const viewport = { themeColor: "#e6eaf1" };

const nav = "inline-flex items-center gap-1.5 underline-offset-[0.2em] hover:underline";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col">
        <Slash />
        <a href="#main" className="absolute -left-[999px] z-20 bg-snow px-3.5 py-2 focus:top-4 focus:left-4">Skip to content</a>
        <header className="wrap flex flex-wrap items-center gap-x-3 gap-y-3 py-4 sm:gap-x-7">
          <a href="/" aria-label="Den home" className="inline-flex items-center gap-2.5 text-[1.3rem] font-[750] tracking-[-0.03em] [font-stretch:116%]">
  
            <img src="/mark.png" alt="" width="34" height="35" /><span>Lynx <span className="font-[450]">Den</span></span>
          </a>
          <div className="order-last w-full sm:order-none sm:ml-auto sm:w-72"><Search small /></div>
          <nav aria-label="Main" className="ml-auto flex gap-4 sm:ml-0 sm:gap-6">
            <a className={nav} href="/packages"><Package className="max-sm:hidden" />Browse</a>
            <a className={nav} href="/publish"><Upload className="max-sm:hidden" />Publish</a>
            <a className={nav} href="https://docs.lynxlang.dev/den"><BookOpen className="max-sm:hidden" />Docs</a>
            <a className={nav} href="/account"><CircleUserRound className="max-sm:hidden" />Account</a>
          </nav>
        </header>
        <main id="main" className="wrap flex-1 pb-24">{children}</main>
        <footer className="bg-ink py-9 text-snow">
          <div className="wrap flex flex-wrap items-center gap-x-8 gap-y-3">
            <p className="flex-[1_1_320px] text-base text-silver">Packages belong to the people who publish them. Read a package before you depend on it.</p>
            <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
              <a className={nav} href="https://lynxlang.dev"><House />lynxlang.dev</a>
              <a className={nav} href="/verified"><BadgeCheck />Verified accounts</a>
              <a className={nav} href="https://github.com/thelynxden/registry"><Github />Source</a>
              <a className={nav} href="https://discord.lynxlang.dev"><Discord />Discord</a>
              <a className={nav} href="https://github.com/thelynxden/registry/issues"><Flag />Report a package</a>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
