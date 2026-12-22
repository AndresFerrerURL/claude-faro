import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { decision, detail, visible } from "../src/requests.js";
import { modelName } from "../src/text.js";
import { ITEMS, PLAN, WRAP, sandbox } from "./helpers.js";

const kinds = c => c.spans.map(s => s[0]);

test("working: shows the step and the percentage", t => {
  const s = sandbox(t);
  s.session({ status: "busy" });
  s.log([s.human("Fix the site"), s.use(PLAN, ITEMS), s.use(PLAN, { advance: true })]);
  const c = s.card();
  assert.deepEqual([c.state, c.now, c.progress, c.asked], ["work", "Two", { step: 2, total: 3, percent: 50 }, "Fix the site"]);
});
test("a new request drops the previous plan; an automatic message does not", t => {
  const s = sandbox(t);
  s.session({ status: "busy" });
  s.log([s.human("A"), s.use(PLAN, ITEMS), { ...s.human("<task-notification>x</task-notification>"), origin: { kind: "task-notification" } }]);
  assert.equal(s.card().asked, "A");
  assert.ok(s.card().progress);
  s.log([s.human("B")], true);
  assert.equal(s.card().progress, null);
});
test("a question needs you until it is answered", t => {
  const s = sandbox(t);
  s.session({ status: "busy" });
  s.log([s.human("A"), s.use("AskUserQuestion", { questions: [{ question: "JSON or SQLite?" }] }, { id: "q" })]);
  const reader = s.reader();
  assert.deepEqual(reader.board({ now: s.now })[0].need, { kind: "question", text: "JSON or SQLite?" });
  s.log([s.result("q")], true);
  assert.equal(reader.board({ now: s.now })[0].state, "work");
});
test("an end-of-turn question can be dismissed, and comes back if there is another", t => {
  const s = sandbox(t), ask = { recap: "Done.", ask: "Shall I publish it?", actions: [{ label: "Publish" }, { label: "x", action: "commit" }] };
  s.session({ status: "idle" });
  s.log([s.human("A"), s.use(WRAP, ask)]);
  const c = s.card(), seen = { [c.id]: c.stamp };
  assert.deepEqual([c.need, c.replies], [{ kind: "followUp", text: "Shall I publish it?" }, ["Publish"]]);
  assert.equal(s.card({ hidden: seen }).state, "idle");
  assert.equal(s.card({ hidden: seen, parked: seen }).state, "parked");
  s.log([s.human("B", -30), s.use(WRAP, ask, { at: -20 })], true);
  assert.equal(s.card({ hidden: seen }).state, "need");
});
test("finished until you look at it", t => {
  const s = sandbox(t);
  s.log([s.human("A"), s.use(WRAP, { recap: "Report ready. It still has to be handed in." })]);
  s.session({ status: "idle", focused: -500 });
  assert.deepEqual([s.card().state, s.card().now], ["done", "Report ready"]);
  s.session({ status: "idle", focused: -10 });
  assert.equal(s.card().state, "idle");
});
test("old sessions do not claim attention", t => {
  const s = sandbox(t);
  s.session({ edge: -10 * 86400, postTurnSummary: { status_category: "blocked", needs_action: "Say yes" } });
  assert.equal(s.card().state, "parked");
});
test("the steps stay in view when it finishes", t => {
  const s = sandbox(t);
  s.session({ status: "idle" });
  s.log([s.human("A"), s.use(PLAN, ITEMS), s.use(WRAP, { recap: "Done" })]);
  assert.equal(s.card().progress, null);
  assert.deepEqual(s.card().steps.map(x => x.status), ["completed", "completed", "completed"]);
});
test("full timeline", t => {
  const s = sandbox(t);
  s.session({ status: "idle" });
  s.log([s.human("A", -900), s.use("Bash", {}, { at: -880 }), s.end(-800), s.human("B", -600), s.use("AskUserQuestion", { questions: [{ question: "Yes?" }] }, { id: "q", at: -500 }),
    s.result("q", -400), s.use(WRAP, { recap: "Done" }, { at: -350 }), s.end(-300)]);
  const c = s.card();
  assert.deepEqual(kinds(c), ["work", "pause", "work", "need", "work", "done"]);
  assert.equal(c.spans[3][2] - c.spans[3][1], 100_000);
  assert.equal(c.spans.at(-1)[2], 0);
});
test("the timeline agrees with the state", t => {
  const s = sandbox(t);
  s.session({ status: "idle", postTurnSummary: { status_category: "blocked", needs_action: "Shall I produce it like this?" } });
  s.log([s.human("A", -900), s.use("Bash", {}, { at: -880 }), s.end(-300)]);
  const c = s.card();
  assert.deepEqual([c.state, kinds(c)], ["need", ["work", "need"]]);
  assert.deepEqual(kinds(s.card({ hidden: { [c.id]: c.stamp } })), ["work", "done"]);
});
test("an interrupted turn is not a request", t => {
  const s = sandbox(t);
  s.session({ status: "idle" });
  s.log([s.human("A", -900), s.use("Bash", {}, { at: -880 }), s.human("[Request interrupted by user]", -800)]);
  assert.deepEqual([s.card().asked, kinds(s.card())], ["A", ["work", "done"]]);
});
test("reads in pieces as it is written, and starts over if the file shrinks", t => {
  const s = sandbox(t), file = `${s.paths.claude}/projects/p/cli.jsonl`, reader = s.reader(), asked = () => reader.board({ now: s.now })[0].asked;
  s.session({ status: "busy" });
  const line = Buffer.from(JSON.stringify(s.human("Add ñandúes 🦤")) + "\n"), cut = line.indexOf("🦤") + 2;
  fs.writeFileSync(file, line.subarray(0, cut));
  assert.equal(asked(), null);
  fs.appendFileSync(file, line.subarray(cut));
  assert.equal(asked(), "Add ñandúes 🦤");
  s.log([s.human("B")]);
  assert.equal(asked(), "B");
});
test("broken or odd lines do not take the reader down", t => {
  const s = sandbox(t), odd = [null, 3, "x", [], {}, { content: 5 }, { content: [null, 4, { type: "tool_use" }, { type: "tool_use", name: 3, input: null }] }];
  s.session({ status: "busy" });
  s.log([...odd.flatMap(message => ["assistant", "user"].map(type => ({ type, message, timestamp: 4, cwd: 7 }))), s.use(PLAN, { items: [null, 3], done: "x", start: "y" }), s.use("AskUserQuestion", { questions: 3 }), s.human("A", -10)]);
  fs.appendFileSync(`${s.paths.claude}/projects/p/cli.jsonl`, '{"type":"user" broken\n');
  assert.equal(s.card().asked, "A");
});

test("a permission shows in its session and leaves when answered", t => {
  const s = sandbox(t), reader = s.reader(), card = () => reader.board({ now: s.now })[0];
  s.session({ status: "busy" });
  s.log([s.human("A")]);
  const id = reader.mailbox.post("cli", "Bash", { command: "rm -rf build", description: "Clean up" }, 1), c = card();
  assert.deepEqual([c.need, c.request.id, c.remote], [{ kind: "permission", text: "Wants to run a command" }, id, "https://claude.ai/code/session_abc"]);
  assert.ok(c.request.detail.startsWith("rm -rf build\n"));
  assert.equal(fs.statSync(s.paths.requests).mode & 0o777, 0o700);
  assert.equal(fs.statSync(`${s.paths.requests}/${id}.json`).mode & 0o777, 0o600);
  reader.mailbox.remove(id);
  assert.equal(card().state, "work");
  assert.deepEqual(fs.readdirSync(s.paths.requests), []);
  reader.mailbox.post("cli", "Bash", { command: "other" }, 1);
  assert.equal(reader.board({ now: s.now, hidden: { [c.id]: c.stamp } })[0].state, "need");
});
test("requests from a dead bridge are withdrawn", t => {
  const s = sandbox(t), box = s.reader().mailbox;
  box.post("cli", "Bash", {}, 99);
  assert.equal(box.pending(pid => pid !== 99).length, 0);
  assert.equal(box.pending(() => true).length, 0);
});
test('only a clear "allow" allows', () => {
  const permission = { tool: "Bash", input: { command: "a" } }, question = { tool: "AskUserQuestion", input: { questions: [{ question: "Colour?", multiSelect: true, options: [{ label: "Red" }, { label: "Blue" }] }], otro: 1 } };
  const result = (r, a) => decision(r, a)?.hookSpecificOutput.decision;
  assert.deepEqual(result(permission, { action: "allow" }), { behavior: "allow" });
  assert.equal(result(permission, { action: "deny" }).behavior, "deny");
  for (const bad of [undefined, null, {}, { action: "ALLOW" }, { action: true }, { action: "reply" }, { action: "reply", answers: { x: ["y"] } }]) assert.equal(decision(permission, bad), null);
  assert.deepEqual(result(question, { action: "reply", answers: { "Colour?": ["Red", "Blue"] } }).updatedInput, { ...question.input, answers: { "Colour?": "Red, Blue" } });
  for (const bad of [{ action: "allow" }, { action: "reply" }, { action: "reply", answers: { "Colour?": [] } }, { action: "reply", answers: { "Colour?": [" "] } }, { action: "reply", answers: { "Colour?": "Red" } }]) assert.equal(decision(question, bad), null);
});
test("the detail shows everything, the invisible too", () => {
  const text = detail({ input: { zeta: { a: 1 }, dangerouslyDisableSandbox: true, command: "ls \u202Efr- mr\r" } });
  assert.ok(text.startsWith("ls ⟨U+202E⟩fr- mr⟨U+D⟩\n\n"));
  assert.ok(text.includes("dangerouslyDisableSandbox: true") && text.includes('"a": 1'));
  assert.equal(visible("a\n\tb 👨‍👩‍👧"), "a\n\tb 👨‍👩‍👧");
});

test("activity log: what it does, what you ask and what it asks you", t => {
  const s = sandbox(t);
  s.session({ status: "busy" });
  s.log([s.human("Fix the site"), s.use(PLAN, ITEMS), s.use("Read", { file_path: "/x/a.js" }), s.use("Read", { file_path: "/x/a.js" }), s.use("Edit", { file_path: "/x/secret/b.js" }),
    s.use("Bash", { command: "rm x", description: "Clean up" }), s.use("ToolSearch", {}), s.use("mcp__a__create_post", {}), s.use("AskUserQuestion", { questions: [{ question: "Shall I go on?" }] })]);
  const c = s.card();
  assert.deepEqual(c.log.map(l => l.slice(1)), [["You ask: Fix the site", "you"], ["Step: One"], ["Reads a.js"], ["Edits b.js"], ["Clean up"], ["Uses create post"], ["Asks you: Shall I go on?", "need"]]);
  assert.deepEqual([c.files.map(f => f[0]), c.edited], [["b.js"], 1]);
});
test("usage counts once per answer and without the cache", t => {
  const s = sandbox(t), usage = { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 5000, output_tokens: 7 };
  const reply = (id, at, more = {}) => ({ ...s.end(at), message: { id, model: "claude-opus-5-6", usage: { ...usage, ...more }, content: [] } });
  s.session({ status: "busy", effort: "high", completedTurns: 4 });
  s.log([s.human("A"), reply("m1", -90), reply("m1", -89), reply("m2", -88, { output_tokens: "x" }), reply("m3", -200_000), { ...s.result("t"), message: { content: [{ type: "tool_result", is_error: true }] } }]);
  const c = s.card();
  assert.equal(c.hours.reduce((n, h) => n + h[1], 0), 117 + 110);
  assert.deepEqual([c.context, c.model, c.effort, c.turns, c.errors], [5110, "Opus 5.6", "high", 4, 1]);
});
test("model names", () => {
  assert.deepEqual(["claude-opus-5-6", "claude-haiku-5", "claude-sonnet-5-20260101", "<synthetic>", null].map(modelName), ["Opus 5.6", "Haiku 5", "Sonnet 5", null, null]);
});
test("subagents: what they do, their result and who launched them", t => {
  const s = sandbox(t), folder = `${s.paths.claude}/projects/p/cli/subagents`, inside = rows => rows.map(r => JSON.stringify({ ...r, isSidechain: true }) + "\n").join("");
  const agent = (path, meta, rows) => {
    fs.mkdirSync(`${folder}/${path}`.replace(/\/[^/]*$/, ""), { recursive: true });
    fs.writeFileSync(`${folder}/${path}.meta.json`, JSON.stringify(meta));
    fs.writeFileSync(`${folder}/${path}.jsonl`, inside(rows));
  };
  s.session({ status: "busy" });
  s.log([s.human("Fix the site"), s.use("Agent", { description: "Review" })]);
  agent("agent-a1", { description: "Review", finished: false }, [s.human("Look at all the code"), s.use("Read", { file_path: "/x/secret/a.js" }, { at: -70 }), s.use("Edit", { file_path: "/x/secret/b.js" }, { at: -10 })]);
  agent("agent-a2", { description: "Try it", parentAgentId: "a1", finished: true }, [s.human("Test it"), { ...s.end(-20), message: { stop_reason: "end_turn", content: [{ type: "text", text: "## Result\n- **Everything** passes. And more" }] } }]);
  agent("workflows/wf_1/agent-a3", { finished: false }, [s.human("Compare the two versions")]);
  const all = Object.fromEntries(s.card({ now: Date.now() }).agents.map(a => [a.id, a])), { a1, a2, a3 } = all;
  assert.deepEqual([a1.name, a1.state, a1.now, a1.asked, a1.acts, a1.parent], ["Review", "running", "Editing b.js", "Look at all the code", 2, null]);
  assert.deepEqual([a1.beats.length, a1.beats.reduce((x, y) => x + y)], [30, 2]);
  assert.deepEqual([a1.log.map(l => l[1]).slice(1), a1.files.map(f => f[0])], [["Reads a.js", "Edits b.js"], ["b.js"]]);
  assert.deepEqual([a2.state, a2.now, a2.parent], ["finished", "Everything passes", "a1"]);
  assert.deepEqual([a3.name, a3.now], ["Compare the two versions", "Thinking"]);
  assert.ok(!JSON.stringify(all).includes("secret"));
});
test("files changed by a command: only those it names and that were saved while it ran", t => {
  const s = sandbox(t), folder = fs.mkdtempSync(new URL("../tmp-", import.meta.url).pathname), stamp = at => new Date(s.now + at * 1000).toISOString();
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  fs.mkdirSync(`${folder}/web`);
  const save = (name, at) => { fs.writeFileSync(`${folder}/${name}`, "x"); fs.utimesSync(`${folder}/${name}`, s.now / 1000 + at, s.now / 1000 + at); };
  save("web/inside.css", -85); save("read.md", -500); save("later.js", -20); save("silent.js", -85); save("outside.txt", -85);
  s.session({ status: "busy" });
  s.log([s.human("A"), { ...s.use("Bash", { command: `sed -i s/a/b/ outside.txt read.md later.js missing.js; cd web && python3 - <<'E'\nopen("inside.css","w")\nE` }), cwd: folder }, { ...s.result("t1"), timestamp: stamp(-80) }]);
  assert.deepEqual(s.card().files.map(f => f[0]).sort(), ["inside.css", "outside.txt"]);
});
test("what it is up to, for the icon", t => {
  const s = sandbox(t), doing = (...rows) => { s.log([s.human("A"), ...rows]); return s.card().doing; };
  s.session({ status: "busy" });
  assert.equal(doing(), "think");
  assert.deepEqual(["Edit", "Read", "Bash", "Agent", "mcp__Claude_Browser__navigate"].map(n => doing(s.use(n, {}))), ["write", "look", "run", "team", "look"]);
  assert.equal(doing(s.use("Bash", {}), s.use(PLAN, ITEMS)), "run");
  assert.equal(doing(s.use("Bash", {}), s.result("t1", -2)), "run");
  assert.equal(doing(s.use("Bash", {}), s.result("t1", -20)), "think");
  s.session({ status: "idle" });
  assert.equal(doing(s.use(WRAP, { recap: "Done" })), null);
});
test("finished and seen, it stays in view for a few hours or until you remove it", t => {
  const s = sandbox(t), look = (edge, options) => { s.log([s.human("A", edge - 50), s.use(WRAP, { recap: "Done" }, { at: edge })]); s.session({ status: "idle", edge, focused: 0 }); const c = s.card(options); return [c.state, c.recent, c.removed]; };
  assert.deepEqual(look(-5 * 3600), ["idle", true, false]);
  const gone = { removed: { local_1: s.card().stamp } };
  assert.deepEqual(look(-5 * 3600, gone), ["idle", false, true]);
  assert.deepEqual(look(-60, gone), ["idle", true, false], "use it again and it comes back");
  assert.deepEqual(look(-7 * 3600), ["idle", false, false]);
});
