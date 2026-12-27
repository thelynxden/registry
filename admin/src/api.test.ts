import assert from "node:assert/strict";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkSite, forget, load, Problem, save, settingsFile } from "./api.ts";
import { clean } from "./style.ts";

test("the token goes only to a protected address", () => {
  assert.equal(checkSite("den.lynxlang.dev/x"), "https://den.lynxlang.dev");
  assert.equal(checkSite("http://localhost:3000"), "http://localhost:3000");
  for (const bad of ["http://den.lynxlang.dev", "http://localhost.evil.example", "ftp://x", "https://"]) assert.throws(() => checkSite(bad), Problem);
});
test("the sign-in is kept for this user, and forgotten", () => {
  process.env.LYNX_HOME = join(mkdtempSync(join(tmpdir(), "den-admin-")), "new");
  assert.throws(load, Problem);
  save({ site: "https://x.example", token: "t", login: "ada" });
  assert.equal(load().login, "ada");
  if (process.platform !== "win32") assert.equal(statSync(settingsFile()).mode & 0o777, 0o600);
  save({ site: "https://x.example", token: "t2", login: "ada" });
  assert.equal(load().token, "t2");
  forget();
  assert.throws(load, Problem);
});
test("text from other people cannot control the terminal", () => assert.equal(clean("a\x1b[31mb\x1b]0;t\x07\n\u202ec"), "ab  c"));
