"use client";
import { MonitorSmartphone, Package, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { SideNav } from "../../components/ui.tsx";

const PAGES = [["/account", "Packages", Package], ["/account/profile", "Profile", UserRound], ["/account/tokens", "Computers and tokens", MonitorSmartphone]] as const;
export function Menu() {
  const path = usePathname();
  return <SideNav label="Account" items={PAGES.map(([href, text, Icon]) => ({ href, text, icon: <Icon />, current: href === path }))} />;
}
