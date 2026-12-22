import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { ClaudeSettings } from "../src/claude-settings.js";
import { Config } from "../src/config.js";
import { ProjectBook, projectName } from "../src/projects.js";
import { Autostart } from "../src/system.js";
import { sandbox } from "./helpers.js";

test("the bridge is added only once and leaves no trace when removed", t => {
  const s = sandbox(t), c = new ClaudeSettings(s.paths.claude, "/path with a 'quote/bin/faro.js", "/bin/node");
  const original = JSON.stringify({ zeta: 1, theme: "dark", hooks: { Stop: [{ hooks: [{ type: "command", command: "echo" }] }], PermissionRequest: [{ matcher: "Bash", hooks: [{ type: "command", command: "other" }] }] }, alfa: [null] }, null, 2) + "\n";
  fs.writeFileSync(c.file, original, { mode: 0o640 });
  assert.equal(c.installed, false);
  c.install();
  c.install();
  assert.equal(c.installed, true);
  const now = JSON.parse(fs.readFileSync(c.file, "utf8"));
  assert.equal(now.hooks.PermissionRequest.length, 2);
  assert.equal(now.hooks.PermissionRequest[0].hooks[0].command, "other");
  c.uninstall();
  assert.equal(fs.readFileSync(c.file, "utf8"), original);
  assert.equal(fs.statSync(c.file).mode & 0o777, 0o640);
});
test("with no previous settings", t => {
  const c = new ClaudeSettings(sandbox(t).paths.claude, "/x/faro.js", "/bin/node");
  c.uninstall();
  assert.equal(fs.existsSync(c.file), false);
  c.install();
  assert.equal(fs.readFileSync(c.file, "utf8"), c.preview + "\n");
});
test("settings that cannot be read are left alone", t => {
  const c = new ClaudeSettings(sandbox(t).paths.claude, "/x/faro.js", "/bin/node");
  for (const text of ['{ "a": 1, // note\n}', "[1]", '{"hooks": 3}', '{"hooks": {"PermissionRequest": "x"}}']) {
    fs.writeFileSync(c.file, text);
    assert.throws(() => c.install(), /left it alone/);
    assert.equal(fs.readFileSync(c.file, "utf8"), text);
  }
});
test("if it is a link, the real file is written", t => {
  const s = sandbox(t), c = new ClaudeSettings(s.paths.claude, "/x/faro.js", "/bin/node");
  fs.writeFileSync(`${s.root}/real.json`, "{}");
  fs.symlinkSync(`${s.root}/real.json`, c.file);
  c.install();
  assert.ok(fs.lstatSync(c.file).isSymbolicLink());
  assert.ok(fs.readFileSync(`${s.root}/real.json`, "utf8").includes("bridge"));
});
test("settings are kept only for you and with long keys", t => {
  const s = sandbox(t), a = new Config(s.paths.config), b = new Config(s.paths.config);
  assert.equal(a.data.key, b.data.key);
  assert.equal(a.data.key.length, 32);
  assert.notEqual(a.data.key, a.data.mobile.key);
  assert.equal(fs.statSync(s.paths.config).mode & 0o777, 0o600);
  fs.writeFileSync(s.paths.config, "broken");
  assert.throws(() => new Config(s.paths.config), /could not be read/);
  assert.equal(fs.readFileSync(s.paths.config, "utf8"), "broken");
});
test("start at login writes and deletes its file", { skip: process.platform !== "darwin" }, t => {
  const s = sandbox(t), a = new Autostart("/a & b/faro.js", `${s.root}/agents`);
  a.set(true);
  assert.ok(a.on && fs.readFileSync(a.file, "utf8").includes("/a &amp; b/faro.js"));
  a.set(false);
  assert.equal(a.on, false);
});
test("the project comes from the folder", () => {
  const name = p => projectName(p, "/Users/x");
  assert.deepEqual(["/Users/x/Documents/School/Networks", "/Users/x/StudioProjects/shop", "/Users/x/Documents", "/Users/x", "/Users/xy/a", "/private/tmp/a", "/Users/x/.config/a", null].map(name), ["School", "Shop", null, null, null, null, null, null]);
});
test("projects keep their place and their names", () => {
  const b = new ProjectBook(), card = (id, place, created = 0) => ({ id, place, created });
  b.place([card("1", "Faro"), card("2", null), card("3", "School")]);
  b.place([card("1", "Other")]);
  assert.equal(b.project("1"), "Faro");
  b.move("2", "School");
  b.rename("School", "University");
  b.place([card("4", "School"), card("5", "constructor")]);
  assert.deepEqual(["2", "3", "4", "5"].map(id => b.project(id)), ["University", "University", "University", "constructor"]);
  assert.deepEqual(b.columns([card("1", 0, 1), card("3", 0, 9), card("2", 0, 2), card("9")]).map(c => [c.name, c.cards.map(x => x.id)]), [["Faro", ["1"]], ["University", ["2", "3"]], ["General", ["9"]]]);
  assert.deepEqual({ ...new ProjectBook(JSON.parse(JSON.stringify(b))) }, { ...b });
});
