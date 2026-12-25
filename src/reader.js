import fs from "node:fs";
import path from "node:path";
import { t } from "../web/i18n.js";
import { clean, modelName, short } from "./text.js";
import { link } from "./crew.js";
import { projectName } from "./projects.js";
import { Transcript } from "./transcript.js";
import { Mailbox, detail, questions, title } from "./requests.js";

/** A session untouched for longer than this does not claim your attention. */
const FRESH = 3 * 24 * 3600_000;
/** Once finished and seen, it stays in view this long after you last used it. */
const RECENT = 6 * 3600_000;
const priority = { permission: 0, question: 1, followUp: 2 };

export function processAlive(pid) {
  if (!Number.isInteger(pid) || pid < 1) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}
const json = file => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };
const stat = file => { try { return fs.statSync(file); } catch { return null; } };
const list = folder => { try { return fs.readdirSync(folder).map(n => path.join(folder, n)); } catch { return []; } };
const num = v => typeof v === "number" ? v : 0;
const str = v => typeof v === "string" ? v : null;
const cut = s => s && (s.length > 280 ? s.slice(0, 280) + "…" : s);

function progress(plan) {
  if (!plan.length) return null;
  const done = plan.filter(s => s.status === "completed").length, half = plan.some(s => s.status === "in_progress") ? 0.5 : 0;
  // A step in progress counts as half. It never reaches 100 while the session is still working.
  return { step: Math.min(done + 1, plan.length), total: plan.length, percent: Math.min(95, Math.round((done + half) / plan.length * 100)) };
}

/** Everything that depends on Claude's internal files is here and in transcript.js. */
export class Reader {
  #stored = new Map();
  #transcripts = new Map();
  #folders = new Map();
  #paths = new Map();

  constructor(paths, isAlive = processAlive) {
    this.paths = paths;
    this.isAlive = isAlive;
    this.mailbox = new Mailbox(paths.requests);
  }

  /** `hidden`, `parked` and `removed`: session id → the stamp it had when you marked it as seen, parked it or removed it. `decisions`: what each one had left to decide, for those too old to be read again. `solo`: the chats in charge that are the only ones you talk to. */
  board({ hidden = {}, parked = {}, removed = {}, decisions = {}, solo = {}, now = Date.now() } = {}) {
    const live = this.#live(), byHost = new Map();
    for (const l of live) if (l.host && !(byHost.get(l.host)?.since > l.since)) byHost.set(l.host, l);
    const requests = new Map();
    for (const r of this.mailbox.pending(this.isAlive)) if (!requests.has(r.session)) requests.set(r.session, r);
    const context = { requests, hidden, parked, removed, decisions, now };

    const cards = this.#sessions().filter(s => !s.archived).map(s => this.#card(s, byHost.get(s.id), context));
    const known = new Set(cards.map(c => c.id));
    for (const l of live) {
      if (l.host && known.has(l.host)) continue;
      const s = { id: l.host ?? l.cli, cli: l.cli, title: l.name, cwd: l.cwd, lastActivity: l.since, lastFocused: 0, turnEdge: l.since, created: l.started };
      cards.push(this.#card(s, l, context));
    }
    const rank = c => c.need ? priority[c.need.kind] : 9;
    return link(cards, { solo, hidden, now }).sort((a, b) => rank(a) - rank(b) || (a.state === "need" ? a.since - b.since : b.since - a.since));
  }

  #card(s, live, { requests, hidden, parked, removed, decisions, now }) {
    const fresh = now - s.lastActivity < FRESH, cli = live?.cli ?? s.cli;
    const folder = cli && (live || fresh) ? this.#folder(cli) : null;
    let script;
    if (folder) {
      script = this.#transcripts.get(cli) ?? new Transcript(path.join(folder, `${cli}.jsonl`));
      this.#transcripts.set(cli, script);
      script.refresh();
    }
    const agents = live && folder ? this.#agents(folder, cli, live, script?.lastRequestAt ?? 0, now) : [];
    const busy = !!live && live.status !== "idle", working = busy || agents.some(a => a.state === "running");

    let need = null;
    const request = requests.get(cli);
    if (request) need = { kind: questions(request).length ? "question" : "permission", text: title(request) };
    else if (busy && script?.pendingQuestion) need = { kind: "question", text: script.pendingQuestion };
    else if (live?.status === "waiting") need = { kind: "permission", text: script?.action ?? t("Needs your approval") };
    // It can ask you something and leave a subagent working at the same time.
    if (!need && fresh && script?.ask && now - (script.lastEventAt ?? now) > 15_000) need = { kind: "followUp", text: script.ask };
    if (!need && fresh && !working && s.needsAction) need = { kind: "followUp", text: s.needsAction };

    const since = working || (need && need.kind !== "followUp") ? script?.lastRequestAt ?? live?.since ?? s.lastActivity : Math.max(s.turnEdge, live?.since ?? 0);
    const stamp = need ? `need:${request?.id ?? ""}${need.text}:${Math.floor((script?.lastRequestAt ?? 0) / 1000)}` : `turn:${Math.floor(s.turnEdge / 1000)}`;
    const seen = hidden[s.id] === stamp;

    const state = need && !seen ? "need"
      : working ? "work"
      : fresh && !seen && !need && s.turnEdge > s.lastFocused && script?.lastRequestAt ? "done"
      : fresh && parked[s.id] !== stamp ? "idle" : "parked";
    const mine = state === "need", used = state === "idle" && now - Math.max(s.turnEdge, script?.lastRequestAt ?? 0) < RECENT;
    const text = working ? script?.plan.find(p => p.status === "in_progress")?.text ?? script?.action ?? t("Working") : script?.recap ?? s.detail ?? t("No summary");

    return {
      id: s.id, stamp, state, doing: state !== "work" ? null : busy ? script?.activity(now) ?? "think" : "team", since, created: s.created,
      recent: used && removed[s.id] !== stamp, removed: used && removed[s.id] === stamp,
      title: s.title ?? live?.name ?? (script?.lastRequest ? short(script.lastRequest, 50) : t("Untitled")),
      need: mine ? need : null, now: short(text), asked: cut(script?.lastRequest) ?? null,
      model: modelName(script?.model ?? s.model), effort: s.effort ?? null, turns: s.turns ?? 0, context: script?.context ?? 0, errors: script?.errors ?? 0, acts: script?.acts ?? 0, beats: script?.beats(now) ?? [],
      log: script?.log.slice(-40) ?? [], files: this.#files(script, now, s.id), edited: script?.files.size ?? 0,
      hours: script ? [...script.hours].filter(([hour]) => hour > now / 3600_000 - 24) : [],
      progress: working && script ? progress(script.plan) : null, steps: script?.steps ?? [], agents, spans: script?.spans(working, mine) ?? [],
      place: projectName(s.cwd) ?? script?.place ?? null,
      request: mine && request ? { id: request.id, questions: questions(request), detail: detail(request) } : null,
      replies: mine ? script?.replies ?? [] : [],
      boss: s.boss ?? null, waits: s.waits === true, called: s.called ?? null, sent: script?.sent ?? [], told: script?.told ?? [], used: Math.max(s.lastFocused, script?.lastRequestAt ?? 0), last: script?.lastEventAt ?? 0,
      decisions: script?.decisions?.map(({ turn, ...d }) => ({ ...d, after: script.requests - turn })) ?? decisions[s.id] ?? [],
      local: /^local_[\w-]+$/.test(s.id),
      remote: /^session_\w+$/.test(live?.remote ?? "") ? `https://claude.ai/code/${live.remote}` : null
    };
  }

  /** The latest files it edited, by name only. */
  #files(script, now, owner) {
    const known = new Map(), out = [];
    for (const [file, at] of [...(script?.files ?? [])].filter(([, at]) => now - at < 24 * 3600_000).sort((a, b) => b[1] - a[1])) {
      const name = path.basename(file);
      if (known.has(name) || out.length === 60) continue;
      known.set(name, file);
      out.push([name, at]);
    }
    this.#paths.set(owner, known);
    return out;
  }
  /** The full path of a file on a session's or subagent's list. The browser only ever knows names. */
  fileOf(owner, name) { return this.#paths.get(owner)?.get(name) ?? null; }

  /** Every chat Claude remembers, archived ones too: from the name of its transcript to its id and title. */
  names() { return new Map(this.#sessions().filter(s => s.cli).map(s => [s.cli, { id: s.id, title: s.title }])); }

  /** The process of each open chat, by the id its card has. */
  running() { return this.#liveFiles().filter(j => str(j.sessionId) && this.isAlive(j.pid) && !this.#own(j)).map(j => ({ id: str(j.hostSessionId) ?? j.sessionId, pid: j.pid })); }

  // Files

  #sessions() {
    const out = [];
    for (const file of list(this.paths.desktop).flatMap(list).flatMap(list)) {
      if (!/^local_.*\.json$/.test(path.basename(file))) continue;
      const date = stat(file)?.mtimeMs, old = this.#stored.get(file);
      if (!date) continue;
      if (old?.date === date) { out.push(old.session); continue; }
      const j = json(file);
      if (!str(j?.sessionId)) { if (old) out.push(old.session); continue; }
      const summary = j.postTurnSummary, action = str(summary?.needs_action) && clean(summary.needs_action);
      const session = {
        id: j.sessionId, cli: str(j.cliSessionId), title: str(j.title), cwd: str(j.cwd) ?? "", archived: j.isArchived === true,
        lastActivity: num(j.lastActivityAt), lastFocused: num(j.lastFocusedAt), turnEdge: num(j.lastTurnEdgeAt ?? j.lastActivityAt), created: num(j.createdAt), model: str(j.model), effort: str(j.effort), turns: num(j.completedTurns),
        // A copy you made of a chat is not something it started.
        boss: j.spawnedFrom?.userFork ? null : str(j.spawnedFrom?.sessionId), waits: j.spawnedFrom?.wakeParent === true, called: str(j.spawnedFrom?.name),
        detail: str(summary?.status_detail) && clean(summary.status_detail),
        needsAction: summary?.status_category === "blocked" && action ? action : null
      };
      this.#stored.set(file, { date, session });
      out.push(session);
    }
    return out;
  }

  #live() {
    return this.#liveFiles().filter(j => this.isAlive(j.pid) && str(j.sessionId) && !this.#own(j)).map(j => ({
      cli: j.sessionId, host: str(j.hostSessionId), name: str(j.name), cwd: str(j.cwd) ?? "", status: str(j.status) ?? "idle",
      since: num(j.statusUpdatedAt ?? j.startedAt), started: num(j.startedAt), remote: str(j.bridgeSessionId)
    }));
  }
  /** Faro asks for the plan limits with `claude`: that one-second session is not yours. */
  #own(j) { return !!this.paths.data && String(j.cwd).startsWith(this.paths.data + path.sep); }
  #liveFiles() { return list(path.join(this.paths.claude, "sessions")).filter(f => f.endsWith(".json")).map(json).filter(Boolean); }

  /** The Claude app shows its own prompt while it waits for Faro; elsewhere that is not guaranteed. */
  isDesktop(session) { return this.#liveFiles().some(j => j.sessionId === session && j.entrypoint === "claude-desktop"); }
  /** Claude marks the session as "waiting" while it has a prompt open. */
  isWaiting(session) { return this.#liveFiles().some(j => j.sessionId === session && j.status === "waiting"); }

  #folder(cli) {
    if (this.#folders.has(cli)) return this.#folders.get(cli);
    const found = list(path.join(this.paths.claude, "projects")).map(dir => ({ dir, date: stat(path.join(dir, `${cli}.jsonl`))?.mtimeMs }))
      .filter(f => f.date).sort((a, b) => b.date - a.date)[0]?.dir ?? null;
    if (found) this.#folders.set(cli, found);
    return found;
  }

  /** Those still running and those that finished since your last request. */
  #agents(folder, cli, live, since, now) {
    const root = path.join(folder, cli, "subagents"), files = [root, ...list(path.join(root, "workflows"))].flatMap(list).filter(f => f.endsWith(".meta.json"));
    return files.flatMap(file => {
      const base = file.slice(0, -".meta.json".length), info = stat(`${base}.jsonl`), j = info && info.mtimeMs > live.started ? json(file) : null;
      if (!j || (j.finished === true && info.mtimeMs < since)) return [];
      const script = this.#transcripts.get(base) ?? new Transcript(`${base}.jsonl`, true);
      this.#transcripts.set(base, script);
      script.refresh();
      const state = j.finished === true ? "finished" : now - info.mtimeMs < 1800_000 ? "running" : "quiet";
      return [{
        id: path.basename(base).replace(/^agent-/, ""), parent: str(j.parentAgentId), state, doing: state === "running" ? script.activity(now) : null, started: script.firstEventAt ?? info.mtimeMs, last: script.lastEventAt ?? info.mtimeMs,
        name: clean(str(j.description) ?? "") || (script.lastRequest ? short(script.lastRequest, 50) : t("Subagent")),
        now: state === "finished" ? short(script.said ?? t("Finished"), 130) : script.action ?? t("Starting"), asked: cut(script.lastRequest) ?? null,
        model: modelName(script.model ?? j.model), context: script.context, errors: script.errors, acts: script.acts, beats: script.beats(now), log: script.log.slice(-20), files: this.#files(script, now, path.basename(base))
      }];
    }).sort((a, b) => (a.state === "finished") - (b.state === "finished") || a.started - b.started);
  }
}
