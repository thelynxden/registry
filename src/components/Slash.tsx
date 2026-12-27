"use client";
import { useEffect } from "react";

/** `/` moves to the search box, unless somebody is typing. */
export function Slash() {
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return;
      const box = [...document.querySelectorAll<HTMLInputElement>("input[type=search]")].at(-1);
      if (box) { e.preventDefault(); box.focus(); box.select(); }
    }
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);
  return null;
}
