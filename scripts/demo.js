// A made-up Claude, to try Faro without having any session of your own: `npm run demo`.
// Nothing here touches your real sessions or settings; everything lives in a temporary folder.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Central } from "../src/central.js";
import { openURL } from "../src/system.js";

const flag = name => process.argv.includes(`--${name}`), value = (name, other) => process.argv.find(a => a.startsWith(`--${name}=`))?.split("=")[1] ?? other;
const root = fs.mkdtempSync(path.join(os.tmpdir(), "faro-demo-")), start = Date.now(), MINUTE = 60_000;
const paths = { claude: `${root}/claude`, desktop: `${root}/desktop`, data: `${root}/data`, config: `${root}/data/config.json`, requests: `${root}/data/requests` };

const files = path.join(root, "files");
fs.mkdirSync(files);
const DOING = [
  ["Read", { file_path: "cart.ts" }], ["Bash", { description: "Run the cart tests" }], ["Edit", { file_path: "payment.ts" }], ["WebSearch", { query: "payment API limits" }],
  ["Edit", { file_path: "prices.ts" }], ["Bash", { description: "Find where tax is calculated" }], ["Write", { file_path: "summary.md" }], ["Edit", { file_path: "cart.test.ts" }]
].map(([tool, input]) => {
  if (!input.file_path) return [tool, input];
  const file = path.join(files, input.file_path);
  fs.writeFileSync(file, "// Part of the Faro demo\n");
  return [tool, { file_path: file }];
});
const SESSIONS = [
  { title: "Rebuild the shop cart", folder: "shop", status: "busy", model: "claude-opus-5-6", steps: 2, agents: [
    { name: "Review the price maths" }, { name: "Try paying by card", agents: [{ name: "Set up the test card" }] }, { name: "Look for untranslated texts", done: "Three texts are missing in the checkout" }] },
  { title: "Write the physics report", folder: "school", status: "idle", model: "claude-sonnet-5-6", ask: "Shall I use the notation from class or the one in the book?" },
  { title: "Move the database", folder: "shop", status: "busy", model: "claude-opus-5-6", steps: 1, agents: [
    { name: "Compare both schemas" }, { name: "Back everything up", done: "Backup checked: 14 tables" }, { name: "Count rows per table", done: "Both sides match" }] },
  { title: "Trailer for the new album", folder: "videos", status: "idle", model: "claude-fable-5-2", end: "The trailer is ready, in vertical and widescreen" },
  { title: "Fix the sign-in screen", folder: "app", status: "waiting", model: "claude-opus-5-6", agents: [{ name: "Reproduce it on a phone" }] }
];

let id = 0;
const append = (file, ...rows) => fs.appendFileSync(file, rows.map(r => JSON.stringify(r) + "\n").join(""));
const at = ms => new Date(ms).toISOString();
const asks = (text, ms, more) => ({ type: "user", timestamp: at(ms), origin: { kind: "human" }, message: { content: text }, ...more });
const uses = (name, input, ms, { model, ...more }) => ({ type: "assistant", timestamp: at(ms), ...more, message: { id: `m${++id}`, model, usage: { input_tokens: 1500 + (id * 7919) % 9000, cache_read_input_tokens: 60_000 + id * 40, output_tokens: 700 }, content: [{ type: "tool_use", name, id: `t${id}`, input }] } });
const ends = (text, ms, { model, ...more }) => ({ type: "assistant", timestamp: at(ms), ...more, message: { id: `m${++id}`, model, stop_reason: "end_turn", content: [{ type: "text", text }] } });
const PLAN = "mcp__ccd_turn__update_plan", WRAP = "mcp__ccd_turn__wrap_up", STEPS = ["Look at how it works now", "Change the calculations", "Try it with real orders", "Publish it"];

const busy = [];
SESSIONS.forEach((s, i) => {
  const cli = `demo${i}`, folder = `${paths.claude}/projects/demo`, file = `${folder}/${cli}.jsonl`, born = start - (34 - i * 5) * MINUTE, more = { model: s.model };
  fs.mkdirSync(`${folder}/${cli}/subagents`, { recursive: true });
  fs.mkdirSync(`${paths.claude}/sessions`, { recursive: true });
  // Yesterday's work, so the usage chart has something to tell.
  for (let k = 0; k < 70; k++) if (Math.sin(k / 5 + i) > -0.2) append(file, uses("TodoWrite", { todos: [] }, start - (23.5 - k / 3.4) * 60 * MINUTE, more));
  append(file, asks(`I want to ${s.title.toLowerCase()}`, born));
  if (s.steps) append(file, uses(PLAN, { items: STEPS.map((content, k) => ({ content, status: k < s.steps ? "completed" : k === s.steps ? "in_progress" : "pending" })) }, born + 1000, more));
  for (let k = 0; born + k * 40_000 < start - (s.status === "busy" ? 0 : 5 * MINUTE); k++) if (Math.sin(k * 2.7 + i) > -0.35) append(file, uses(...DOING[(k * 3 + i) % DOING.length], born + 2000 + k * 40_000, more));
  if (s.ask) append(file, uses(WRAP, { recap: "The exercises are solved", ask: s.ask }, start - 6 * MINUTE, more), ends("Done", start - 6 * MINUTE, more));
  if (s.end) append(file, uses(WRAP, { recap: s.end }, start - 4 * MINUTE, more), ends("Done", start - 4 * MINUTE, more));
  fs.writeFileSync(`${paths.claude}/sessions/${i}.json`, JSON.stringify({ pid: process.pid, sessionId: cli, hostSessionId: `local_demo${i}`, bridgeSessionId: `session_demo${i}`, name: s.title, cwd: path.join(os.homedir(), "Documents", s.folder), status: s.status, startedAt: born - 60 * MINUTE, statusUpdatedAt: s.status === "idle" ? start - 5 * MINUTE : born }));
  if (s.status === "busy") busy.push([file, more]);
  const launch = (agent, parent, n) => {
    const me = `${i}${n}${parent ?? ""}`, base = `${folder}/${cli}/subagents/agent-${me}`, own = { isSidechain: true, model: n % 2 ? "claude-haiku-5-5" : s.model };
    append(`${base}.jsonl`, asks(`${agent.name}. Come back with a short list of what you find.`, born + 3 * MINUTE + n * 50_000, { isSidechain: true }));
    for (let k = 0; born + 4 * MINUTE + k * 45_000 < start - (agent.done ? 3 : 0.3) * MINUTE; k++) append(`${base}.jsonl`, uses(...DOING[(k * 5 + n) % DOING.length], born + 4 * MINUTE + k * 45_000, own));
    if (agent.done) append(`${base}.jsonl`, ends(agent.done, start - (n + 2) * MINUTE, own)); else if (s.status === "busy") busy.push([`${base}.jsonl`, own]);
    fs.writeFileSync(`${base}.meta.json`, JSON.stringify({ description: agent.name, finished: !!agent.done, ...(parent && { parentAgentId: parent }) }));
    agent.agents?.forEach((a, k) => launch(a, me, k + 5));
  };
  s.agents?.forEach((a, n) => launch(a, null, n));
});
fs.mkdirSync(paths.desktop, { recursive: true });

const plan = { data: { state: "ok", at: start, limits: [
  { kind: "session", only: null, used: 34, resets: start + 131 * MINUTE, low: false }, { kind: "weekly_all", only: null, used: 58, resets: start + 3.2 * 1440 * MINUTE, low: false }] }, refresh: async () => false };
const central = await new Central({ paths, script: "demo", port: Number(value("port", 47700)), plan, open: () => {}, show: async () => true, notice: () => {}, place: async () => flag("phone") ? { address: "127.0.0.1", network: "demo" } : null, autostart: { supported: false } }).start();
if (!flag("setup")) central.config.data.ready = true;
if (value("lang")) await central.act({ type: "language", lang: value("lang") });
if (flag("phone")) { central.config.data.mobile.ip = true; await central.act({ type: "mobile", on: true }); }
let turn = 0;
const timer = setInterval(() => { const [file, more] = busy[(turn * 5 + 2) % busy.length]; append(file, uses(...DOING[turn++ % DOING.length], Date.now(), more)); }, 900);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { clearInterval(timer); central.stop(); fs.rmSync(root, { recursive: true, force: true }); process.exit(0); });
if (flag("phone")) console.log(`Phone page at http://127.0.0.1:${central.phoneAt}/${central.config.data.mobile.key}/`);
console.log(`Demo running at ${central.url}\nPress Ctrl+C to stop it.`);
if (!flag("no-open")) openURL(central.url);
