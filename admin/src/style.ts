import chalk from "chalk";
import { stripVTControlCharacters } from "node:util";

// The colors of lynxlang.dev. Chalk turns them off when the output is not a terminal, and with NO_COLOR.
export const eye = chalk.hex("#0a9bf5"), dim = chalk.hex("#8b8fa3"), good = chalk.hex("#3fb97f"), bad = chalk.hex("#ff6b5e"), strong = chalk.bold;
export const badge = eye("✔ verified");

/** Text from other people, without the control characters that could change the terminal. */
export const clean = (text: unknown) => stripVTControlCharacters(String(text ?? "")).replace(/[\p{Cc}\p{Cf}]/gu, " ").trim();
const width = (text: string) => [...stripVTControlCharacters(text)].length;
const pad = (text: string, to: number) => text + " ".repeat(Math.max(0, to - width(text)));

export const heading = (text: string, note = "") => console.log(`\n  ${eye("◆")} ${strong(text)}${note ? `  ${dim(note)}` : ""}\n`);
export const done = (text: string) => console.log(`\n  ${good("✔")} ${text}\n`);
export const step = (text: string) => console.log(`  ${good("✔")} ${text}`);
export const failed = (text: string, hint = "") => console.error(`\n  ${bad("✖")} ${text}${hint ? `\n    ${dim(hint)}` : ""}\n`);
export const none = (text: string) => console.log(`  ${dim(text)}\n`);

export function table(columns: string[], rows: string[][]) {
  const widths = columns.map((c, i) => Math.max(width(c), ...rows.map(r => width(r[i] ?? ""))));
  const line = (cells: string[]) => "  " + cells.map((c, i) => i === cells.length - 1 ? c : pad(c, widths[i]!)).join("   ");
  console.log(line(columns.map(c => dim(c))));
  console.log("  " + dim(widths.map(w => "─".repeat(w)).join("───")));
  for (const row of rows) console.log(line(row));
  console.log();
}
export function facts(rows: [string, string][]) {
  const longest = Math.max(...rows.map(([k]) => width(k)));
  for (const [key, value] of rows) console.log(`  ${dim(pad(key, longest))}   ${value}`);
  console.log();
}

/** Shows that something is going on, on a terminal only. */
export async function waiting<T>(text: string, work: Promise<T>): Promise<T> {
  if (!process.stdout.isTTY) return work;
  const frames = [..."⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏"];
  let i = 0;
  const timer = setInterval(() => process.stdout.write(`\r  ${eye(frames[i++ % frames.length]!)} ${text}`), 80);
  try { return await work; }
  finally { clearInterval(timer); process.stdout.write("\r\x1b[2K"); }
}
const days = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const date = (value: string | null) => value ? days.format(new Date(value)) : "never";
