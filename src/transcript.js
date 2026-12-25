import fs from "node:fs";
import { action, clean, did, kind as toolKind, short } from "./text.js";
import { decisions } from "./decisions.js";
import { t } from "../web/i18n.js";
import { projectName } from "./projects.js";
import { touched } from "./touched.js";

const HOUR = 3600_000;
const CHUNK = 1_000_000;
const marks = [Buffer.from('"type":"assistant"'), Buffer.from('"type":"user"')];
const statuses = new Set(["pending", "in_progress", "completed"]);
const status = value => statuses.has(value) ? value : "pending";
const text = value => typeof value === "string" ? value : null;

/** Reads the transcript of a session, or of a subagent, as it grows. Only processes what is new. */
export class Transcript {
  constructor(file, agent = false) {
    this.file = file;
    this.agent = agent;
    this.#reset();
  }

  #reset() {
    this.offset = 0;
    this.remainder = Buffer.alloc(0);
    this.plan = [];
    this.closedPlan = [];
    this.marks = [];
    this.replies = [];
    /** Who it has written to: [id or name, when]. */
    this.sent = [];
    /** The latest things you have told it: [text, when]. */
    this.told = [];
    this.requests = 0;
    this.recap = this.ask = this.lastRequest = this.lastRequestAt = this.lastEventAt = this.firstEventAt = this.action = null;
    this.pendingQuestion = this.pendingQuestionID = this.place = null;
    this.log = [];
    this.files = new Map();
    this.commands = new Map();
    this.hours = new Map();
    this.counted = new Set();
    this.minutes = new Map();
    this.context = this.errors = this.acts = 0;
    this.model = this.said = this.doing = this.resultAt = null;
    /** What it has left for you to decide. It stays, whatever you talk about, until another list takes its place. */
    this.decisions = null;
  }

  /** The current steps or, if it has finished, the last ones it had. */
  get steps() { return this.plan.length ? this.plan : this.closedPlan; }

  refresh() {
    let fd;
    try { fd = fs.openSync(this.file, "r"); } catch { return; }
    try {
      const size = fs.fstatSync(fd).size;
      if (size < this.offset) this.#reset();
      // In chunks: a transcript with many screenshots can go over 100 MB.
      while (this.offset < size) {
        const chunk = Buffer.allocUnsafe(Math.min(CHUNK, size - this.offset));
        const read = fs.readSync(fd, chunk, 0, chunk.length, this.offset);
        if (!read) break;
        this.offset += read;
        const data = Buffer.concat([this.remainder, chunk.subarray(0, read)]);
        let start = 0;
        for (let end; (end = data.indexOf(10, start)) >= 0; start = end + 1) this.consume(data.subarray(start, end));
        this.remainder = Buffer.from(data.subarray(start));
      }
    } finally { fs.closeSync(fd); }
  }

  consume(line) {
    if (!marks.some(m => line.includes(m))) return;
    let row;
    try { row = JSON.parse(line.toString("utf8")); } catch { return; }
    if (!["assistant", "user"].includes(row?.type) || (row.isSidechain === true) !== this.agent || typeof row.message !== "object" || !row.message) return;
    const message = row.message, date = Date.parse(row.timestamp) || null;
    if (date) this.lastEventAt = date;
    this.firstEventAt ??= date;
    this.place ??= projectName(text(row.cwd));
    const blocks = Array.isArray(message.content) ? message.content.filter(b => b && typeof b === "object") : [];

    this.resultAt = null;
    if (row.type === "assistant") {
      if (message.stop_reason !== "end_turn") this.#mark("work", date);
      this.#usage(message, date);
      for (const block of blocks) {
        if (block.type === "tool_use") {
          this.#tool(text(block.name) ?? "", block.input ?? {}, block.id, date);
          if (!text(block.name)?.includes("ccd_turn")) this.doing = toolKind(text(block.name) ?? "");
          // Later it would be too late to tell: a file's date only remembers its last change.
          if (block.name === "Bash" && text(block.input?.command) && text(row.cwd) && date > Date.now() - 24 * HOUR) this.commands.set(block.id, [block.input.command, row.cwd, date]);
        }
        else if (block.type === "thinking") { this.action = t("Thinking"); this.doing = "think"; }
        else if (block.type === "text") {
          this.action = t("Writing the answer");
          this.doing = "write";
          if (this.agent) this.said = text(block.text) && clean(block.text.replace(/^#+ .*$/gm, " ").replace(/^[-*] /gm, "")) || this.said;
          else if (text(block.text)) this.#decide(decisions(block.text), date);
        }
      }
      if (this.pendingQuestion) this.#mark("need", date);
      else if (message.stop_reason === "end_turn") this.#mark(this.ask ? "need" : "pause", date);
      return;
    }

    const results = blocks.filter(b => b.type === "tool_result");
    if (results.length) {
      this.resultAt = date;
      this.errors += results.filter(r => r.is_error === true).length;
      for (const { tool_use_id: id } of results) {
        const ran = this.commands.get(id);
        this.commands.delete(id);
        if (ran && date) for (const file of touched(...ran, date)) this.files.set(file, date);
      }
      if (this.pendingQuestionID && results.some(r => r.tool_use_id === this.pendingQuestionID)) {
        this.pendingQuestion = this.pendingQuestionID = null;
        this.#mark("work", date);
      }
      return;
    }
    if (row.isMeta === true) return;
    const content = text(message.content) ?? blocks.map(b => text(b.text)).filter(t => t != null).join(" ");
    if (content.startsWith("[Request interrupted")) {
      this.#note(date, t("You stopped it"));
      return this.#mark("pause", date);
    }
    this.ask = null;
    this.replies = [];
    this.pendingQuestion = this.pendingQuestionID = null;
    this.#mark("work", date);
    const kind = text(row.origin?.kind) ?? text(row.turnOrigin);
    if (kind && kind !== "human") return;
    const request = clean(content);
    if (!request || request.startsWith("This session is being continued")) return;
    this.#note(date, t(this.agent ? "Task: {0}" : "You ask: {0}", short(request, 80)), "you");
    this.lastRequest = request;
    this.lastRequestAt = date;
    this.requests++;
    if (date && !this.agent) this.told = [...this.told.slice(-9), [request.slice(0, 20_000), date]];
    this.plan = [];
    this.closedPlan = [];
    this.recap = null;
    this.doing = "think";
    this.action = t("Thinking");
  }

  /** Once the tool is done, what it is doing is thinking about the next step. */
  activity(now) { return this.resultAt && now - this.resultAt > 5000 ? "think" : this.doing ?? "think"; }

  /** You may answer days later, talking about something else: each one keeps when it first came up, what you had asked for and how many requests you had made. */
  #decide(list, date) {
    if (!list) return;
    const before = new Map((this.decisions ?? []).map(d => [d.text, d])), about = this.lastRequest && (this.lastRequest.length > 280 ? `${this.lastRequest.slice(0, 280)}…` : this.lastRequest);
    this.decisions = list.map(d => { const { at = date, about: then = about, turn = this.requests } = before.get(d.text) ?? {}; return { ...d, at, about: then, turn }; });
  }

  #mark(kind, date) {
    if (date && this.marks.at(-1)?.kind !== kind) this.marks.push({ kind, date });
  }

  /** A line of the log. If it repeats itself, only the time changes. */
  #note(date, text, kind) {
    if (!date || !text) return;
    if (this.log.at(-1)?.[1] === text) this.log.at(-1)[0] = date;
    else this.log.push(kind ? [date, text, kind] : [date, text]);
    if (this.log.length > 60) this.log.shift();
  }

  /** Each answer is stored in several lines with the same usage: it counts once. What is re-read from the cache does not add up. */
  #usage(message, date) {
    const u = message.usage, n = v => Number.isFinite(v) ? v : 0;
    if (text(message.model)?.startsWith("claude-")) this.model = message.model;
    if (!u || typeof u !== "object" || !message.id || this.counted.has(message.id)) return;
    this.counted.add(message.id);
    const fresh = n(u.input_tokens) + n(u.cache_creation_input_tokens);
    this.context = fresh + n(u.cache_read_input_tokens) || this.context;
    if (!date) return;
    const hour = Math.floor(date / HOUR);
    this.hours.set(hour, (this.hours.get(hour) ?? 0) + fresh + n(u.output_tokens));
  }

  /** How many things it does each minute: the pulse you see on the cards. */
  #beat(date) {
    this.acts++;
    if (!date) return;
    const minute = Math.floor(date / 60_000);
    this.minutes.set(minute, (this.minutes.get(minute) ?? 0) + 1);
    if (this.minutes.size > 120) this.minutes.delete(this.minutes.keys().next().value);
  }
  beats(now, length = 30) {
    const last = Math.floor(now / 60_000);
    return Array.from({ length }, (_, i) => this.minutes.get(last - length + 1 + i) ?? 0);
  }

  #tool(name, input, id, date) {
    this.#beat(date);
    if (name.endsWith("__update_plan")) {
      const before = this.plan.find(s => s.status === "in_progress")?.text;
      this.#updatePlan(input);
      const now = this.plan.find(s => s.status === "in_progress")?.text;
      if (now && now !== before) this.#note(date, t("Step: {0}", now));
      return;
    }
    if (name.endsWith("__wrap_up")) {
      this.recap = text(input.recap) && clean(input.recap);
      this.ask = text(input.ask) && clean(input.ask);
      this.replies = this.ask && Array.isArray(input.actions) ? input.actions.filter(a => a && a.action == null && text(a.label)).map(a => a.label) : [];
      if (this.plan.length) this.closedPlan = this.plan.map(s => ({ text: s.text, status: "completed" }));
      this.plan = [];
      if (this.recap) this.#note(date, t("Finishes: {0}", short(this.recap, 80)));
      if (this.ask) this.#note(date, t("Asks you: {0}", this.ask), "need");
      return;
    }
    if (["Edit", "Write", "NotebookEdit"].includes(name) && text(input.file_path ?? input.notebook_path) && date) this.files.set(input.file_path ?? input.notebook_path, date);
    if (!["AskUserQuestion", "ExitPlanMode"].includes(name)) this.#note(date, did(name, input));
    const to = name === "SendMessage" || name.endsWith("__send_message") ? text(input.to ?? input.session_id) : null;
    if (to && date) this.sent = [...this.sent.slice(-19), [to, date]];
    switch (name) {
      case "TodoWrite":
        this.plan = (Array.isArray(input.todos) ? input.todos : []).map(t => ({ text: text(t?.content) ?? "", status: status(t?.status) }));
        break;
      case "TaskCreate":
        this.plan.push({ text: text(input.subject) ?? t("Task"), status: "pending" });
        break;
      case "TaskUpdate": {
        const step = this.plan[Number(input.taskId) - 1];
        if (step && input.status != null) step.status = status(input.status);
        break;
      }
      case "AskUserQuestion":
        this.pendingQuestion = clean(text(input.questions?.[0]?.question) ?? t("Has a question for you"));
        this.pendingQuestionID = id;
        this.#note(date, t("Asks you: {0}", this.pendingQuestion), "need");
        break;
      case "ExitPlanMode":
        this.pendingQuestion = t("Wants you to approve its plan");
        this.pendingQuestionID = id;
        this.#note(date, this.pendingQuestion, "need");
        break;
      default: this.action = action(name, input);
    }
  }

  #updatePlan(input) {
    if (Array.isArray(input.items)) this.plan = input.items.map(i => ({ text: text(i?.content) ?? "", status: status(i?.status) }));
    if (input.advance === true) {
      const now = this.plan.find(s => s.status === "in_progress");
      if (now) now.status = "completed";
      const next = this.plan.find(s => s.status === "pending");
      if (next) next.status = "in_progress";
    }
    for (const n of Array.isArray(input.done) ? input.done : []) if (this.plan[n - 1]) this.plan[n - 1].status = "completed";
    if (this.plan[input.start - 1]) this.plan[input.start - 1].status = "in_progress";
  }

  /** History of the session: [state, from, to]. The last stretch stays open (to = 0). */
  spans(working, waiting) {
    const all = this.marks.map(m => ({ ...m })), last = all.at(-1);
    if (waiting) {
      if (last?.kind === "pause") last.kind = "need";
      else if (last?.kind !== "need" && this.lastEventAt) all.push({ kind: "need", date: this.lastEventAt });
    } else if (working) {
      // The turn is over but a subagent goes on: it counts as work.
      if (last) last.kind = "work";
    } else if (last?.kind === "need") last.kind = "pause"; // You marked it as seen: it stops claiming you here too.
    else if (last?.kind === "work" && this.lastEventAt) all.push({ kind: "pause", date: this.lastEventAt });
    // Pauses of a few seconds between turns only clutter the timeline.
    for (let i = 1; i + 1 < all.length;) {
      if (all[i].kind !== "work" && all[i + 1].kind === "work" && all[i + 1].date - all[i].date < 45_000) all.splice(i, all[i - 1].kind === "work" ? 2 : 1);
      else i++;
    }
    return all.map((m, i) => [i === all.length - 1 && m.kind === "pause" ? "done" : m.kind, m.date, all[i + 1]?.date ?? 0]);
  }
}
