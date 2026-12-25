import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { clean, modelName } from "./text.js";
import { projectName } from "./projects.js";

// The history of your sessions, day by day. Claude deletes old transcripts after a while: what has been counted stays here.

const CHUNK = 2_000_000, MINUTE = 60_000;
/** Longer than this without anything happening is not work: it was waiting for you, or the computer was asleep. */
const GAP = 10 * MINUTE;
/** A change bigger than this was not written by anyone: it came out of a program. */
const GENERATED = 5000;
const marks = [Buffer.from('"type":"assistant"'), Buffer.from('"type":"user"')];
const text = v => typeof v === "string" ? v : null;
const LANGS = { js: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", jsx: "JavaScript", ts: "TypeScript", tsx: "TypeScript", swift: "Swift", py: "Python", html: "HTML", css: "CSS", scss: "CSS", md: "Markdown", mdx: "Markdown", kt: "Kotlin", java: "Java", go: "Go", rs: "Rust", rb: "Ruby", php: "PHP", c: "C", h: "C", cpp: "C++", cs: "C#", dart: "Dart", sql: "SQL", sh: "Shell", zsh: "Shell", bash: "Shell", yml: "YAML", yaml: "YAML", json: "JSON", xml: "XML", svg: "SVG", tex: "LaTeX", vue: "Vue", svelte: "Svelte", lua: "Lua", r: "R" };
const LOOKS = new Set(["cat", "sed", "grep", "rg", "ls", "find", "head", "tail", "wc", "awk", "jq", "stat", "diff", "du", "file", "tree", "pwd", "which", "less"]);

/** What each tool is for. Null for the ones that are only bookkeeping. */
export function purpose(name, input = {}) {
  if (/ccd_turn|^(ToolSearch|TodoWrite|TaskCreate|TaskUpdate|TaskGet|TaskList)$/.test(name)) return null;
  if (["Edit", "Write", "NotebookEdit"].includes(name)) return "write";
  if (["Read", "Grep", "Glob"].includes(name)) return "look";
  if (["Agent", "Task", "Workflow", "SendMessage"].includes(name) || /__(start_session|send_message)$/.test(name)) return "team";
  if (/^Web(Search|Fetch)$|browser|chrome|preview/i.test(name)) return "web";
  if (name.startsWith("mcp__")) return "apps";
  if (name !== "Bash") return "run";
  // Most of what it reads and writes goes through the terminal.
  const command = (text(input.command) ?? "").replace(/^\s*(cd\s[^;&|\n]+(;|&&|\n)\s*)+/, ""), first = command.match(/^\s*(\w+)/)?.[1];
  if (/^\s*(cat|tee)\b[^\n|]*>|^\s*sed\s+-i/.test(command)) return "write";
  return LOOKS.has(first) ? "look" : "run";
}
const count = lines => { let add = 0, del = 0; for (const l of lines ?? []) if (l[0] === "+") add++; else if (l[0] === "-") del++; return [add, del]; };
/** The files a result says it has changed, with the lines added and removed: [path, added, removed]. */
export function changed(result) {
  if (!result || typeof result !== "object") return [];
  const sum = hunks => (Array.isArray(hunks) ? hunks : []).map(h => count(h?.lines)).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]), out = [];
  if (text(result.filePath) && Array.isArray(result.structuredPatch)) {
    const fresh = result.type === "create" && text(result.content);
    out.push([result.filePath, ...fresh ? [fresh.trimEnd().split("\n").length, 0] : sum(result.structuredPatch)]);
  }
  for (const f of Array.isArray(result.bashEditDiff?.files) ? result.bashEditDiff.files : []) if (text(f?.filePath)) out.push([f.filePath, ...sum(f.hunks)]);
  // What it tries out in temporary folders is not part of any project.
  return out.filter(([file, add, del]) => add + del > 0 && add + del <= GENERATED && !/^(\/private)?\/tmp\/|\/scratchpad\//.test(file));
}
export const dayOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const list = folder => { try { return fs.readdirSync(folder, { withFileTypes: true }); } catch { return []; } };
const add = (table, key, n = 1) => { table[key] = (table[key] ?? 0) + n; };
const rest = () => new Promise(resolve => setImmediate(resolve));

export class Stats {
  #busy = null;
  #read = 0;
  constructor(paths) {
    this.root = path.join(paths.claude, "projects");
    this.file = path.join(paths.data, "stats.json");
    this.files = {};
    this.claims = new Set();
    this.chats = {};
    try { this.#load(JSON.parse(fs.readFileSync(this.file, "utf8"))); } catch {}
  }
  #load({ v, files, claims, chats }) {
    if (v !== 1) return;
    const raw = Buffer.from(claims, "base64");
    for (let i = 0; i + 4 <= raw.length; i += 4) this.claims.add(raw.readUInt32LE(i));
    for (const chat of Object.values(chats)) for (const day of Object.values(chat.days)) day.on = new Uint8Array(Buffer.from(day.on, "base64"));
    Object.assign(this, { files, chats });
  }
  #save() {
    const raw = Buffer.alloc(this.claims.size * 4);
    let i = 0;
    for (const n of this.claims) raw.writeUInt32LE(n, 4 * i++);
    const body = JSON.stringify({ v: 1, files: this.files, claims: raw.toString("base64"), chats: this.chats }, (key, value) => value instanceof Uint8Array ? Buffer.from(value).toString("base64") : value);
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(`${this.file}.new`, body, { mode: 0o600 });
    fs.renameSync(`${this.file}.new`, this.file);
  }

  /** Counts what is new. One at a time, and at most once every `age`. */
  refresh(age = 0) {
    if (this.#busy) return this.#busy;
    if (Date.now() - this.#read < age) return Promise.resolve();
    return this.#busy = this.#refresh().finally(() => { this.#busy = null; this.#read = Date.now(); });
  }
  async #refresh() {
    let changes = false;
    for (const { file, name, chat, helper, size } of this.#transcripts()) {
      const at = this.files[name] ??= { at: 0 };
      // Rewritten from the start: what had been counted is recognised and does not count twice.
      if (size < at.at) at.at = 0;
      if (size === at.at) continue;
      try { changes = await this.#scan(file, at, chat, helper, size) || changes; } catch {}
    }
    if (changes) this.#save();
  }
  /** The oldest first: a copy of a chat brings its past with it, and that past belongs to the original. */
  #transcripts() {
    const out = [], take = (folder, chat, helper) => { for (const f of list(folder)) if (f.isFile() && f.name.endsWith(".jsonl")) { const file = path.join(folder, f.name); try { const s = fs.statSync(file); out.push({ file, name: path.relative(this.root, file), chat: chat ?? f.name.slice(0, -6), helper, size: s.size, born: s.birthtimeMs || s.mtimeMs }); } catch {} } };
    for (const p of list(this.root)) if (p.isDirectory()) {
      const folder = path.join(this.root, p.name);
      take(folder, null, false);
      for (const c of list(folder)) if (c.isDirectory()) {
        const agents = path.join(folder, c.name, "subagents");
        take(agents, c.name, true);
        for (const w of list(path.join(agents, "workflows"))) if (w.isDirectory()) take(path.join(agents, "workflows", w.name), c.name, true);
      }
    }
    return out.sort((a, b) => a.helper - b.helper || a.born - b.born);
  }
  async #scan(file, state, chat, helper, size) {
    const fd = await fs.promises.open(file, "r");
    let left = Buffer.alloc(0), from = state.at, found = false;
    try {
      while (from < size) {
        const chunk = Buffer.allocUnsafe(Math.min(CHUNK, size - from)), { bytesRead } = await fd.read(chunk, 0, chunk.length, from);
        if (!bytesRead) break;
        from += bytesRead;
        const data = Buffer.concat([left, chunk.subarray(0, bytesRead)]);
        let start = 0;
        for (let end; (end = data.indexOf(10, start)) >= 0; start = end + 1) {
          const line = data.subarray(start, end);
          if (marks.some(m => line.includes(m))) found = this.#row(line, state, chat, helper) || found;
        }
        left = Buffer.from(data.subarray(start));
        // Half a line is read again next time.
        state.at = from - left.length;
        await rest();
      }
    } finally { await fd.close(); }
    return found;
  }
  /** Whether it is the first time it shows up. Copies of a chat repeat all of its past. */
  #first(id) {
    const n = crypto.createHash("md5").update(id).digest().readUInt32LE(0);
    if (this.claims.has(n)) return false;
    this.claims.add(n);
    return true;
  }
  #day(chat, ms) {
    const c = this.chats[chat] ??= { place: null, days: {} };
    return c.days[dayOf(ms)] ??= { tokens: {}, asks: 0, words: 0, acts: {}, langs: {}, files: {}, errors: 0, run: 0, on: new Uint8Array(180) };
  }
  #row(line, state, chat, helper) {
    let row;
    try { row = JSON.parse(line.toString("utf8")); } catch { return false; }
    const { message } = row, at = Date.parse(row.timestamp);
    if (!["assistant", "user"].includes(row.type) || !message || typeof message !== "object" || !at || (text(row.uuid) && !this.#first(row.uuid))) return false;
    const day = this.#day(chat, at), blocks = Array.isArray(message.content) ? message.content.filter(b => b && typeof b === "object") : [];
    this.chats[chat].place ??= projectName(text(row.cwd));
    // When it summarises a long chat, it writes the summary as if it were yours and with an earlier time.
    const human = !helper && row.type === "user" && !(at < state.last) && this.#human(row, blocks);
    // The minutes in which it was at it, from one thing to the next.
    const from = !human && state.last && at > state.last && at - state.last <= GAP ? state.last : at;
    for (let m = Math.floor(from / MINUTE); m <= Math.floor(at / MINUTE); m++) {
      const d = new Date(m * MINUTE), n = d.getHours() * 60 + d.getMinutes();
      this.#day(chat, m * MINUTE).on[n >> 3] |= 1 << (n & 7);
    }
    if (human) {
      day.asks++;
      day.words += Math.min(2000, human.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length);
      state.start = at;
    } else if (!helper && !(at < state.last)) {
      if (from === at && state.last !== at) state.start = null;
      if (state.start && at > state.start) day.run = Math.max(day.run, at - state.start);
    }
    state.last = Math.max(state.last ?? 0, at);

    if (row.type === "assistant") {
      const u = message.usage, n = v => Number.isFinite(v) ? v : 0, model = modelName(message.model);
      if (u && typeof u === "object" && model && text(message.id) && this.#first(`m ${message.id}`)) add(day.tokens, model, n(u.input_tokens) + n(u.cache_creation_input_tokens) + n(u.output_tokens));
      for (const b of blocks) if (b.type === "tool_use") { const why = purpose(text(b.name) ?? "", b.input ?? {}); if (why) add(day.acts, why); }
      return true;
    }
    day.errors += blocks.filter(b => b.type === "tool_result" && b.is_error === true).length;
    for (const [file, more, less] of changed(row.toolUseResult)) {
      const name = path.basename(file), ext = path.extname(name).slice(1).toLowerCase(), lang = Object.hasOwn(LANGS, ext) ? LANGS[ext] : "Other", sum = day.langs[lang] ??= [0, 0];
      sum[0] += more;
      sum[1] += less;
      add(day.files, name);
    }
    return true;
  }
  /** What you wrote, without what you pasted. Null if it was not you. */
  #human(row, blocks) {
    const kind = text(row.origin?.kind) ?? text(row.turnOrigin);
    if (row.isMeta === true || row.isCompactSummary === true || row.isSidechain === true || (kind && kind !== "human") || blocks.some(b => b.type === "tool_result")) return null;
    const content = text(row.message.content) ?? blocks.map(b => text(b.text)).filter(Boolean).join(" ");
    if (/^\s*(\[Request interrupted|This session is being continued|<(local-command|task-notification|command-(name|message)))/.test(content)) return null;
    return clean(content.replace(/<pasted_content[\s\S]*?<\/pasted_content[^>]*>/g, " ")) || null;
  }

  /** By day and project, ready to draw. `who`: from a chat to its project and its title. */
  view(who) {
    const rows = new Map(), together = new Map();
    Object.entries(this.chats).forEach(([id, chat], n) => {
      const { project, title } = who(id, chat.place);
      for (const [day, d] of Object.entries(chat.days)) {
        const key = `${day} ${project}`, row = rows.get(key) ?? { day, project, chats: [], minutes: 0, hours: Array(24).fill(0), asks: 0, words: 0, errors: 0, run: 0, runOf: null, acts: {}, langs: {}, files: {}, tokens: {} };
        rows.set(key, row);
        row.chats.push(n);
        for (let m = 0; m < 1440; m++) if (d.on[m >> 3] & 1 << (m & 7)) {
          row.minutes++;
          row.hours[Math.floor(m / 60)]++;
          const all = together.get(day) ?? new Uint8Array(1440);
          all[m]++;
          together.set(day, all);
        }
        for (const k of ["asks", "words", "errors"]) row[k] += d[k];
        for (const k of ["acts", "files", "tokens"]) for (const [name, v] of Object.entries(d[k])) add(row[k], name, v);
        for (const [name, [a, b]] of Object.entries(d.langs)) { const sum = row.langs[name] ??= [0, 0]; sum[0] += a; sum[1] += b; }
        if (d.run > row.run) { row.run = d.run; row.runOf = title; }
      }
    });
    for (const row of rows.values()) row.files = Object.fromEntries(Object.entries(row.files).sort((a, b) => b[1] - a[1]).slice(0, 12));
    return { rows: [...rows.values()].sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0), peaks: Object.fromEntries([...together].map(([day, all]) => [day, Math.max(...all)])), today: dayOf(Date.now()) };
  }
}

/** For the phone: only numbers and the names of the projects, which it already shows. */
export function brief({ rows, today }, now = Date.now()) {
  const back = n => { const d = new Date(now); d.setDate(d.getDate() - n); return dayOf(d); }, week = back(6), days = Object.fromEntries(Array.from({ length: 140 }, (_, i) => [back(139 - i), 0])), last = rows.filter(r => r.day >= week && r.day <= today), projects = {};
  for (const r of rows) if (r.day in days) days[r.day] += r.minutes;
  for (const r of last) add(projects, r.project, r.minutes);
  const sum = f => last.reduce((n, r) => n + f(r), 0);
  return { first: back(139), days: Object.values(days), minutes: sum(r => r.minutes), asks: sum(r => r.asks), lines: sum(r => Object.values(r.langs).reduce((n, [a]) => n + a, 0)), projects: Object.entries(projects).sort((a, b) => b[1] - a[1]).slice(0, 6) };
}
