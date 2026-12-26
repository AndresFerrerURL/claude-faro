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
/** One chat that starts others and waits for them, with `--crew`. `by` is who started it. */
const CREW = [
  { title: "Launch the online shop", folder: "shop", status: "idle", model: "claude-opus-5-6", steps: 1, end: "I have started four chats and I'm waiting for them", agents: [{ name: "Check the plan against the brief", done: "Nothing missing" }] },
  { title: "Payments", by: 0, folder: "shop", status: "busy", model: "claude-opus-5-6", steps: 2, agents: [{ name: "Try paying by card" }, { name: "Review the refunds" }] },
  { title: "Product pages", by: 0, folder: "shop", status: "busy", model: "claude-sonnet-5-6", steps: 1, agents: [{ name: "Resize the photos" }, { name: "Look for untranslated texts", done: "Three texts are missing" }] },
  { title: "Emails to customers", by: 0, folder: "shop", status: "idle", model: "claude-sonnet-5-6", wakes: false, ask: "Formal or friendly, for the one that says sorry?", left: "The five emails are ready." },
  { title: "Move the database", by: 0, folder: "shop", status: "busy", model: "claude-opus-5-6", steps: 1, agents: [{ name: "Compare both schemas", agents: [{ name: "Count rows per table" }] }] },
  { title: "Write the physics report", folder: "school", status: "idle", model: "claude-sonnet-5-6", ask: "Shall I use the notation from class or the one in the book?", left: "To decide:\n- Notation from class or from the book? The one from class." }
];
/** To see how Status copes, with `--many`. */
const MANY = Array.from({ length: 9 }, (_, i) => ({ title: ["Clean up old photos", "Translate the menu", "Fix the slow search", "Plan the trip to Lisbon", "Review the contract", "New icons for the app", "Sort the invoices", "Weekly backup", "Rewrite the welcome page"][i], folder: ["home", "app", "shop"][i % 3], status: i % 3 === 1 ? "idle" : "busy", model: "claude-sonnet-5-6", steps: i % 3 === 1 ? 0 : 1 + i % 3, end: i % 3 === 1 ? "All of it is ready" : null,
  agents: Array.from({ length: i % 5 }, (_, k) => ({ name: ["Read what there is", "Try it on a phone", "Compare with last month", "Look for mistakes"][k], done: k % 2 ? "Nothing odd" : null })) }));
const crew = flag("crew") || flag("many"), SESSIONS = crew ? [...CREW, ...(flag("many") ? MANY : [])] : [
  { title: "Rebuild the shop cart", folder: "shop", status: "busy", model: "claude-opus-5-6", steps: 2, agents: [
    { name: "Review the price maths" }, { name: "Try paying by card", agents: [{ name: "Set up the test card" }] }, { name: "Look for untranslated texts", done: "Three texts are missing in the checkout" }] },
  { title: "Write the physics report", folder: "school", status: "idle", model: "claude-sonnet-5-6", ask: "Shall I use the notation from class or the one in the book?",
    left: "To decide:\n- Notation from class or from the book? The one from class. Blocks: the last two sections.\n- Add the graphs in colour? Yes, they read better." },
  { title: "Move the database", folder: "shop", status: "busy", model: "claude-opus-5-6", steps: 1, agents: [
    { name: "Compare both schemas" }, { name: "Back everything up", done: "Backup checked: 14 tables" }, { name: "Count rows per table", done: "Both sides match" }] },
  { title: "Trailer for the new album", folder: "videos", status: "idle", model: "claude-fable-5-2", end: "The trailer is ready, in vertical and widescreen",
    left: "To decide:\n- Which cover goes first? The blue one, it stands out more. Blocks: the upload.\n- Subtitles in English too? They can wait for the next one." },
  { title: "Fix the sign-in screen", folder: "app", status: "waiting", model: "claude-opus-5-6", agents: [{ name: "Reproduce it on a phone" }] }
];

let id = 0;
/** A year behind you, so that Stats has something to tell: each project with its own habits. */
const PAST = [
  { folder: "shop", from: 330, to: 0, days: 0.5, at: 17, long: 95, each: 11, kinds: "RRLWWA", file: ["cart.ts", "prices.ts", "shop.css"], lines: 34 },
  { folder: "app", from: 210, to: 6, days: 0.42, at: 22, long: 120, each: 19, kinds: "RRWLLT", file: ["SignIn.swift", "Home.swift", "schema.sql"], lines: 52 },
  { folder: "school", from: 290, to: 1, days: 0.3, at: 10, long: 50, each: 4, kinds: "LLWWN", file: ["report.tex", "graphs.py"], lines: 22 },
  { folder: "videos", from: 120, to: 3, days: 0.25, at: 19, long: 60, each: 8, kinds: "AANRW", file: ["scene.js", "titles.html"], lines: 18 },
  { folder: "website", from: 355, to: 150, days: 0.33, at: 12, long: 70, each: 6, kinds: "WWLNR", file: ["index.html", "style.css", "main.js"], lines: 40 },
  { folder: "recipes", from: 80, to: 12, days: 0.2, at: 20, long: 25, each: 3, kinds: "NLW", file: ["bread.md"], lines: 9 }
];
function past(folder) {
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, tools = { R: ["Bash", { command: "npm test" }], L: ["Read", {}], W: ["Edit", {}], N: ["WebSearch", {}], A: ["mcp__videos__render", {}], T: ["Agent", {}] };
  PAST.forEach((p, n) => {
    for (let back = p.from; back >= Math.max(1, p.to); back--) {
      const day = new Date(start - back * 1440 * MINUTE), free = [0, 6].includes(day.getDay()), rows = [], cwd = path.join(os.homedir(), "Documents", p.folder), model = back > 190 ? "claude-sonnet-5" : back > 60 ? "claude-opus-5" : n % 2 ? "claude-sonnet-5-6" : "claude-opus-5-6";
      if (chance() > p.days * (free ? 0.55 : 1.25) * (0.6 + 0.6 * Math.abs(Math.sin(back / 23 + n)))) continue;
      let now = day.setHours(p.at + Math.floor(chance() * 5 - 2), chance() * 60, 0, 0), end = now + p.long * (0.4 + chance() * 1.3) * MINUTE;
      while (now < end) {
        rows.push(asks("Carry on with the next part, and tell me when you have finished it", now, { cwd, uuid: `p${++id}` }));
        for (const stop = now + p.each * (0.4 + chance() * 1.3) * MINUTE; now < stop; now += 40_000 + chance() * 80_000) {
          const kind = p.kinds[Math.floor(chance() * p.kinds.length)], [name, input] = tools[kind], more = Math.ceil(chance() * p.lines);
          rows.push(uses(name, input, now + 1000, { model, cwd, uuid: `p${++id}` }), { type: "user", uuid: `p${++id}`, timestamp: at(now + 9000), cwd, message: { content: [{ type: "tool_result", tool_use_id: `t${id}`, is_error: chance() < 0.02 + n * 0.008 }] },
            ...(kind === "W" && { toolUseResult: { filePath: path.join(cwd, p.file[Math.floor(chance() * p.file.length)]), structuredPatch: [{ lines: [...Array(more).fill("+"), ...Array(Math.floor(more * 0.3)).fill("-")] }] } }) });
        }
        now += (1 + chance() * 6) * MINUTE;
      }
      append(`${folder}/past${n}-${Math.floor(back / 5)}.jsonl`, ...rows);
    }
  });
}
const append = (file, ...rows) => fs.appendFileSync(file, rows.map(r => JSON.stringify(r) + "\n").join(""));
const at = ms => new Date(ms).toISOString();
const asks = (text, ms, more) => ({ type: "user", timestamp: at(ms), origin: { kind: "human" }, message: { content: text }, ...more });
const uses = (name, input, ms, { model, ...more }) => ({ type: "assistant", timestamp: at(ms), ...more, message: { id: `m${++id}`, model, usage: { input_tokens: 1500 + (id * 7919) % 9000, cache_read_input_tokens: 60_000 + id * 40, output_tokens: 700 }, content: [{ type: "tool_use", name, id: `t${id}`, input }] } });
const ends = (text, ms, { model, ...more }) => ({ type: "assistant", timestamp: at(ms), ...more, message: { id: `m${++id}`, model, stop_reason: "end_turn", content: [{ type: "text", text }] } });
const PLAN = "mcp__ccd_turn__update_plan", WRAP = "mcp__ccd_turn__wrap_up", STEPS = ["Look at how it works now", "Change the calculations", "Try it with real orders", "Publish it"];

const busy = [];
SESSIONS.forEach((s, i) => {
  const cli = `demo${i}`, folder = `${paths.claude}/projects/demo`, file = `${folder}/${cli}.jsonl`, born = start - (34 - i % 6 * 5) * MINUTE, more = { model: s.model, cwd: path.join(os.homedir(), "Documents", s.folder) };
  fs.mkdirSync(`${folder}/${cli}/subagents`, { recursive: true });
  fs.mkdirSync(`${paths.claude}/sessions`, { recursive: true });
  // Yesterday's work, so the usage chart has something to tell.
  for (let k = 0; k < 70; k++) if (Math.sin(k / 5 + i) > -0.2) append(file, uses("TodoWrite", { todos: [] }, start - (23.5 - k / 3.4) * 60 * MINUTE, more));
  append(file, asks(`I want to ${s.title.toLowerCase()}`, born));
  if (s.steps) append(file, uses(PLAN, { items: STEPS.map((content, k) => ({ content, status: k < s.steps ? "completed" : k === s.steps ? "in_progress" : "pending" })) }, born + 1000, more));
  for (let k = 0; born + k * 40_000 < start - (s.status === "busy" ? 0 : 5 * MINUTE); k++) if (Math.sin(k * 2.7 + i) > -0.35) append(file, uses(...DOING[(k * 3 + i) % DOING.length], born + 2000 + k * 40_000, more));
  if (s.ask) append(file, uses(WRAP, { recap: "The exercises are solved", ask: s.ask }, start - 6 * MINUTE, more), ends(s.left, start - 6 * MINUTE, more));
  if (s.end) append(file, uses(WRAP, { recap: s.end }, start - 4 * MINUTE, more), ends(s.left ?? s.end, start - 4 * MINUTE, more));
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
if (!flag("setup")) past(`${paths.claude}/projects/demo`);
fs.mkdirSync(`${paths.desktop}/a/b`, { recursive: true });
SESSIONS.forEach((s, i) => { if (crew) fs.writeFileSync(`${paths.desktop}/a/b/local_demo${i}.json`, JSON.stringify({ sessionId: `local_demo${i}`, cliSessionId: `demo${i}`, title: s.title, cwd: path.join(os.homedir(), "Documents", s.folder), lastActivityAt: start - 5 * MINUTE, lastFocusedAt: start - 60 * MINUTE, lastTurnEdgeAt: start - 5 * MINUTE,
  ...(s.by !== undefined && { spawnedFrom: { sessionId: `local_demo${s.by}`, sideSession: true, wakeParent: s.wakes !== false, name: s.title.toLowerCase() } }) })); });
// Who writes to whom, over and over: to the one in charge, from it, and between two of its chats.
const LETTERS = crew ? [[1, 0], [0, 2], [2, 4], [4, 0], [0, 1], [1, 2]] : [];

const plan = { data: { state: "ok", at: start, limits: [
  { kind: "session", only: null, used: 34, resets: start + 131 * MINUTE, low: false }, { kind: "weekly_all", only: null, used: 58, resets: start + 3.2 * 1440 * MINUTE, low: false }] }, refresh: async () => false };
/** A made-up computer: what each session takes, and a day in which the tests of one of them weighed for a while. */
const GB = 2 ** 30, wave = (x, k) => (Math.sin(x * 1.7 + k) + Math.sin(x * .61 + k * 3) + Math.sin(x * 4.3 + k * 7)) / 3;
const WEIGHTS = [[.07, 1.6, [["Google Chrome", .04, .9, 4], ["claude", .02, .4, 1], ["node", .01, .3, 3]]], [0, .2, [["claude", 0, .2, 1]]], [.11, 1.1, [["postgres", .08, .6, 5], ["claude", .02, .4, 1]]], [0, .3, [["claude", 0, .3, 1]]], [.01, .5, [["claude", .01, .3, 1], ["Simulator", 0, .2, 1]]]];
const machine = { minute() {}, save() {}, async now() {
  const now = Date.now(), who = SESSIONS.map((s, i) => { const [cpu, memory, parts] = WEIGHTS[i % 5], more = 1 + wave(now / 9000, i) * .5; return { kind: "chat", id: `local_demo${i}`, cpu: cpu * more, memory: memory * GB, count: parts.length, parts: parts.map(([name, c, m, count]) => ({ name, cpu: c * more, memory: m * GB, count })) }; });
  who.push({ kind: "app", id: "app", cpu: .02, memory: 1.4 * GB, count: 9, parts: [{ name: "Claude", cpu: .02, memory: 1.4 * GB, count: 9 }] }, { kind: "faro", id: "faro", cpu: .001, memory: .06 * GB, count: 1, parts: [] });
  const day = Array.from({ length: 288 }, (_, i) => { const at = Math.floor(now / 300_000) * 300_000 - (287 - i) * 300_000, hour = new Date(at).getHours(), awake = hour >= 9 || hour < 1, hard = i > 205 && i < 224;
    const mine = awake ? Math.max(.004, .05 + wave(i / 9, 1) * .06 + (hard ? .34 : 0)) : .003, held = awake ? .2 + wave(i / 30, 2) * .05 + (hard ? .12 : 0) : .1; return [at, mine + (awake ? .08 + wave(i / 7, 4) * .04 : .01), mine, held + .34 + wave(i / 40, 5) * .03, held, mine > .01 ? `local_demo${hard ? 2 : 0}` : null]; });
  return { supported: true, cores: 10, cpu: who.reduce((n, w) => n + w.cpu, .09), memory: { total: 16 * GB, used: 10.9 * GB, state: "fine" }, who, day };
} };
const central = await new Central({ paths, script: "demo", port: Number(value("port", 47700)), plan, machine, open: () => {}, show: async () => true, notice: () => {}, place: async () => flag("phone") ? { address: "127.0.0.1", network: "demo" } : null, autostart: { supported: false } }).start();
if (!flag("setup")) Object.assign(central.config.data, { ready: true, news: flag("news") ? null : JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url))).version });
if (value("lang")) await central.act({ type: "language", lang: value("lang") });
// Four to-do lists: one on its own, two sharing a column and one minimized.
if (!flag("setup")) {
  const { todo } = central, shop = todo.open({ name: "Shop" }), school = todo.open({ name: "School", beside: shop.id }), home = todo.open({ name: "Home" }), ideas = todo.open({ name: "Ideas" });
  todo.place(home.id, school.id, "below");
  todo.fold(ideas.id, true);
  for (const [list, ...texts] of [[shop, "Gift voucher field at checkout", "Ask for the new logo in vector", "Free delivery from 40 €, or from 50?", "Photos of the blue mug", "Change the domain before March"], [school, "Print the physics report", "Exercises 12 to 18", "Give the calculator back"], [home, "Book the dentist", "Light bulb in the hallway"], [ideas, "Learn to juggle"]])
    texts.forEach((text, i) => { const item = todo.add(list.id, text); if (i > 2) todo.tick(item.id, true); });
}
if (flag("phone")) { central.config.data.mobile.ip = true; await central.act({ type: "mobile", on: true }); }
let turn = 0;
const timer = setInterval(() => { const [file, more] = busy[(turn * 5 + 2) % busy.length]; append(file, uses(...DOING[turn++ % DOING.length], Date.now(), more));
  const letter = turn % 6 === 0 && LETTERS[turn / 6 % LETTERS.length];
  if (letter) append(`${paths.claude}/projects/demo/demo${letter[0]}.jsonl`, uses("SendMessage", { to: `local_demo${letter[1]}`, message: "Made-up message" }, Date.now(), { model: SESSIONS[letter[0]].model }), ...(SESSIONS[letter[0]].status === "idle" ? [ends("I'm waiting for them", Date.now(), { model: SESSIONS[letter[0]].model })] : [])); }, 900);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { clearInterval(timer); central.stop(); fs.rmSync(root, { recursive: true, force: true }); process.exit(0); });
if (flag("phone")) console.log(`Phone page at http://127.0.0.1:${central.phoneAt}/${central.config.data.mobile.key}/`);
console.log(`Demo running at ${central.url}\nPress Ctrl+C to stop it.`);
if (!flag("no-open")) openURL(central.url);
