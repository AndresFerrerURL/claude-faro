import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { Stats, brief, changed, dayOf, purpose } from "../src/stats.js";
import { sandbox } from "./helpers.js";

/** Noon, so that nothing changes day halfway through. */
const NOON = new Date(2026, 4, 12, 12).getTime(), DAY = "2026-05-12";
let n = 0;
const row = (type, at, message, more = {}) => ({ type, uuid: `u${++n}`, timestamp: new Date(NOON + at * 60_000).toISOString(), message, ...more });
const human = (text, at, more) => row("user", at, { content: text }, { origin: { kind: "human" }, ...more });
const says = (at, name, input = {}, id = `m${++n}`) => row("assistant", at, { id, model: "claude-opus-5-6", usage: { input_tokens: 100, cache_read_input_tokens: 9000, output_tokens: 50 }, content: [{ type: "tool_use", name, id: `t${n}`, input }] });
const result = (at, toolUseResult, error = false) => row("user", at, { content: [{ type: "tool_result", tool_use_id: "x", is_error: error }] }, { toolUseResult });
const lines = rows => rows.map(r => JSON.stringify(r) + "\n").join("");
const who = (id, place) => ({ project: place ?? "General", title: id });
function box(t) {
  const s = sandbox(t), folder = `${s.root}/claude/projects/p`;
  return { ...s, folder, write: (name, rows, append) => fs.writeFileSync(`${folder}/${name}.jsonl`, lines(rows), { flag: append ? "a" : "w" }), stats: () => new Stats(s.paths) };
}
const only = stats => { const { rows } = stats.view(who); assert.equal(rows.length, 1); return rows[0]; };

test("counts what you asked, what it did and the time it took", async t => {
  const b = box(t), s = b.stats();
  b.write("one", [human("Make it blue, please", 0), says(1, "Edit"), result(2, { filePath: "/x/web/a.css", structuredPatch: [{ lines: ["+a", "+b", "-c", " d"] }] }), says(3, "Bash", { command: "cd /x && grep -r blue ." }), result(4, {}, true),
    // Half an hour with nothing: it was waiting for you.
    human("Now green <pasted_content id=\"1\">a very long thing</pasted_content>", 34), says(36, "ToolSearch"), says(39, "WebSearch")]);
  await s.refresh();
  const r = only(s);
  assert.equal(r.day, DAY);
  assert.deepEqual([r.asks, r.words, r.errors, r.minutes], [2, 6, 1, 5 + 6]);
  assert.deepEqual(r.acts, { write: 1, look: 1, web: 1 });
  assert.deepEqual([r.langs, r.files], [{ CSS: [2, 1] }, { "a.css": 1 }]);
  assert.deepEqual(r.tokens, { "Opus 5.6": 600 });
  assert.equal(r.run, 5 * 60_000);
  assert.equal(r.hours[12], 11);
});
test("only reads what is new, and keeps it when Claude deletes the transcript", async t => {
  const b = box(t), first = b.stats();
  b.write("one", [human("Hello", 0), says(1, "Read")]);
  await first.refresh();
  const again = b.stats();
  // The last line is still being written.
  fs.appendFileSync(`${b.folder}/one.jsonl`, lines([says(2, "Read")]) + JSON.stringify(says(3, "Read")).slice(0, 40));
  await again.refresh();
  assert.deepEqual(only(again).acts, { look: 2 });
  fs.rmSync(`${b.folder}/one.jsonl`);
  const later = b.stats();
  await later.refresh();
  assert.deepEqual(only(later).acts, { look: 2 });
  assert.equal(only(later).asks, 1);
});
test("a copy of a chat does not count its past twice, and neither does a summary", async t => {
  const b = box(t), s = b.stats(), past = [human("Hello", 0), says(1, "Read", {}, "same"), { ...says(1, "Read", {}, "same") }];
  b.write("one", past);
  await s.refresh();
  b.write("two", [...past, human("Something else", 5)]);
  b.write("one", [row("user", -300, { content: "This is a long summary of it all" }, { turnOrigin: "human" }), says(6, "Read")], true);
  await s.refresh();
  const { rows } = s.view(() => ({ project: "Web", title: "x" }));
  assert.deepEqual([rows[0].asks, rows[0].acts, rows[0].tokens, rows[0].chats.length], [2, { look: 3 }, { "Opus 5.6": 300 }, 2]);
  assert.equal(rows[0].run, 6 * 60_000);
});
test("subagents add up in their chat, and chats at the same time are seen", async t => {
  const b = box(t), s = b.stats();
  fs.mkdirSync(`${b.folder}/one/subagents`, { recursive: true });
  b.write("one", [human("Go", 0), says(1, "Agent")]);
  b.write("one/subagents/agent-a", [row("user", 1, { content: "Look at this" }), says(4, "Read")]);
  b.write("two", [human("Go", 0), says(2, "Read")]);
  await s.refresh();
  const { rows, peaks } = s.view(id => ({ project: id, title: id })), one = rows.find(r => r.project === "one");
  assert.deepEqual([one.asks, one.acts, one.minutes], [1, { team: 1, look: 1 }, 5]);
  assert.equal(peaks[DAY], 2);
});
test("what each thing is for", () => {
  assert.equal(purpose("Bash", { command: "cd /x/y && cat a.js | head" }), "look");
  assert.equal(purpose("Bash", { command: "cat > a.js <<'EOF'\nx\nEOF" }), "write");
  assert.equal(purpose("Bash", { command: "sed -i '' s/a/b/ x" }), "write");
  assert.equal(purpose("Bash", { command: "npm test" }), "run");
  assert.equal(purpose("mcp__Claude_Browser__computer"), "web");
  assert.equal(purpose("mcp__abc__read"), "apps");
  assert.equal(purpose("mcp__ccd_turn__wrap_up"), null);
  assert.deepEqual(changed({ type: "create", filePath: "/x/a.md", content: "a\nb\n", structuredPatch: [] }), [["/x/a.md", 2, 0]]);
  assert.deepEqual(changed({ bashEditDiff: { files: [{ filePath: "/x/b.py", hunks: [{ lines: ["+a"] }, { lines: ["-b"] }] }, { filePath: "/private/tmp/z.py", hunks: [{ lines: ["+a"] }] }] } }), [["/x/b.py", 1, 1]]);
  assert.deepEqual(changed({ filePath: "/x/big.json", structuredPatch: [{ lines: Array(6000).fill("+x") }] }), []);
  for (const odd of [null, "x", {}, { filePath: 3, structuredPatch: [] }, { bashEditDiff: { files: "x" } }]) assert.deepEqual(changed(odd), []);
});
test("a damaged history starts over, and the phone only gets numbers and project names", async t => {
  const b = box(t);
  fs.mkdirSync(b.paths.data, { recursive: true });
  fs.writeFileSync(`${b.paths.data}/stats.json`, "{ broken");
  b.write("one", [human("My secret idea", 0), says(1, "Edit"), result(2, { filePath: "/x/secret.css", structuredPatch: [{ lines: ["+a"] }] })]);
  const s = b.stats();
  await s.refresh();
  const small = brief({ ...s.view(() => ({ project: "Web", title: "Secret title" })), today: DAY }, NOON);
  assert.deepEqual([small.minutes, small.asks, small.lines, small.projects, small.days.at(-1), small.days.length], [3, 1, 1, [["Web", 3]], 3, 140]);
  assert.ok(!/secret/i.test(JSON.stringify(small)));
  assert.equal(dayOf(NOON), DAY);
});
