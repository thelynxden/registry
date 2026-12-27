#!/usr/bin/env node
// Runs den.lynxlang.dev from the command line. See README.md.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { call, checkSite, forget, load, openBrowser, Problem, save, signIn, SITE } from "./api.ts";
import { bad, badge, clean, date, dim, done, eye, facts, failed, heading, none, step, strong, table, waiting } from "./style.ts";

interface Account { login: string; kind: string; name: string; verified: boolean }
interface Listed { account: Account; blocked: boolean; created_at: string; packages: number }
interface Summary { name: string; version: string; description: string; owner: Account; downloads: number; published_at: string }
interface Token { id: number; name: string; ending: string; last_used_at: string | null; created_at: string }
interface Details { name: string; versions: { version: string; published_at: string; publisher: Account }[]; owners: Account[]; dependents: string[]; downloads: number; featured: boolean }

const id = (a: { kind: string; login: string }) => a.kind === "team" ? `team:${clean(a.login)}` : clean(a.login);
const who = (a: Account) => `${clean(a.name)}${a.verified ? ` ${badge}` : ""}`;

async function ask(question: string): Promise<string> {
  if (!process.stdin.isTTY) throw new Problem("This needs an answer, and there is no terminal to ask in.", "Add --yes to go ahead without a question.");
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await lines.question(`  ${eye("?")} ${question} `)).trim(); } finally { lines.close(); }
}
/** For what cannot be undone: the name has to be typed. */
async function confirm(what: string, name: string, yes: boolean) {
  console.log(`\n  ${bad("!")} ${what}`);
  if (!yes && await ask(`Type ${strong(name)} to go ahead:`) !== name) throw new Problem("Nothing was changed.");
}

interface Options { yes: boolean; verified: boolean; site?: string; name?: string; bio?: string; "no-link": boolean }
interface Command { group: string; usage: string; about: string; args: [least: number, most: number]; run: (args: string[], options: Options) => Promise<void> }

const COMMANDS: Record<string, Command> = {
  setup: { group: "Start", usage: "setup", about: "Sign in, and make the den-admin command work everywhere", args: [0, 0], async run(_, options) {
    heading("Setting up den-admin");
    const site = checkSite(options.site ?? SITE);
    step(`Node.js ${process.versions.node}`);
    const settings = await signInAt(site);
    save(settings);
    step(`Signed in as ${strong(clean(settings.login))}`);
    if (!options["no-link"]) {
      const folder = dirname(import.meta.dirname), windows = process.platform === "win32";
      // On Windows npm is a script, which only runs through a shell. The command is fixed text.
      const linked = windows ? spawnSync("npm link", { cwd: folder, shell: true, stdio: "ignore" }) : spawnSync("npm", ["link"], { cwd: folder, stdio: "ignore" });
      if (linked.status === 0) step(`${strong("den-admin")} works in every folder`);
      else console.log(`  ${dim("•")} Could not install the command. Run it here with: node ${join(folder, "src", "main.ts")}`);
    }
    await COMMANDS.status!.run([], options);
  } },
  status: { group: "Start", usage: "status", about: "The site at a glance", args: [0, 0], async run() {
    const { site, login } = load();
    const s = await waiting("Loading", call<{ people: number; teams: number; verified: number; packages: number; versions: number; downloads: number; announcement: string; featured: string[] }>("overview"));
    heading(new URL(site).host, `signed in as ${clean(login)}`);
    facts([["Packages", `${strong(s.packages)} ${dim(`in ${s.versions} versions`)}`], ["Accounts", `${strong(s.people)} ${dim(`people, ${s.teams} ${s.teams === 1 ? "team" : "teams"}`)}`], ["Verified", strong(s.verified)], ["Downloads", `${strong(s.downloads)} ${dim("in 30 days")}`],
      ["Featured", s.featured.map(clean).join(", ") || dim("none")], ["Announcement", clean(s.announcement) || dim("none")]]);
  } },
  logout: { group: "Start", usage: "logout", about: "Forget the sign-in on this computer", args: [0, 0], async run() {
    forget();
    done("Signed out on this computer.");
    none("To end the sign-in on the site too, use Account, Computers and tokens.");
  } },

  users: { group: "Accounts", usage: "users [search]", about: "List accounts (--verified for those with a badge)", args: [0, 1], async run([query], { verified }) {
    const found = await waiting("Loading", call<Listed[]>("accounts", { query, verified }));
    heading("Accounts", `${found.length}${found.length === 100 ? " newest" : ""}`);
    if (!found.length) return none("Nobody matches.");
    table(["Account", "Name", "Packages", "Since", ""], found.map(f => [strong(id(f.account)), clean(f.account.name), String(f.packages), date(f.created_at), f.blocked ? bad("blocked") : f.account.verified ? badge : ""]));
  } },
  user: { group: "Accounts", usage: "user <account>", about: "Everything about one account", args: [1, 1], async run([account]) {
    const u = await waiting("Loading", call<Account & { bio: string; blocked: boolean; created_at: string; packages: Summary[]; tokens: Token[] }>("account", { account }));
    heading(clean(u.name), id(u));
    facts([["Status", u.blocked ? bad("blocked") : u.verified ? badge : dim("not verified")], ["Since", date(u.created_at)], ["About", clean(u.bio) || dim("empty")], ["Packages", u.packages.map(p => clean(p.name)).join(", ") || dim("none")]]);
    if (u.tokens.length) table(["Token", "Name", "Ends with", "Last used"], u.tokens.map(t => [String(t.id), clean(t.name), clean(t.ending), date(t.last_used_at)]));
  } },
  verify: change("Accounts", "verify <account>", "Give the verified badge", r => `${strong(r.account)} is now ${badge}`),
  unverify: change("Accounts", "unverify <account>", "Take the badge away", r => `${strong(r.account)} is no longer verified`),
  block: change("Accounts", "block <account>", "Sign an account out and keep it out", r => `${strong(r.account)} is blocked. Its packages are still there.`),
  unblock: change("Accounts", "unblock <account>", "Let it in again", r => `${strong(r.account)} can sign in again`),
  edit: { group: "Accounts", usage: "edit <account> --name <text> --bio <text>", about: "Change a display name or description", args: [1, 1], async run([account], { name, bio }) {
    if (name === undefined && bio === undefined) throw new Problem("Say what to change.", "For example: den-admin edit team:lynx --name \"Lynx Team\"");
    const r = await call<{ account: string }>("profile", { account, name, bio });
    done(`Saved ${strong(clean(r.account))}`);
  } },

  packages: { group: "Packages", usage: "packages [search]", about: "List packages", args: [0, 1], async run([query]) {
    const found = await waiting("Loading", call<Summary[]>("packages", { query }));
    heading("Packages", String(found.length));
    if (!found.length) return none("Nothing matches.");
    table(["Package", "Version", "Owner", "Downloads", "Updated"], found.map(p => [strong(clean(p.name)), clean(p.version), who(p.owner), String(p.downloads), date(p.published_at)]));
  } },
  package: { group: "Packages", usage: "package <name>", about: "Versions, owners and users of a package", args: [1, 1], async run([name]) {
    const p = await waiting("Loading", call<Details>("package", { package: name }));
    heading(clean(p.name), p.featured ? "featured" : "");
    facts([["Owners", p.owners.map(o => `${id(o)}${o.verified ? ` ${badge}` : ""}`).join(", ")], ["Downloads", `${p.downloads} ${dim("in 30 days")}`], ["Used by", p.dependents.map(clean).join(", ") || dim("no other package")]]);
    table(["Version", "Published", "By"], p.versions.map(v => [strong(clean(v.version)), date(v.published_at), id(v.publisher)]));
  } },
  feature: change("Packages", "feature <package>", "Show a package on the front page", r => `${strong(r.package)} is on the front page`),
  unfeature: change("Packages", "unfeature <package>", "Take it off the front page", r => `${strong(r.package)} is off the front page`),
  "add-owner": { group: "Packages", usage: "add-owner <package> <account>", about: "Let another account publish it", args: [2, 2], async run([name, account]) {
    const r = await call<{ package: string; account: string }>("addOwner", { package: name, account });
    done(`${strong(clean(r.account))} owns ${strong(clean(r.package))}`);
  } },
  "remove-owner": { group: "Packages", usage: "remove-owner <package> <account>", about: "Stop an account from publishing it", args: [2, 2], async run([name, account]) {
    const r = await call<{ package: string; account: string }>("removeOwner", { package: name, account });
    done(`${strong(clean(r.account))} no longer owns ${strong(clean(r.package))}`);
  } },
  remove: { group: "Packages", usage: "remove <package>[@version]", about: "Delete a package or one version, for good", args: [1, 1], async run([target], { yes }) {
    const [name = "", version] = target!.split("@"), p = await call<Details>("package", { package: name });
    if (p.dependents.length) console.log(`\n  ${bad("!")} These packages use it and will stop working for new users: ${p.dependents.map(clean).join(", ")}`);
    await confirm(version ? `This deletes ${strong(clean(target))} for good.` : `This deletes ${strong(clean(name))} and its ${p.versions.length} versions for good.`, target!, yes);
    const r = await call<{ versions: string[] }>("remove", { package: name, version });
    done(`Deleted ${strong(clean(name))} ${r.versions.map(clean).join(", ")}`);
  } },

  "create-team": { group: "Teams", usage: "create-team <team> <display name>", about: "Make an account that several people publish for", args: [2, 2], async run([team, name]) {
    const r = await call<{ account: string }>("createTeam", { team, name });
    done(`Created ${strong(clean(r.account))}`);
  } },
  "create-token": { group: "Teams", usage: "create-token <team> <purpose>", about: "Make a token to publish as a team, such as team:lynx", args: [2, 2], async run([account, name]) {
    const r = await call<{ account: string; token: string }>("createToken", { account, name });
    done(`A token to publish as ${strong(clean(r.account))}. It is not shown again:`);
    console.log(`  ${eye(clean(r.token))}\n`);
    none("Give it to Den as LYNX_REGISTRY_TOKEN, and keep it secret.");
  } },
  "delete-token": { group: "Teams", usage: "delete-token <team> <number>", about: "End a token (numbers are in: user <team>)", args: [2, 2], async run([account, number]) {
    const r = await call<{ account: string }>("deleteToken", { account, id: Number(number) });
    done(`Deleted a token of ${strong(clean(r.account))}`);
  } },

  announce: { group: "Site", usage: "announce [text]", about: "Show a line on the front page; without text, remove it", args: [0, 1], async run([text]) {
    await call("announce", { text });
    done(text ? "The front page shows your announcement" : "The announcement is gone");
  } },
  log: { group: "Site", usage: "log", about: "What maintainers changed", args: [0, 0], async run() {
    const rows = await waiting("Loading", call<{ at: string; actor: string; action: string; detail: Record<string, unknown> }[]>("log"));
    heading("Latest changes");
    if (!rows.length) return none("Nothing yet.");
    table(["When", "Who", "What", ""], rows.map(r => [new Date(r.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }), clean(r.actor), strong(clean(r.action)), dim(Object.values(r.detail).flat().map(clean).join(" "))]));
  } },
};

/** A command whose only argument is an account or a package, named like the action it runs. */
function change(group: string, usage: string, about: string, say: (r: { account: string; package: string }) => string): Command {
  const [action = "", argument = ""] = usage.replace(/[<>]/g, "").split(" ");
  return { group, usage, about, args: [1, 1], async run([value]) {
    const r = await call<{ account?: string; package?: string }>(action, { [argument]: value });
    done(say({ account: clean(r.account), package: clean(r.package) }));
  } };
}
async function signInAt(site: string) {
  const approval = signIn(site, (code, url) => {
    console.log(`\n  Approve this in your browser. The code there must be the same:\n\n    ${strong(eye(code))}\n\n  ${dim(url)}\n`);
    openBrowser(url);
  });
  return approval;
}
function help() {
  heading("den-admin", "runs den.lynxlang.dev");
  const longest = Math.max(...Object.values(COMMANDS).map(c => c.usage.length));
  for (const [group, commands] of Map.groupBy(Object.values(COMMANDS), c => c.group)) {
    console.log(`  ${strong(group)}`);
    for (const c of commands) console.log(`    ${eye(c.usage.padEnd(longest))}   ${dim(c.about)}`);
    console.log();
  }
  none("An account is a GitHub name, such as ada, or a team, such as team:lynx.");
}

async function main() {
  const { positionals: [name, ...args], values } = parseArgs({ allowPositionals: true, options: {
    help: { type: "boolean", short: "h", default: false }, yes: { type: "boolean", short: "y", default: false }, verified: { type: "boolean", default: false },
    site: { type: "string" }, name: { type: "string" }, bio: { type: "string" }, "no-link": { type: "boolean", default: false } } });
  if (!name || name === "help" || values.help) return help();
  if (!Object.hasOwn(COMMANDS, name)) throw new Problem(`There is no command ${clean(name)}.`, "See them all: den-admin help");
  const command = COMMANDS[name]!;
  if (args.length < command.args[0] || args.length > command.args[1]) throw new Problem(`Use it like this: den-admin ${command.usage}`, args.length > command.args[1] ? "Put text with spaces in quotes." : "");
  await command.run(args, values);
}
try { await main(); }
catch (error) {
  if (error instanceof Problem) failed(error.message, error.hint);
  else if (error instanceof TypeError && "code" in error) failed(error.message.split(". ")[0]!, "See the commands: den-admin help");
  else failed(String((error as Error).stack ?? error));
  process.exitCode = 1;
}
