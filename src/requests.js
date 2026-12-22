import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { t } from "../web/i18n.js";
import { clean } from "./text.js";

const base = value => typeof value === "string" ? path.basename(value) : null;
const isID = id => typeof id === "string" && /^[0-9a-f-]{36}$/.test(id);

/** The multiple-choice questions. Empty if it is a permission. */
export function questions(request) {
  if (request.tool !== "AskUserQuestion" || !Array.isArray(request.input.questions)) return [];
  return request.input.questions.filter(q => typeof q?.question === "string").map(q => ({
    text: q.question,
    multiple: q.multiSelect === true,
    options: (Array.isArray(q.options) ? q.options : []).filter(o => typeof o?.label === "string").map(o => ({ label: o.label, detail: o.description ?? "" }))
  }));
}

/** What it asks for, in Faro's words and not Claude's. */
export function title(request) {
  const all = questions(request), input = request.input, file = base(input.file_path ?? input.notebook_path) ?? t("a file");
  if (all.length) return all.length === 1 ? clean(all[0].text) : t("Has {0} questions for you", all.length);
  switch (request.tool) {
    case "Bash": return t("Wants to run a command");
    case "Write": case "Edit": case "MultiEdit": case "NotebookEdit": return t("Wants to change {0}", file);
    case "Read": return t("Wants to read {0}", file);
    case "WebFetch": return t("Wants to open {0}", URL.canParse(input.url) ? new URL(input.url).host : t("a page"));
  }
  return t("Wants to use {0}", request.tool.split("__").at(-1));
}

/** Makes visible the characters that could hide part of a command. */
export function visible(s) {
  return s.replace(/[\p{Cc}\p{Cf}\p{Co}\p{Zl}\p{Zp}]/gu, c => "\n\t\u200d".includes(c) ? c : `⟨U+${c.codePointAt(0).toString(16).toUpperCase()}⟩`);
}

/** Everything that is going to run, uncut. */
export function detail(request) {
  const first = ["command", "file_path", "url"].filter(k => k in request.input);
  return [...first, ...Object.keys(request.input).filter(k => !first.includes(k)).sort()].map(key => {
    const value = request.input[key], shown = visible(typeof value === "string" ? value : JSON.stringify(value, null, 2));
    return key === "command" ? shown : `${visible(key)}: ${shown}`;
  }).join("\n\n");
}

/** What Claude Code expects from the bridge. Always built from what Claude asked, never from what the browser says. */
export function decision(request, answer) {
  let result;
  if (answer?.action === "allow" && !questions(request).length) result = { behavior: "allow" };
  else if (answer?.action === "deny") result = { behavior: "deny", message: "The user said no from Faro." };
  else if (answer?.action === "reply") {
    const answers = {};
    for (const q of questions(request)) {
      const chosen = answer.answers?.[q.text];
      if (!Array.isArray(chosen) || !chosen.length || !chosen.every(c => typeof c === "string" && c.trim())) return null;
      answers[q.text] = chosen.join(", ");
    }
    if (!Object.keys(answers).length) return null;
    result = { behavior: "allow", updatedInput: { ...request.input, answers } };
  }
  return result ? { hookSpecificOutput: { hookEventName: "PermissionRequest", decision: result } } : null;
}

/** The folder the bridge and the central talk through. Only your user can read it. */
export class Mailbox {
  constructor(folder) { this.folder = folder; }
  #file(id) { return path.join(this.folder, `${id}.json`); }
  #answer(id) { return path.join(this.folder, `${id}.answer`); }
  #write(file, value) {
    fs.mkdirSync(this.folder, { recursive: true, mode: 0o700 });
    const temporary = path.join(this.folder, `.${crypto.randomUUID()}`);
    fs.writeFileSync(temporary, JSON.stringify(value), { mode: 0o600 });
    fs.renameSync(temporary, file);
  }

  post(session, tool, input, pid) {
    const id = crypto.randomUUID();
    this.#write(this.#file(id), { id, session, tool, input, pid, date: Date.now() });
    return id;
  }
  answer(id, value) { this.#write(this.#answer(id), value); }
  takeAnswer(id) { try { return JSON.parse(fs.readFileSync(this.#answer(id), "utf8")); } catch { return null; } }
  remove(id) { for (const f of [this.#file(id), this.#answer(id)]) fs.rmSync(f, { force: true }); }

  /** What is still waiting. If the bridge is gone, it was answered in Claude. */
  pending(isAlive) {
    let names = [];
    try { names = fs.readdirSync(this.folder).filter(n => n.endsWith(".json")); } catch {}
    return names.flatMap(name => {
      let r;
      try { r = JSON.parse(fs.readFileSync(path.join(this.folder, name), "utf8")); } catch { return []; }
      if (!isID(r?.id) || name !== `${r.id}.json` || typeof r.tool !== "string" || !r.input || typeof r.input !== "object") return [];
      if (!isAlive(r.pid)) { this.remove(r.id); return []; }
      return [r];
    }).sort((a, b) => a.date - b.date);
  }
}
