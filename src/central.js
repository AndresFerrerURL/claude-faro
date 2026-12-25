import fs from "node:fs";
import http from "node:http";
import { LANGS, setLang, t } from "../web/i18n.js";
import { Config, newKey, sameKey } from "./config.js";
import { validPrefs } from "./prefs.js";
import { ProjectBook } from "./projects.js";
import { Reader } from "./reader.js";
import { decision } from "./requests.js";
import { ClaudeSettings } from "./claude-settings.js";
import { Rules } from "./rules.js";
import { Sounds } from "./sounds.js";
import { Autostart, currentPlace, localName, openFile, openURL, systemLang, systemNotice } from "./system.js";
import { Plan } from "./plan.js";
import { phoneServer, phoneSnapshot } from "./phone.js";
import { qr } from "./qr.js";
import { Machine } from "./machine.js";
import { Stats, brief } from "./stats.js";
import { plain, short } from "./text.js";
import { Todo } from "./todo.js";
import { assets, send, stream } from "./web.js";

const own = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const about = { version: own.version, repo: own.homepage.replace(/#.*$/, ""), license: own.license };
export const PORT = Number(process.env.FARO_PORT) || 47625;
const pages = { "/": "central.html", "/central.css": "central.css", "/central.js": "central.js", "/base.css": "base.css", "/common.js": "common.js", "/i18n.js": "i18n.js", "/es.js": "es.js", "/status.js": "status.js", "/todo.js": "todo.js", "/machine.js": "machine.js", "/ask.js": "ask.js", "/arrange.js": "arrange.js", "/harbour.js": "harbour.js", "/answer.js": "answer.js", "/stats.js": "stats.js", "/events.js": "events.js", "/sizes.js": "sizes.js", "/sound.js": "sound.js", "/memory.js": "memory.js",
  "/manifest.json": "central.webmanifest", "/icon.svg": "icon.svg", "/icon-need.svg": "icon-need.svg", "/icon.png": "icon.png" };
class Refused extends Error {}
const label = { permission: "Asks for permission", question: "Stopped with a question", followUp: "Waiting for your answer" };

/** Reads the sessions, keeps the settings, takes your answers and serves both sites: the full one, on this computer only, and the phone one. */
export class Central {
  #clients = new Set();
  #notified = null;
  #last = "";
  #cards = [];
  #phone = null;
  #place = null;
  #phoneSeen = 0;
  #checking = null;

  constructor({ paths, script, port = PORT, phonePort = port + 1, place = currentPlace, open = openURL, show = openFile, notice = systemNotice, autostart = new Autostart(script), plan = new Plan(paths), machine = new Machine(paths.data) }) {
    this.port = port;
    this.phonePort = phonePort;
    this.config = new Config(paths.config);
    setLang(this.config.data.lang ?? systemLang());
    this.paths = paths;
    this.reader = new Reader(paths);
    this.book = new ProjectBook(this.config.data.projects);
    this.todo = new Todo(this.config.data.todo);
    this.claude = new ClaudeSettings(paths.claude, script);
    this.rules = new Rules(paths.claude);
    this.sounds = new Sounds(paths.data);
    this.stats = new Stats(paths);
    this.autostart = autostart;
    this.plan = plan;
    this.machine = machine;
    this.findPlace = place;
    this.open = open;
    this.show = show;
    this.notice = notice;
    this.mobile = { state: "off" };
    this.server = http.createServer({ requestTimeout: 0, headersTimeout: 5000, maxHeaderSize: 16384 }, (req, res) => this.#handle(req, res).catch(() => { if (!res.headersSent) send(res, 500); else res.end(); }));
  }

  async start() {
    await new Promise((resolve, reject) => this.server.once("error", reject).listen(this.port, "127.0.0.1", resolve));
    this.port = this.server.address().port;
    // An update can change what the block asks for. It only touches its own lines, and only if you had turned it on.
    try { if (this.rules.installed) this.rules.install(); } catch {}
    this.tick();
    await this.checkPhone();
    this.timers = [setInterval(() => this.tick(), 2000), setInterval(() => this.checkPhone(), 10_000), setInterval(() => this.#askPlan(), 10_000), setInterval(() => this.#count(), 10 * 60_000), setTimeout(() => this.#count(), 3000), setInterval(() => this.machine.minute(this.reader.running()), 60_000)];
    this.machine.minute(this.reader.running());
    return this;
  }
  stop() {
    this.timers?.forEach(clearInterval);
    this.machine.save();
    for (const c of this.#clients) c.res.end();
    this.#phone?.close();
    this.#phone?.closeAllConnections();
    this.server.close();
    this.server.closeAllConnections();
  }
  /** Even if you never open the page: Claude deletes old transcripts, and what is not counted in time is lost. */
  async #count(age = 0) { try { await this.stats.refresh(age); } catch {} const all = this.#history(); this.#small = brief(all); return all; }
  #small = null;
  /** What each chat takes of the computer, with its name and its project. */
  async #weights() {
    const view = await this.machine.now(this.reader.running());
    if (!view.supported) return view;
    const names = Object.fromEntries([...new Set([...view.who.filter(w => w.kind === "chat").map(w => w.id), ...view.day.map(p => p[5]).filter(Boolean)])].map(id => [id, { title: this.#cards.find(c => c.id === id)?.title ?? null, project: this.book.project(id) }]));
    return { ...view, names };
  }
  #history() {
    const names = this.reader.names(), { renamed } = this.book;
    return this.stats.view((cli, place) => {
      const chat = names.get(cli), id = chat?.id ?? cli;
      return { title: chat?.title ?? null, project: Object.hasOwn(this.book.assigned, id) ? this.book.assigned[id] : place ? Object.hasOwn(renamed, place) ? renamed[place] : place : "General" };
    });
  }
  /** Only while someone is looking. */
  async #askPlan() { if ((this.#clients.size || Date.now() - this.#phoneSeen < 30_000) && await this.plan.refresh()) this.#push(); }
  get url() { return `http://127.0.0.1:${this.port}/#${this.config.data.key}`; }

  // What you see

  tick() {
    const { hidden, parked, removed, decisions, solo } = this.config.data;
    this.#cards = this.reader.board({ hidden, parked, removed, decisions, solo });
    for (const c of this.#cards) this.#undecided(c);
    this.book.place(this.#cards.filter(c => c.state !== "parked"));
    this.config.data.projects = { ...this.book };
    this.config.data.todo = this.todo.columns;
    this.config.save();
    this.#alert();
    this.#push();
  }

  /** Keeps what is left to decide, so it is not lost when the session gets old, and leaves out what you settled. */
  #undecided(card) {
    const { decisions, settled, replied } = this.config.data, all = card.decisions, sent = replied[card.id];
    // What you copied to answer them counts once you have sent it.
    if (sent && card.told.some(([text, at]) => at > sent.at && plain(text).includes(plain(sent.texts[0])))) { settled[card.id] = [...settled[card.id] ?? [], ...sent.texts]; delete replied[card.id]; }
    else if (sent && !all.some(d => sent.texts.includes(d.text))) delete replied[card.id];
    const done = (settled[card.id] ?? []).filter(text => all.some(d => d.text === text));
    if (all.length) decisions[card.id] = all; else delete decisions[card.id];
    // Once it leaves the list it is forgotten: if it is asked again, you see it again.
    if (done.length) settled[card.id] = done; else delete settled[card.id];
    card.decisions = all.filter(d => !done.includes(d.text)).map(d => replied[card.id]?.texts.includes(d.text) ? { ...d, copied: true } : d);
  }

  get columns() { return this.book.columns(this.#cards.filter(c => c.state !== "parked")); }

  #push(only) {
    const names = this.book.order.filter(n => n !== "General");
    const body = { projects: this.columns.map(p => ({ ...p, cards: p.cards.map(({ hours, told, ...card }) => card) })), names: [...names, "General"], parked: this.#cards.filter(c => c.state === "parked").map(({ id, title, since, local }) => ({ id, title, since, local })), decisions: this.#cards.filter(c => c.decisions.length).map(({ id, title, local, decisions }) => ({ id, title, local, project: this.book.project(id), list: decisions })), todo: this.todo.columns, totals: this.#totals(), plan: this.plan.data, about, settings: this.#settings() };
    const text = JSON.stringify(body);
    // Sent every minute even if nothing changes, so that "3 min ago" stays true.
    const minute = Math.floor(Date.now() / 60_000), fresh = text + minute;
    if (!only && fresh === this.#last) return;
    if (!only) this.#last = fresh;
    // How you left the page only travels when it opens: each window goes its own way from there.
    const line = `{"type":"board","now":${Date.now()},${only ? `"prefs":${JSON.stringify(this.config.data.prefs)},` : ""}"board":${text}}\n`;
    for (const c of only ? [only] : this.#clients) c.res.write(line);
  }

  /** What all sessions add up to in the last 24 hours, parked ones included. */
  #totals() {
    const now = Date.now(), first = Math.floor(now / 3600_000) - 23, hours = Array(24).fill(0), projects = {};
    for (const c of this.#cards) {
      const name = this.book.project(c.id);
      for (const [hour, tokens] of c.hours) {
        if (hour < first) continue;
        hours[hour - first] += tokens;
        projects[name] = (projects[name] ?? 0) + tokens;
      }
    }
    return { hours, first: first * 3600_000, projects: Object.entries(projects).sort((a, b) => b[1] - a[1]), tokens: hours.reduce((a, b) => a + b, 0) };
  }

  #settings() {
    const { ready, mobile, lang, news } = this.config.data;
    return {
      ready, lang, news: ready && news !== about.version, bridge: this.claude.installed, preview: this.claude.preview, file: tilde(this.claude.file),
      sounds: this.sounds.names, rules: this.rules.installed, rulesText: this.rules.preview, rulesFile: tilde(this.rules.file),
      autostart: this.autostart.supported ? this.autostart.on : null, mobile: { on: mobile.on, ip: mobile.ip, ...this.mobile }
    };
  }

  #alert() {
    const waiting = this.#cards.filter(c => c.state === "need"), key = c => c.id + c.stamp;
    const tell = (c, text) => {
      const listening = [...this.#clients].filter(x => x.notifies);
      for (const x of listening) x.res.write(JSON.stringify({ type: "alert", id: c.id, title: c.title, text }) + "\n");
      if (!listening.length) this.notice(c.title, text);
    };
    // The first read never notifies: what was already pending is on the page.
    if (this.#notified) {
      for (const c of waiting.filter(c => !this.#notified.has(key(c)))) {
        tell(c, `${t(label[c.need.kind])}: ${c.need.text}`);
      }
    }
    this.#notified = new Set(waiting.map(key));
  }

  // Phone site

  /** One at a time: otherwise two checks at once would fight over the port. */
  checkPhone() { return this.#checking = (this.#checking ?? Promise.resolve()).then(() => this.#checkPhone()); }
  async #checkPhone() {
    const { mobile } = this.config.data, place = mobile.on ? await this.findPlace() : null;
    if (!mobile.on) return this.#closePhone({ state: "off" });
    if (!place) return this.#closePhone({ state: "noNetwork" });
    if (!mobile.networks.includes(place.network)) return this.#closePhone({ state: "newNetwork" });
    if (this.#phone && this.#place?.address === place.address && this.#place.key === mobile.key) return;
    this.#closePhone();
    const server = phoneServer(mobile.key, () => { this.#phoneSeen = Date.now(); return phoneSnapshot(this.columns, this.plan.data, { sounds: this.sounds.names, prefs: this.config.data.prefs, stats: this.#small }); }, name => this.sounds.read(name));
    try {
      await new Promise((resolve, reject) => server.once("error", reject).listen(this.phonePort, place.address, resolve));
    } catch (e) {
      this.mobile = { state: "failed", reason: e.code === "EADDRINUSE" ? t("Another app is using port {0}", this.phonePort) : e.message };
      return this.#push();
    }
    this.#phone = server;
    this.#place = { ...place, key: mobile.key, port: server.address().port };
    await this.#phoneCode();
  }
  async #phoneCode() {
    const { mobile } = this.config.data, name = mobile.ip ? null : await localName();
    if (!this.#phone) return;
    this.mobile = { state: "running", code: qr(`http://${name ?? this.#place.address}:${this.#place.port}/${mobile.key}/`) };
    this.#push();
  }
  /** Where the phone page is listening right now, or null. */
  get phoneAt() { return this.#place?.port ?? null; }
  #closePhone(state) {
    this.#phone?.close();
    this.#phone?.closeAllConnections();
    this.#phone = this.#place = null;
    if (state) { this.mobile = state; this.#push(); }
  }

  // What you can do

  async act(a) {
    const { data } = this.config, find = id => this.#cards.find(c => c.id === id) ?? refuse(t("That session is gone"));
    // Without this you could dismiss something that arrived while you were clicking.
    const current = () => { const c = find(a.id); return c.stamp === a.stamp ? c : refuse(t("Something new just arrived in that session")); };
    const name = value => (typeof value === "string" && value.trim().slice(0, 60)) || refuse(t("The name is missing"));
    switch (a.type) {
      case "answer": {
        const request = this.reader.mailbox.pending(this.reader.isAlive).find(r => r.id === a.request) ?? refuse(t("Already answered in Claude"));
        this.reader.mailbox.answer(request.id, decision(request, a) ?? refuse(t("Some answers are missing")));
        break;
      }
      case "seen": { const c = current(); data.hidden[c.id] = c.stamp; break; }
      // Removing it also marks it as seen. It comes back by itself as soon as you do something in it.
      case "remove": { const c = current(); if (!["done", "idle"].includes(c.state)) refuse(t("That session has not finished")); data.hidden[c.id] = data.removed[c.id] = c.stamp; break; }
      case "settle": {
        const c = find(a.id);
        if (!c.decisions.some(d => d.text === a.text)) refuse(t("That is no longer on the list"));
        data.settled[c.id] = [...data.settled[c.id] ?? [], a.text];
        break;
      }
      case "replied": {
        const c = find(a.id), texts = c.decisions.map(d => d.text).filter(text => Array.isArray(a.texts) && a.texts.includes(text));
        if (!texts.length) refuse(t("That is no longer on the list"));
        data.replied[c.id] = { at: Date.now(), texts };
        break;
      }
      case "solo": { const c = find(a.id); if (a.on === true) data.solo[c.id] = true; else delete data.solo[c.id]; break; }
      case "todo": {
        const { todo } = this, does = {
          open: () => todo.open(a), rename: () => todo.rename(a.list, a.name), close: () => todo.close(a.list), fold: () => todo.fold(a.list, a.on === true), place: () => todo.place(a.list, a.by, a.side), clear: () => todo.clear(a.list),
          add: () => todo.add(a.list, a.text), edit: () => todo.edit(a.id, a.text), tick: () => todo.tick(a.id, a.on === true), drop: () => todo.drop(a.id), move: () => todo.move(a.id, a.list, a.before)
        };
        (Object.hasOwn(does, a.do) ? does[a.do]() : null) ?? refuse(t("That could not be done in the list"));
        break;
      }
      case "restore": delete data.removed[find(a.id).id]; break;
      case "move": this.book.move(find(a.id).id, name(a.name)); break;
      case "rename": this.book.rename(name(a.old), name(a.name)); break;
      case "open": {
        const c = find(a.id);
        if (!c.local) refuse(t("That session is in your terminal"));
        this.open(`claude://claude.ai/epitaxy/${c.id}`);
        break;
      }
      case "file": {
        const file = this.reader.fileOf(a.owner, a.name) ?? refuse(t("That file is not on the list"));
        if (!fs.existsSync(file)) refuse(t("That file is no longer there"));
        if (!await this.show(file)) refuse(t("Could not open it"));
        break;
      }
      // Nothing on the board changes, so there is nothing to read or send again.
      case "prefs": Object.assign(data.prefs, validPrefs(a.prefs)); return this.config.save();
      case "language":
        if (!Object.hasOwn(LANGS, a.lang)) refuse(t("Unknown action"));
        data.lang = a.lang;
        setLang(a.lang);
        // Everything already read was written in the other language. What was already pending is not news.
        this.reader = new Reader(this.paths);
        this.#notified = null;
        if (this.rules.installed) this.rules.install();
        break;
      case "bridge": if (a.on === true) this.claude.install(); else this.claude.uninstall(); break;
      case "rules": if (a.on === true) this.rules.install(); else this.rules.uninstall(); break;
      case "autostart": this.autostart.set(a.on === true); break;
      case "ready": data.ready = true; data.news = about.version; break;
      case "news": data.news = about.version; break;
      case "mobile":
        data.mobile.on = a.on === true;
        // Turning it on also trusts the current network.
        if (data.mobile.on) { const place = await this.findPlace(); if (place && !data.mobile.networks.includes(place.network)) data.mobile.networks.push(place.network); }
        await this.checkPhone();
        break;
      case "mobileKey": data.mobile.key = newKey(); await this.checkPhone(); break;
      case "mobileIP": data.mobile.ip = a.on === true; await this.#phoneCode(); break;
      case "stop": setTimeout(() => { this.stop(); process.exit(0); }, 100); break;
      default: refuse(t("Unknown action"));
    }
    const ids = new Set(this.#cards.map(c => c.id));
    for (const table of [data.hidden, data.parked, data.removed, data.decisions, data.settled, data.replied, data.solo]) for (const id in table) if (!ids.has(id)) delete table[id];
    this.tick();
    this.config.save();
  }

  // Full site. Commands are approved from here, so every request has to prove it comes from your page.

  async #handle(req, res) {
    const here = `127.0.0.1:${this.port}`, [path, query] = req.url.split("?");
    if (req.headers.host === `localhost:${this.port}` && req.method === "GET" && path === "/") return send(res, 302, undefined, "", { Location: `http://${here}/` });
    if (req.headers.host !== here) return send(res, 403);
    if (req.headers.origin && req.headers.origin !== `http://${here}`) return send(res, 403);
    if (!path.startsWith("/api/")) {
      const file = req.method === "GET" && Object.hasOwn(pages, path) ? assets.get(pages[path]) : null;
      return file ? send(res, 200, file.type, file.body) : send(res, 404);
    }
    if (!sameKey(req.headers["x-faro-key"], this.config.data.key)) return send(res, 401);
    const route = `${req.method} ${path}`;
    if (route === "GET /api/ping") return send(res, 200, "application/json", '{"faro":true}');
    if (path.startsWith("/api/sound/") && req.method === "GET") {
      const sound = this.sounds.read(path.slice(11));
      return sound ? send(res, 200, sound.type, sound.body) : send(res, 404);
    }
    if (route === "GET /api/stats") return send(res, 200, "application/json", JSON.stringify(await this.#count(20_000)));
    if (route === "GET /api/machine") return send(res, 200, "application/json", JSON.stringify(await this.#weights()));
    if (route === "GET /api/stream") {
      const client = { res, notifies: query === "avisos=1" };
      stream(res);
      this.#clients.add(client);
      this.#askPlan();
      const beat = setInterval(() => res.write("\n"), 15_000);
      res.on("close", () => { clearInterval(beat); this.#clients.delete(client); });
      return this.#push(client);
    }
    if (route !== "POST /api/act") return send(res, 404);
    if (!req.headers["content-type"]?.startsWith("application/json")) return send(res, 415);
    let body = "";
    for await (const part of req) { body += part; if (body.length > 100_000) return send(res, 413); }
    try {
      const action = JSON.parse(body);
      await this.act(action);
      send(res, 200, "application/json", "{}");
    } catch (e) { send(res, 400, "application/json", JSON.stringify({ error: e instanceof SyntaxError ? t("Could not read that") : e.message })); }
  }
}
const tilde = file => file.replace(process.env.HOME ?? "\0", "~");
function refuse(reason) { throw new Refused(reason); }
