import http from "node:http";
import { getLang } from "../web/i18n.js";
import { sameKey } from "./config.js";
import { assets, send } from "./web.js";

/** What the phone sees. No commands, no paths and none of what you asked: it travels unencrypted over your network. */
export function phoneSnapshot(columns, now = Date.now()) {
  const oldest = now - 24 * 3600_000;
  return {
    now, lang: getLang(),
    projects: columns.map(({ name, cards }) => ({ name, cards: cards.map(c => ({
      id: c.id, title: c.title, state: c.state, text: c.need?.text ?? c.now, since: c.since, progress: c.progress, steps: c.steps,
      agents: c.agents.filter(a => a.state === "running").map(({ name, state, started }) => ({ name, state, started })),
      spans: c.spans.filter(s => (s[2] || now) > oldest).map(([kind, from, to]) => [kind, Math.max(from, oldest), to]), remote: c.remote
    })) }))
  };
}

const files = { "": "phone.html", "phone.css": "phone.css", "phone.js": "phone.js", "base.css": "base.css", "common.js": "common.js", "i18n.js": "i18n.js", "es.js": "es.js",
  "manifest.json": "phone.webmanifest", "icon.svg": "icon.svg", "icon-square.png": "icon-square.png" };

/** Phone site: read-only, on a single address of your network, and only for whoever brings the key in the URL. */
export function phoneServer(key, snapshot) {
  const server = http.createServer({ requestTimeout: 8000, headersTimeout: 5000, maxHeaderSize: 8192 }, (req, res) => {
    if (req.method !== "GET") return send(res, 405);
    const parts = req.url.split("?")[0].split("/");
    if (parts.length !== 3 || parts[0] || !sameKey(parts[1], key)) return send(res, 404);
    if (parts[2] === "data") return send(res, 200, "application/json", JSON.stringify(snapshot()));
    const file = Object.hasOwn(files, parts[2]) ? assets.get(files[parts[2]]) : null;
    return file ? send(res, 200, file.type, file.body) : send(res, 404);
  });
  server.maxConnections = 64;
  server.keepAliveTimeout = 6000;
  return server;
}
