import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Reader } from "../src/reader.js";
import { setLang } from "../web/i18n.js";

export const PLAN = "mcp__ccd_turn__update_plan", WRAP = "mcp__ccd_turn__wrap_up";
export const ITEMS = { items: [{ content: "One", status: "in_progress" }, { content: "Two", status: "pending" }, { content: "Three", status: "pending" }] };

// The tests expect English, whatever the language of the computer.
process.env.LC_ALL = "en_US.UTF-8";
setLang("en");

/** A made-up Claude folder, deleted at the end of each test. */
export function sandbox(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "faro-")), now = Date.now();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const paths = { claude: `${root}/claude`, desktop: `${root}/desk`, data: `${root}/data`, config: `${root}/data/config.json`, requests: `${root}/data/requests` };
  for (const d of ["claude/sessions", "claude/projects/p/cli/subagents", "desk/a/b"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  const file = `${root}/claude/projects/p/cli.jsonl`, stamp = s => new Date(now + s * 1000).toISOString();
  const box = {
    root, paths, now,
    log: (rows, append = false) => fs.writeFileSync(file, rows.map(r => JSON.stringify(r) + "\n").join(""), { flag: append ? "a" : "w" }),
    human: (text, at = -100) => ({ type: "user", timestamp: stamp(at), origin: { kind: "human" }, message: { content: text } }),
    use: (name, input, { id = "t1", at = -90 } = {}) => ({ type: "assistant", timestamp: stamp(at), message: { content: [{ type: "tool_use", name, id, input }] } }),
    result: (id, at = -80) => ({ type: "user", timestamp: stamp(at), message: { content: [{ type: "tool_result", tool_use_id: id }] } }),
    end: at => ({ type: "assistant", timestamp: stamp(at), message: { stop_reason: "end_turn", content: [{ type: "text", text: "Done" }] } }),
    session({ status, focused = -1000, edge = -50, ...extra } = {}) {
      fs.writeFileSync(`${root}/desk/a/b/local_1.json`, JSON.stringify({ sessionId: "local_1", cliSessionId: "cli", title: "Web", cwd: "/x/web",
        lastActivityAt: now + edge * 1000, lastFocusedAt: now + focused * 1000, lastTurnEdgeAt: now + edge * 1000, ...extra }));
      if (status) box.live({ status });
    },
    live: more => fs.writeFileSync(`${root}/claude/sessions/7.json`, JSON.stringify({ pid: 7, sessionId: "cli", hostSessionId: "local_1", entrypoint: "claude-desktop",
      bridgeSessionId: "session_abc", statusUpdatedAt: now - 50_000, startedAt: now - 5000_000, ...more })),
    reader: (alive = () => true) => new Reader(paths, alive),
    card: (options = {}) => box.reader().board({ now, ...options })[0]
  };
  return box;
}
