"use client";
import { usePathname } from "next/navigation";
import { SideNav } from "../../components/ui.tsx";

const PAGES = { "/account": "Packages", "/account/profile": "Profile", "/account/tokens": "Computers and tokens" };
export function Menu() {
  const path = usePathname();
  return <SideNav label="Account" items={Object.entries(PAGES).map(([href, text]) => ({ href, text, current: href === path }))} />;
}
