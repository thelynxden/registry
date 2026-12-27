"use client";
import { Check, Copy, X } from "lucide-react";
import { useState } from "react";

/** A line to copy. */
export function Command({ text, label = "command" }: { text: string; label?: string }) {
  const [state, setState] = useState("Copy");
  async function copy() {
    try { await navigator.clipboard.writeText(text); setState("Copied"); }
    catch { setState("Copy failed"); }
    setTimeout(() => setState("Copy"), 1600);
  }
  return (
    <div className="flex items-center gap-3 rounded-xl bg-ink py-2.5 pr-2.5 pl-4 text-snow">
      <code className="min-w-0 flex-1 font-mono text-[15px]/[1.6] wrap-anywhere">{text}</code>
      <button onClick={copy} aria-label={`${state} the ${label}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-snow/12 px-3 py-1.5 text-[0.95rem] font-semibold hover:bg-snow hover:text-ink">{state === "Copy" ? <Copy /> : state === "Copied" ? <Check /> : <X />}{state}</button>
    </div>
  );
}
