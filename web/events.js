// What has happened between one board and the next. Status moves with it, and it is what you hear.

/** From what matters most to what matters least. */
const ORDER = ["need", "error", "message", "done", "start", "launch", "agentDone", "write", "run", "look"];
const ACTS = { write: "write", run: "run", look: "look", team: "run", think: "run" };
const awake = s => s.state !== "idle" || s.recent;

/** Each one: { kind, id } and, in messages, `to`. The id of a subagent is `chat/subagent`. */
export function changes(before, after) {
  if (!before) return [];
  const all = board => board.projects.flatMap(p => p.cards), old = new Map(all(before).map(s => [s.id, s])), out = [];
  for (const s of all(after)) {
    const was = old.get(s.id), add = (kind, id = s.id, more = {}) => out.push({ kind, id, ...more });
    if (!was) { if (s.state === "work") add("start"); continue; }
    if (!awake(was) && s.state === "work") add("start");
    if (s.state === "need" && (was.state !== "need" || was.stamp !== s.stamp)) add("need");
    if (s.errors > was.errors) add("error");
    for (const [to, at] of s.sent) if (!was.sent.some(m => m[0] === to && m[1] === at)) add("message", s.id, { to });
    if (was.state === "work" && (s.state === "done" || s.state === "idle")) {
      add("done");
      // The one that started it gets a note when it finishes.
      if (s.boss) add("message", s.id, { to: s.boss });
    }
    // It has a question for the one that started it.
    if (s.state === "hold" && was.state === "work") add("message", s.id, { to: s.boss });
    if (s.acts > was.acts) add(ACTS[s.doing] ?? "run");
    const helpers = new Map(was.agents.map(a => [a.id, a]));
    for (const a of s.agents) {
      const then = helpers.get(a.id), id = `${s.id}/${a.id}`;
      if (!then) { if (a.state === "running") add("launch", id); }
      else if (a.state === "finished" && then.state !== "finished") add("agentDone", id);
      else if (a.acts > then.acts) add(ACTS[a.doing] ?? "run", id);
    }
  }
  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}
export const small = e => ["write", "run", "look"].includes(e.kind);
/** With many sessions at once, small things would be noise: one for each chat, and only a few chats. */
export function audible(events, chats = 4) {
  const heard = new Set(), chat = e => e.id.split("/")[0];
  return events.filter(e => !small(e) || (heard.size < chats && !heard.has(chat(e)) && heard.add(chat(e)))).slice(0, 9);
}
