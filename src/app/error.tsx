"use client";
import { RotateCw } from "lucide-react";

export default function Failed({ reset }: { reset: () => void }) {
  return (
    <div className="max-w-[760px] pt-[clamp(40px,12vh,130px)]">
      <h1 className="display text-[clamp(2.2rem,5vw,3.6rem)]">The page didn't load.</h1>
      <p className="mt-4 mb-7 text-xl text-slate">The registry had a problem. Packages you already use are on your computer and keep working.</p>
      <button onClick={reset} className="inline-flex items-center gap-2 rounded-[10px] bg-ink px-5 py-3 font-semibold text-snow hover:bg-eye-deep"><RotateCw />Try again</button>
    </div>
  );
}
