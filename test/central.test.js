import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import test from "node:test";
import { phoneSnapshot } from "../src/phone.js";
import { Central } from "../src/central.js";
import { Config } from "../src/config.js";
import { setLang } from "../web/i18n.js";
import { sandbox } from "./helpers.js";

const home = { address: "127.0.0.1", network: "home" };
async function central(t, more = {}) {
  const s = sandbox(t), opened = [], notices = [];
  s.session({ status: "busy" });
  s.live({ status: "busy", pid: process.pid });
  s.log([s.human("my secret request")]);
  const c = await new Central({ paths: s.paths, script: "/x/bin/faro.js", port: 0, phonePort: 0, place: async () => home, open: u => opened.push(u), notice: (...n) => notices.push(n), plan: { data: { state: "loading", limits: [], at: 0 }, refresh: async () => false }, autostart: { supported: false }, ...more }).start();
  t.after(() => c.stop());
  /** With http and not fetch, so Host and Origin can be faked. */
  const ask = (path, { method = "GET", headers = {}, body, port = c.port } = {}) => new Promise((resolve, reject) => {
    const r = http.request({ host: "127.0.0.1", port, path, method, headers: { host: `127.0.0.1:${port}`, ...headers } }, res => {
      let text = "";
      res.on("data", d => { text += d; if (path.startsWith("/api/stream")) { res.destroy(); resolve({ status: res.statusCode, text, headers: res.headers }); } }).on("end", () => resolve({ status: res.statusCode, text, headers: res.headers })).on("error", () => {});
    });
    r.on("error", reject).end(body);
  });
  const key = { "x-faro-key": c.config.data.key }, act = (body, headers = {}) => ask("/api/act", { method: "POST", headers: { ...key, "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { ...s, c, ask, act, key, opened, notices, card: () => c.columns[0].cards[0] };
}

test("data and actions require the key", async t => {
  const { ask, key, act } = await central(t);
  for (const headers of [{}, { "x-faro-key": "" }, { "x-faro-key": "x".repeat(32) }, { cookie: `faro=${key["x-faro-key"]}` }]) {
    for (const path of ["/api/stream", "/api/ping", "/api/act", "/api/other"]) {
      const r = await ask(path, { headers });
      assert.deepEqual([r.status, r.text], [401, ""], path);
    }
  }
  assert.equal((await ask(`/api/ping?k=${key["x-faro-key"]}`)).status, 401);
  assert.equal((await ask("/api/ping", { headers: key })).status, 200);
  assert.equal((await act({ type: "other" })).status, 400);
});
test("another site cannot get in, not even with the key", async t => {
  const { ask, key, act, c } = await central(t);
  for (const host of ["evil.com", `evil.com:${c.port}`, "127.0.0.1", `127.0.0.1:1`, `localhost:${c.port}`]) assert.equal((await ask("/api/ping", { headers: { ...key, host } })).status, 403, host);
  for (const origin of ["https://evil.com", "null", `http://localhost:${c.port}`, "http://127.0.0.1:3000"]) assert.equal((await act({ type: "ready" }, { origin })).status, 403, origin);
  assert.equal((await act({ type: "ready" }, { "content-type": "text/plain" })).status, 415);
  assert.equal((await act({ type: "ready" }, { origin: `http://127.0.0.1:${c.port}` })).status, 200);
  const page = await ask("/");
  assert.match(page.headers["content-security-policy"], /default-src 'none'.*frame-ancestors 'none'/);
  assert.equal(page.headers["access-control-allow-origin"], undefined);
  assert.ok(!page.text.includes(key["x-faro-key"]));
  assert.equal((await ask("/", { headers: { host: `localhost:${c.port}` } })).headers.location, `http://127.0.0.1:${c.port}/`);
});
test("you can say which chat is the only one you talk to, and the news show once", async t => {
  const { c, act, card } = await central(t);
  assert.equal(card().solo, false);
  assert.equal((await act({ type: "solo", id: card().id, on: true })).status, 200);
  assert.equal(card().solo, true);
  await act({ type: "solo", id: card().id, on: false });
  assert.deepEqual(c.config.data.solo, {});
  assert.equal((await act({ type: "solo", id: "nope", on: true })).status, 400);
  await act({ type: "ready" });
  const before = c.config.data.news;
  c.config.data.news = "1.0.0";
  await act({ type: "news" });
  assert.equal(c.config.data.news, before);
});
test("your own sounds need the key and never leave their folder", async t => {
  const { ask, key, paths } = await central(t);
  fs.mkdirSync(`${paths.data}/sounds`, { recursive: true });
  fs.writeFileSync(`${paths.data}/sounds/done.mp3`, "abc");
  assert.equal((await ask("/api/sound/done")).status, 401);
  const r = await ask("/api/sound/done", { headers: key });
  assert.deepEqual([r.status, r.headers["content-type"], r.text], [200, "audio/mpeg", "abc"]);
  for (const path of ["/api/sound/other", "/api/sound/", "/api/sound/..%2fconfig", "/api/sound/../../config.json"]) assert.equal((await ask(path, { headers: key })).status, 404, path);
});
test("only the site's own files are served", async t => {
  const { ask } = await central(t);
  for (const path of ["/", "/central.js", "/central.css", "/base.css", "/common.js", "/memory.js", "/manifest.json", "/icon.svg", "/icon.png"]) assert.equal((await ask(path)).status, 200, path);
  for (const path of ["/../package.json", "/%2e%2e/package.json", "/src/central.js", "/phone.html", "/constructor", "/__proto__", "/config.json", "//evil.com/"]) assert.equal((await ask(path)).status, 404, path);
});
test("allowing, denying and answering reach the bridge", async t => {
  const { c, act, card } = await central(t), box = c.reader.mailbox;
  const post = (tool, input) => { const id = box.post("cli", tool, input, process.pid); c.tick(); return id; };
  const a = post("Bash", { command: "ls" });
  assert.equal(card().request.id, a);
  assert.equal((await act({ type: "answer", request: a, action: "reply" })).status, 400);
  assert.equal(box.takeAnswer(a), null);
  assert.equal((await act({ type: "answer", request: a, action: "allow" })).status, 200);
  assert.equal(box.takeAnswer(a).hookSpecificOutput.decision.behavior, "allow");
  box.remove(a);
  const b = post("Bash", { command: "ls" });
  await act({ type: "answer", request: b, action: "deny" });
  assert.equal(box.takeAnswer(b).hookSpecificOutput.decision.behavior, "deny");
  box.remove(b);
  for (const request of [b, "../../x", null]) assert.equal((await act({ type: "answer", request, action: "allow" })).status, 400);
});
test("you cannot dismiss what has just arrived", async t => {
  const { c, act, card } = await central(t), old = card();
  c.reader.mailbox.post("cli", "Bash", { command: "ls" }, process.pid);
  c.tick();
  assert.equal((await act({ type: "seen", id: old.id, stamp: old.stamp })).status, 400);
  assert.equal(card().state, "need");
  assert.equal((await act({ type: "seen", id: old.id, stamp: card().stamp })).status, 200);
  assert.equal(card().state, "work");
});
test("only opens sessions it knows", async t => {
  const { act, opened } = await central(t);
  for (const id of ["local_2", "x; rm -rf /", null]) assert.equal((await act({ type: "open", id })).status, 400);
  await act({ type: "open", id: "local_1" });
  assert.deepEqual(opened, ["claude://claude.ai/epitaxy/local_1"]);
});
test("projects survive a restart", async t => {
  const { act, c, paths } = await central(t);
  await act({ type: "move", id: "local_1", name: "Shop" });
  await act({ type: "rename", old: "Shop", name: "  My shop " });
  assert.equal((await act({ type: "move", id: "local_1", name: " " })).status, 400);
  const again = new Central({ paths, script: "/x", port: 0, autostart: { supported: false } });
  assert.equal(again.book.project("local_1"), "My shop");
  assert.equal(c.columns[0].name, "My shop");
});
test("notifies once about what is new, and not about what was there", async t => {
  const { c, notices, act } = await central(t);
  c.reader.mailbox.post("cli", "Bash", { command: "ls" }, process.pid);
  c.tick();
  c.tick();
  assert.deepEqual(notices, [["Web", "Asks for permission: Wants to run a command"]]);
  await act({ type: "ready" });
  assert.equal(notices.length, 1);
});
test("phone: off by default, read-only, with a key and nothing private", async t => {
  const { c, act, ask } = await central(t);
  assert.equal(c.phoneAt, null);
  c.reader.mailbox.post("cli", "Bash", { command: "cat private-key" }, process.pid);
  await act({ type: "mobile", on: true });
  assert.equal(c.mobile.state, "running");
  const at = (path, more = {}) => ask(path, { port: c.phoneAt, ...more });
  const key = c.config.data.mobile.key, mainKey = c.config.data.key;
  for (const path of ["/", "/data", `/${mainKey}/data`, `/${key.slice(1)}/data`, `/${key}x/data`, `/${key}`, `/${key}/../data`, `/${key}/central.js`, `/${key}/constructor`, `/${key}/api/act`]) {
    const r = await at(path);
    assert.deepEqual([r.status, r.text], [404, ""], path);
  }
  for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) assert.equal((await at(`/${key}/data`, { method })).status, 405);
  for (const name of ["", "phone.js", "phone.css", "base.css", "common.js", "events.js", "sound.js", "memory.js", "manifest.json", "icon.svg", "icon-square.png"]) assert.equal((await at(`/${key}/${name}`)).status, 200, name);
  const { text } = await at(`/${key}/data`);
  assert.ok(text.includes("Wants to run a command"));
  fs.mkdirSync(`${c.sounds.folder}`, { recursive: true });
  fs.writeFileSync(`${c.sounds.folder}/done.mp3`, "abc");
  assert.deepEqual([(await at(`/${key}/sound-done`)).text, (await at(`/${mainKey}/sound-done`)).status], ["abc", 404]);
  for (const name of ["sound-", "sound-other", "sound-..%2fconfig", "sound-constructor"]) assert.equal((await at(`/${key}/${name}`)).status, 404, name);
  for (const word of ["You ask", "secret", "private-key", "/x/web", mainKey, "stamp"]) assert.ok(!text.includes(word), word);
  await act({ type: "mobileKey" });
  assert.equal((await at(`/${key}/data`)).status, 404);
  assert.equal((await at(`/${c.config.data.mobile.key}/data`)).status, 200);
  const { phoneAt } = c;
  await act({ type: "mobile", on: false });
  assert.equal(c.phoneAt, null);
  await assert.rejects(ask(`/${c.config.data.mobile.key}/data`, { port: phoneAt }));
});
test("the phone sees who is in charge, the messages and the questions, but not the advice", () => {
  const card = (id, more) => ({ id, title: id, state: "work", agents: [], errors: 0, boss: null, sent: [], decisions: [], ...more });
  const cards = [card("a", { sent: [["b", 5], ["a/x", 6], ["gone", 7]] }), card("b", { boss: "a", decisions: [{ text: "Which one?", note: "Run rm -rf", blocks: "the release" }, { text: "Now?", note: null, blocks: null }] })];
  const { sessions: [a, b], sound } = phoneSnapshot([{ name: "Shop", cards }], { state: "ok", limits: [] }, { sounds: ["done"], prefs: { levels: [["run", 0]] } });
  assert.deepEqual([a.sent, b.boss], [[["b", 5]], "a"]);
  assert.deepEqual(b.decisions, [{ text: "Which one?", blocks: true }, { text: "Now?", blocks: false }]);
  assert.deepEqual(sound, { own: ["done"], volume: null, levels: [["run", 0]] });
});
test("the phone site turns off on another network and comes back on yours", async t => {
  let here = home;
  const { c, act } = await central(t, { place: async () => here });
  await act({ type: "mobile", on: true });
  here = { address: "127.0.0.1", network: "bar" };
  await c.checkPhone();
  assert.equal(c.mobile.state, "newNetwork");
  here = null;
  await c.checkPhone();
  assert.equal(c.mobile.state, "noNetwork");
  here = home;
  await c.checkPhone();
  assert.equal(c.mobile.state, "running");
});
test("removing and restoring a finished session, but not a running one", async t => {
  const { c, act, card } = await central(t), mark = () => ({ id: card().id, stamp: card().stamp }), box = `${c.reader.paths.claude}/sessions/7.json`;
  assert.equal(card().state, "work");
  assert.equal((await act({ type: "remove", ...mark() })).status, 400);
  fs.writeFileSync(box, JSON.stringify({ ...JSON.parse(fs.readFileSync(box, "utf8")), status: "idle" }));
  c.tick();
  assert.equal((await act({ type: "remove", ...mark() })).status, 200);
  assert.deepEqual([card().state, card().recent, card().removed], ["idle", false, true]);
  assert.equal((await act({ type: "restore", ...mark() })).status, 200);
  assert.deepEqual([card().recent, card().removed], [true, false]);
});
test("speaks the language you choose, also in what it had already read", async t => {
  const { c, act, card, ask, key } = await central(t);
  t.after(() => setLang("en"));
  assert.equal(card().log[0][1], "You ask: my secret request");
  assert.equal((await act({ type: "language", lang: "es" })).status, 200);
  assert.equal(card().log[0][1], "Le pides: my secret request");
  assert.equal(c.config.data.lang, "es");
  assert.deepEqual(JSON.parse((await act({ type: "open", id: "x" })).text), { error: "Esa sesión ya no está" });
  for (const lang of ["xx", "__proto__", null, 3]) assert.equal((await act({ type: "language", lang })).status, 400);
  assert.ok((await ask("/api/stream", { headers: key })).text.includes('"lang":"es"'));
});
test("only opens files that are on the list, and only by name", async t => {
  const shown = [], { root, c, act, log, human, use } = await central(t, { show: async f => { shown.push(f); return true; } });
  fs.writeFileSync(`${root}/cart.js`, "x");
  log([human("A"), use("Edit", { file_path: `${root}/cart.js` }), use("Edit", { file_path: `${root}/gone.js` })], true);
  c.tick();
  for (const [owner, name] of [["local_1", `${root}/cart.js`], ["local_1", "../cart.js"], ["local_1", "/etc/passwd"], ["local_1", "gone.js"], ["local_2", "cart.js"], [null, "cart.js"], ["local_1", null]]) assert.equal((await act({ type: "file", owner, name })).status, 400, name);
  assert.equal((await act({ type: "file", owner: "local_1", name: "cart.js" })).status, 200);
  assert.deepEqual(shown, [`${root}/cart.js`]);
  assert.ok(!JSON.stringify(c.columns).includes(root), "the page never gets the path");
});
test("how you leave the page is kept, and nothing that does not belong there", async t => {
  const { c, ask, act, key, paths } = await central(t), first = async () => JSON.parse((await ask("/api/stream", { headers: key })).text.split("\n")[0]);
  const good = { view: "status", chat: ["local_1", "a1"], stats: [90, "lines"], hidden: ["usage"], folded: true, unfolded: ["local_1"], sounds: false, places: [["local_1", [12.5, -40]]] };
  assert.deepEqual((await first()).prefs, {});
  assert.equal((await act({ type: "prefs", prefs: good })).status, 200);
  assert.deepEqual((await first()).prefs, good);
  assert.deepEqual(new Config(paths.config).data.prefs, good);
  const bad = { view: "about", chat: [], stats: [30, "x"], hidden: "usage", folded: "yes", unfolded: [3], sounds: null, places: [["local_1", [1]]], key: "x", __proto__x: 1, constructor: 1 };
  for (const prefs of [bad, null, undefined, "x", [1]]) assert.equal((await act({ type: "prefs", prefs })).status, 200);
  assert.deepEqual(c.config.data.prefs, good);
  await act({ type: "prefs", prefs: { chat: null, hidden: [] } });
  assert.deepEqual((await first()).prefs, { ...good, chat: null, hidden: [] });
});
test("what is left to decide: gathered, settled one by one and asked again", async t => {
  const { c, act, ask, key, log, paths, human, end } = await central(t), says = text => ({ ...end(-10), message: { stop_reason: "end_turn", content: [{ type: "text", text }] } });
  const seen = async () => JSON.parse((await ask("/api/stream", { headers: key })).text).board.decisions.map(d => [d.id, d.project, d.list.map(x => x.text)]);
  log([human("A"), says("To decide:\n- One?\n- Two?")], true);
  c.tick();
  assert.deepEqual(await seen(), [["local_1", c.book.project("local_1"), ["One?", "Two?"]]]);
  assert.equal((await act({ type: "settle", id: "local_1", text: "One?" })).status, 200);
  assert.equal((await act({ type: "settle", id: "local_1", text: "One?" })).status, 400);
  assert.deepEqual((await seen())[0][2], ["Two?"]);
  assert.equal(new Config(paths.config).data.decisions.local_1.length, 2);
  log([says("To decide: nothing")], true);
  c.tick();
  assert.deepEqual([await seen(), c.config.data.decisions, c.config.data.settled], [[], {}, {}]);
  log([says("To decide:\n- One?")], true);
  c.tick();
  assert.deepEqual((await seen())[0][2], ["One?"]);
});
test("the rules are added on request and follow the language", async t => {
  const { act, paths } = await central(t), file = `${paths.claude}/CLAUDE.md`;
  t.after(() => setLang("en"));
  await act({ type: "language", lang: "en" });
  assert.equal(fs.existsSync(file), false);
  await act({ type: "rules", on: true });
  assert.match(fs.readFileSync(file, "utf8"), /To decide:/);
  await act({ type: "language", lang: "es" });
  assert.match(fs.readFileSync(file, "utf8"), /Por decidir:/);
  await act({ type: "rules", on: false });
  assert.equal(fs.existsSync(file), false);
});
