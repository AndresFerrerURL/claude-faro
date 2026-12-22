import fs from "node:fs";
import { Reader } from "./reader.js";

/**
 * Claude launches this when it needs a permission or an answer. It waits for you to answer in Faro.
 * If anything fails it writes nothing, and then Claude's own prompt decides, as always.
 */
export async function bridge(paths) {
  let hook;
  try { hook = JSON.parse(fs.readFileSync(0, "utf8")); } catch { return; }
  const { session_id: session, tool_name: tool, tool_input: input } = hook ?? {}, reader = new Reader(paths);
  if (hook?.hook_event_name !== "PermissionRequest" || typeof session !== "string" || typeof tool !== "string" || !input || typeof input !== "object") return;
  // A plan has to be read in full, in Claude.
  if (tool === "ExitPlanMode" || !reader.isDesktop(session)) return;

  const parent = process.ppid, id = reader.mailbox.post(session, tool, input, process.pid);
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(signal, () => { reader.mailbox.remove(id); process.exit(0); });
  // If you answer in Claude, the session is no longer "waiting" and there is nothing left to do here.
  let waited = false;
  while (process.ppid === parent) {
    const answer = reader.mailbox.takeAnswer(id);
    if (answer) {
      fs.writeSync(1, JSON.stringify(answer));
      break;
    }
    const waiting = reader.isWaiting(session);
    if (waited && !waiting) break;
    waited ||= waiting;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  reader.mailbox.remove(id);
}
