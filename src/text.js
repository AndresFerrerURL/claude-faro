import path from "node:path";
import { t } from "../web/i18n.js";

export function clean(s) {
  return s
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, " ")
    .replace(/<\/?[a-zA-Z_-]+[^<>]*>/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** First sentence, cut at a word if it is still long. */
export function short(s, max = 90) {
  const end = s.match(/[.?!](\s|$)/);
  let t = end ? s.slice(0, end.index) + (end[0][0] === "." ? "" : end[0][0]) : s;
  if ([...t].length <= max) return t;
  t = [...t].slice(0, max).join("");
  const space = t.lastIndexOf(" ");
  return (space > 0 ? t.slice(0, space) : t) + "…";
}

export function action(name, input) {
  const file = () => { const f = input.file_path ?? input.notebook_path; return typeof f === "string" ? path.basename(f) : t("a file"); };
  const text = (value, other) => clean(typeof value === "string" ? value : other);
  switch (name) {
    case "Bash": return short(text(input.description, t("Running a command")));
    case "Read": return t("Reading {0}", file());
    case "Edit": case "NotebookEdit": return t("Editing {0}", file());
    case "Write": return t("Writing {0}", file());
    case "Agent": case "Task": return t("Delegating: {0}", short(text(input.description, t("a task")), 60));
    case "WebSearch": case "WebFetch": return t("Searching the web");
    case "Skill": return t("Loading a skill");
    case "ToolSearch": return t("Getting tools ready");
  }
  if (/Browser|chrome/.test(name)) return t("Using the browser");
  if (name.includes("Simulator")) return t("Using the simulator");
  return t("Using a tool");
}

/** What it is up to, for the moving icon. */
export function kind(name) {
  if (["Edit", "Write", "NotebookEdit"].includes(name)) return "write";
  if (["Agent", "Task", "Workflow"].includes(name)) return "team";
  return /^(Read|Grep|Glob|WebSearch|WebFetch|ToolSearch)$|browser|chrome/i.test(name) ? "look" : "run";
}

/** What it did, for the activity log. Nothing if it does not deserve a line. */
export function did(name, input) {
  const file = () => { const f = input.file_path ?? input.notebook_path; return typeof f === "string" ? path.basename(f) : t("a file"); };
  const text = (value, other) => short(clean(typeof value === "string" && value ? value : other), 80);
  switch (name) {
    case "Bash": return text(input.description, t("Runs a command"));
    case "Read": return t("Reads {0}", file());
    case "Edit": case "NotebookEdit": return t("Edits {0}", file());
    case "Write": return t("Writes {0}", file());
    case "Agent": case "Task": return t("Subagent: {0}", text(input.description, t("a task")));
    case "WebSearch": return t("Searches: {0}", text(input.query, t("the web")));
    case "WebFetch": return t("Opens {0}", URL.canParse(input.url) ? new URL(input.url).host : t("a page"));
    case "Skill": return t("Follows the {0} skill", text(input.skill, "")).replace("  ", " ").trim();
    case "SendUserFile": return t("Sends you a file");
    case "ToolSearch": case "TodoWrite": case "TaskCreate": case "TaskUpdate": case "TaskGet": case "TaskList": return null;
  }
  if (name === "SendMessage" || name.endsWith("__send_message")) return t("Writes to another chat");
  if (name.endsWith("__start_session")) return t("Starts a chat: {0}", text(input.title, t("a task")));
  if (/browser/i.test(name) || name.includes("chrome")) return t("Uses the browser");
  if (name.includes("Simulator")) return t("Uses the simulator");
  return t("Uses {0}", name.split("__").at(-1).replaceAll("_", " "));
}

/** claude-opus-5-6 → Opus 5.6 */
export function modelName(id) {
  const m = typeof id === "string" && id.match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/);
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ""}` : null;
}
/** The same words, however they were pasted. */
export const plain = s => clean(s).toLowerCase();
