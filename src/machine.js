import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// How much of the computer your chats take: the processor and the memory of each one, with everything it has started. It only reads
// what the system already counts, once a minute, and every few seconds while you are looking.

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE, SPAN = 5 * MINUTE, round = (n, by = 1000) => Math.round(n * by) / by;

const run = (file, args) => new Promise(resolve => execFile(file, args, { timeout: 5000, maxBuffer: 8_000_000, env: { ...process.env, LC_ALL: "C" } }, (error, out) => resolve(error ? "" : out)).on("error", () => resolve("")));
/** "1-02:03:04", "02:03.45" or "123:04.56", in milliseconds. */
export function millis(text) {
  const [, days, rest] = text.match(/^(?:(\d+)-)?([\d:.]+)$/) ?? [];
  return rest ? Math.round(((days ?? 0) * 86400 + rest.split(":").reduce((n, part) => n * 60 + Number(part), 0)) * 1000) : 0;
}
/** The program behind a process, without its folder. The helpers of an app count as the app. */
export const program = file => path.basename(file.replace(/ \([^()]*\)$/, "")).replace(/ Helper$/, "").slice(0, 40) || file.slice(0, 40);
export function processes(text) {
  return text.split("\n").flatMap(line => {
    const [, pid, ppid, time, kb, file] = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\d+)\s+(.+?)\s*$/) ?? [];
    return pid ? [{ pid: Number(pid), ppid: Number(ppid), time: millis(time), memory: kb * 1024, file }] : [];
  });
}
/** What macOS calls "memory used": not what it keeps just in case. */
export function usedByMac(text) {
  const size = Number(text.match(/page size of (\d+)/)?.[1]), pages = name => Number(text.match(new RegExp(`${name}:\\s+(\\d+)`))?.[1] ?? NaN);
  const used = (pages("Anonymous pages") - pages("Pages purgeable") + pages("Pages wired down") + pages("Pages occupied by compressor")) * size;
  return used > 0 ? used : null;
}
async function memory() {
  const total = os.totalmem();
  if (process.platform === "darwin") {
    const [pages, level] = await Promise.all([run("/usr/bin/vm_stat", []), run("/usr/sbin/sysctl", ["-n", "kern.memorystatus_vm_pressure_level"])]);
    return { total, used: Math.min(total, usedByMac(pages) ?? total - os.freemem()), state: { 2: "tight", 4: "full" }[level.trim()] ?? "fine" };
  }
  let free = os.freemem();
  try { free = Number(fs.readFileSync("/proc/meminfo", "utf8").match(/MemAvailable:\s+(\d+)/)[1]) * 1024; } catch {}
  return { total, used: total - free, state: free / total < .05 ? "full" : free / total < .12 ? "tight" : "fine" };
}
/** Everything the system has counted so far. */
async function measure() {
  const [list, room] = await Promise.all([run("ps", ["-axo", "pid=,ppid=,time=,rss=,comm="]), memory()]), cores = os.cpus();
  const all = cores.reduce((n, { times: { user, nice, sys, idle, irq } }) => n + user + nice + sys + idle + irq, 0), idle = cores.reduce((n, c) => n + c.times.idle, 0);
  return { cores: cores.length, all, busy: all - idle, memory: room, processes: processes(list) };
}

/** `chats`, in every method: [{ id, pid }], the ones that are open. */
export class Machine {
  #samples = [];
  #owners = new Map();
  #going = null;
  #kept = null;
  #unsaved = 0;

  constructor(folder, { read = measure, self = process.pid, supported = process.platform !== "win32" } = {}) {
    this.file = path.join(folder, "machine.json");
    this.read = read;
    this.self = self;
    this.supported = supported;
    this.day = [];
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, "utf8"));
      if (saved.v === 1) this.day = saved.day.filter(p => Array.isArray(p) && p.slice(0, 5).every(Number.isFinite));
    } catch {}
  }

  /** Once a minute: it goes on the chart of the last day. */
  async minute(chats, now = Date.now()) {
    const last = await this.#take(chats, now), since = this.#kept;
    if (!last) return;
    this.#kept = last;
    this.day = this.day.filter(([at]) => at > now - DAY);
    if (!since || last.all <= since.all) return;
    const sums = this.#share(last, since), mine = sums.who.filter(w => w.kind === "chat"), most = mine.reduce((a, b) => b.cpu > (a?.cpu ?? .01) ? b : a, null);
    this.day.push([now, round(sums.cpu), round(mine.reduce((n, w) => n + w.cpu, 0)), round(last.memory.used / last.memory.total), round(mine.reduce((n, w) => n + w.memory, 0) / last.memory.total), ...most ? [most.id, round(most.cpu)] : []]);
    if (++this.#unsaved >= 10) this.save();
  }
  save() {
    if (!this.#unsaved) return;
    this.#unsaved = 0;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
      fs.writeFileSync(`${this.file}.new`, JSON.stringify({ v: 1, day: this.day }), { mode: 0o600 });
      fs.renameSync(`${this.file}.new`, this.file);
    } catch {}
  }

  /** How it is now, against a few seconds ago, and the last day in pieces of five minutes. */
  async now(chats, now = Date.now()) {
    if (!this.supported) return { supported: false };
    const last = await this.#take(chats, now);
    if (!last) return { supported: false };
    const before = this.#samples.findLast(s => s.at <= last.at - 5000 && s.all < last.all) ?? this.#samples.find(s => s.all < last.all), { cpu, who } = this.#share(last, before), day = [];
    for (const p of this.day) {
      if (p[0] <= now - DAY) continue;
      const at = Math.floor(p[0] / SPAN) * SPAN;
      if (day.at(-1)?.at !== at) day.push({ at, points: [] });
      day.at(-1).points.push(p);
    }
    return { supported: true, cores: last.cores, cpu: before ? round(cpu) : null, memory: last.memory, who: who.map(w => ({ ...w, cpu: before ? round(w.cpu, 1e4) : null })), day: day.map(({ at, points }) => {
      const mean = i => round(points.reduce((n, p) => n + p[i], 0) / points.length), most = points.reduce((a, b) => (b[6] ?? 0) > (a[6] ?? 0) ? b : a);
      return [at, mean(1), mean(2), mean(3), mean(4), most[5] ?? null];
    }) };
  }

  /** Several windows asking at once share the same reading. */
  async #take(chats, now) {
    const last = this.#samples.at(-1);
    if (last && now - last.at < 1500 && now >= last.at) return last;
    this.#going ??= this.read().catch(() => null).finally(() => { this.#going = null; });
    const read = await this.#going;
    if (!read?.processes.length) return null;
    if (this.#samples.at(-1)?.read === read) return this.#samples.at(-1);
    const sample = { ...read, read, at: now, times: new Map(read.processes.map(p => [p.pid, p.time])), owners: this.#sort(read.processes, chats) };
    this.#samples = [...this.#samples.filter(s => s.at > now - 90_000), sample];
    return sample;
  }

  /** Whose is each process: of the nearest one above it that is a chat, the Claude app or Faro. */
  #sort(list, chats) {
    const by = new Map(list.map(p => [p.pid, p])), roots = new Map([[this.self, "faro"]]), open = new Set(chats.map(c => c.id)), owners = new Map();
    for (const p of list) if (/\/Claude\.app\/Contents\/MacOS\/Claude$|\/claude-desktop$/.test(p.file)) roots.set(p.pid, "app");
    for (const c of chats) if (by.has(c.pid)) roots.set(c.pid, `chat ${c.id}`);
    for (const p of list) {
      let up = p, steps = 0;
      while (up && !roots.has(up.pid) && steps++ < 64) up = by.get(up.ppid);
      let owner = up ? roots.get(up.pid) : null;
      // Something it left running on its own, like a server, is still its own.
      if (!owner && p.ppid === 1) { const old = this.#owners.get(p.pid); if (old?.file === p.file && open.has(old.owner.slice(5))) owner = old.owner; }
      if (owner) owners.set(p.pid, { owner, file: p.file });
    }
    // And what that one started. Parents do not always come first.
    for (const p of list) {
      let up = p, steps = 0;
      while (up && !owners.has(up.pid) && steps++ < 64) up = by.get(up.ppid);
      if (up && !owners.has(p.pid)) owners.set(p.pid, { owner: owners.get(up.pid).owner, file: p.file });
    }
    return this.#owners = owners;
  }

  #share(last, before) {
    const spent = before ? last.all - before.all : 0, who = new Map(), weight = n => n.cpu + n.memory / last.memory.total;
    for (const p of last.processes) {
      const owner = last.owners.get(p.pid)?.owner;
      if (!owner) continue;
      if (!who.has(owner)) who.set(owner, { kind: owner.split(" ")[0], id: owner.startsWith("chat ") ? owner.slice(5) : owner, cpu: 0, memory: 0, count: 0, parts: new Map() });
      const w = who.get(owner), old = before?.times.get(p.pid) ?? 0, cpu = spent > 0 ? Math.max(0, p.time - (old <= p.time ? old : 0)) / spent : 0, name = program(p.file), part = w.parts.get(name) ?? { name, cpu: 0, memory: 0, count: 0 };
      for (const n of [w, part]) { n.cpu += cpu; n.memory += p.memory; n.count++; }
      w.parts.set(name, part);
    }
    const list = [...who.values()].map(({ parts, ...w }) => ({ ...w, parts: [...parts.values()].sort((a, b) => weight(b) - weight(a)).slice(0, 4).map(p => ({ ...p, cpu: round(p.cpu, 1e4) })) })), sum = list.reduce((n, w) => n + w.cpu, 0);
    return { cpu: Math.min(1, Math.max(sum, spent > 0 ? (last.busy - before.busy) / spent : 0)), who: list };
  }
}
