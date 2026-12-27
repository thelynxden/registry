import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

/** A problem to show as it is, without a stack trace. */
export class Problem extends Error {
  readonly hint: string;
  constructor(message: string, hint = "") { super(message); this.hint = hint; }
}
export interface Settings { site: string; token: string; login: string }
export const SITE = "https://den.lynxlang.dev";
export const settingsFile = () => join(process.env.LYNX_HOME || join(homedir(), ".lynx"), "admin.json");

export function load(): Settings {
  if (!existsSync(settingsFile())) throw new Problem("The tool is not set up on this computer.", "Run: den-admin setup");
  return JSON.parse(readFileSync(settingsFile(), "utf8")) as Settings;
}
/** Only this user can read it: it holds the token. */
export function save(settings: Settings) {
  mkdirSync(dirname(settingsFile()), { recursive: true });
  writeFileSync(settingsFile(), JSON.stringify(settings, null, 2) + "\n", { mode: 0o600 });
  // On Windows the mode does nothing, so take away what other accounts inherited
  if (process.platform === "win32" && process.env.USERNAME) spawnSync("icacls", [settingsFile(), "/inheritance:r", "/grant:r", `${process.env.USERNAME}:F`], { stdio: "ignore" });
}
export const forget = () => rmSync(settingsFile(), { force: true });

export function checkSite(text: string): string {
  let url: URL;
  try { url = new URL(text.includes("://") ? text : `https://${text}`); } catch { throw new Problem(`${text} is not an address.`); }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) throw new Problem("The site needs an https:// address: the token would travel unprotected.");
  return url.origin;
}
async function post(site: string, path: string, body: unknown, token?: string): Promise<{ status: number; value: any }> {
  let answer: Response;
  try {
    answer = await fetch(`${site}/registry/-/${path}`, { method: "POST", redirect: "error", signal: AbortSignal.timeout(20_000), headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
  } catch { throw new Problem(`Cannot reach ${site}.`, "Check your connection, and that the server is running."); }
  const text = await answer.text();
  if (answer.status === 401) throw new Problem("Your sign-in is no longer valid.", "Run: den-admin setup");
  if (!answer.headers.get("content-type")?.includes("json")) {
    if (answer.headers.get("content-type")?.startsWith("text/plain")) throw new Problem(sentence(text));
    throw new Problem(`${site} answered ${answer.status}.`, answer.status === 404 ? "Is the newest version of the site running? Restart its server to update it." : "");
  }
  return { status: answer.status, value: JSON.parse(text) };
}
const sentence = (text: string) => { const t = text.trim(); return t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? "" : "."); };
export const call = async <T>(action: string, input: Record<string, unknown> = {}) => { const { site, token } = load(); return (await post(site, `admin/${action}`, input, token)).value as T; };

export function openBrowser(url: string) {
  if (process.env.BROWSER === "none") return;
  const [command, args] = process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] as const : process.platform === "darwin" ? ["open", [url]] as const : ["xdg-open", [url]] as const;
  spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => { /* the address is on the screen */ }).unref();
}
/** Signs in through the browser. `show` gets the code and the address to open. */
export async function signIn(site: string, show: (code: string, url: string) => void): Promise<Settings> {
  const { value } = await post(site, "login", { device: hostname(), admin: true });
  const { code, secret, url, interval, expires_in } = value as { code: string; secret: string; url: string; interval: number; expires_in: number };
  if (new URL(url).origin !== site) throw new Problem(`The site calls itself ${new URL(url).origin}, not ${site}.`, "Check SITE_URL on the server.");
  show(code, url);
  for (const end = Date.now() + expires_in * 1000; Date.now() < end;) {
    await sleep(interval * 1000);
    const { status, value: answer } = await post(site, "login/finish", { secret });
    if (status === 200) return { site, token: answer.token, login: answer.login };
  }
  throw new Problem("Nobody approved the sign-in in time.", "Run it again.");
}
