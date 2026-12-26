import http from "node:http";
import { getLang } from "../web/i18n.js";
import { sameKey } from "./config.js";
import { assets, send } from "./web.js";

/** What the phone sees. No commands, no paths, no file lists and none of what you asked: it travels unencrypted over your network. */
export function phoneSnapshot(columns, plan, { sounds = [], prefs = {}, stats = null, now = Date.now() } = {}) {
  const all = columns.flatMap(p => p.cards), here = new Set(all.map(c => c.id));
  return {
    now, lang: getLang(), plan: { state: plan.state, limits: plan.limits }, sound: { own: sounds, volume: prefs.volume ?? null, levels: prefs.levels ?? [] },
    // Totals and names of projects: no files, no words.
    stats,
    sessions: columns.flatMap(({ name: project, cards }) => cards.map(c => ({
      id: c.id, project, title: c.title, state: c.state, recent: c.recent, doing: c.doing, need: c.need, request: !!c.request, now: c.now, holder: c.holder, since: c.since,
      progress: c.progress, steps: c.steps, beats: c.beats, acts: c.acts, model: c.model, context: c.context, errors: c.errors,
      // Only between the chats it can see: to its subagents, or to a chat that is not here, there is nothing to draw.
      boss: c.boss, sent: c.sent.filter(([to]) => here.has(to)),
      // The question and whether it holds something up. What the agent recommends can go into detail, and stays on the computer.
      decisions: c.decisions.map(d => ({ text: d.text, blocks: !!d.blocks })),
      agents: c.agents.filter(a => a.state === "running").map(({ id, parent, name, state, doing, started, acts }) => ({ id, parent, name, state, doing, started, acts })),
      remote: c.remote
    })))
  };
}

const files = { "": "phone.html", "phone.css": "phone.css", "phone.js": "phone.js", "base.css": "base.css", "common.js": "common.js", "i18n.js": "i18n.js", "es.js": "es.js", "events.js": "events.js", "sound.js": "sound.js", "memory.js": "memory.js",
  "manifest.json": "phone.webmanifest", "icon.svg": "icon.svg", "icon-need.svg": "icon-need.svg", "icon-square.png": "icon-square.png" };

/** Phone site: read-only, on a single address of your network, and only for whoever brings the key in the URL. `sound`: gives one of your own sounds, by name. */
export function phoneServer(key, snapshot, sound = () => null) {
  const server = http.createServer({ requestTimeout: 8000, headersTimeout: 5000, maxHeaderSize: 8192 }, (req, res) => {
    if (req.method !== "GET") return send(res, 405);
    const parts = req.url.split("?")[0].split("/");
    if (parts.length !== 3 || parts[0] || !sameKey(parts[1], key)) return send(res, 404);
    if (parts[2] === "data") return send(res, 200, "application/json", JSON.stringify(snapshot()));
    if (parts[2].startsWith("sound-")) { const own = sound(parts[2].slice(6)); return own ? send(res, 200, own.type, own.body) : send(res, 404); }
    const file = Object.hasOwn(files, parts[2]) ? assets.get(files[parts[2]]) : null;
    return file ? send(res, 200, file.type, file.body) : send(res, 404);
  });
  server.maxConnections = 64;
  server.keepAliveTimeout = 6000;
  return server;
}
