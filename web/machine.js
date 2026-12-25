import { getLang, t } from "./i18n.js";
import { el } from "./common.js";
import { recall, remember } from "./memory.js";

// How much your chats weigh on the computer: how it is now, who takes what, and the last day. Orange is your agents together, as in the rest of Stats.

const make = (tag, attributes = {}, ...inside) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); n.append(...inside); return n; };
const DAY = 24 * 3600_000, GAP = 11 * 60_000, WIDE = 1000, HIGH = 100;
const size = bytes => bytes >= 2 ** 30 ? `${(bytes / 2 ** 30).toLocaleString(getLang(), { maximumFractionDigits: 1 })} GB` : `${Math.round(bytes / 2 ** 20).toLocaleString(getLang())} MB`;
const share = n => n > 0 && n < .005 ? `<${(.01).toLocaleString(getLang(), { style: "percent" })}` : n.toLocaleString(getLang(), { style: "percent", maximumFractionDigits: 0 });
const names = { claude: "Claude Code" };

/** `tone`: the colour of a project. `hint`: what a mark says when you hover over it. `open`: goes to a chat. */
export function machinePart({ load, hint, tone, open }) {
  let data = null, only = null, timer = 0, how = recall("machine", "cpu") === "memory" ? "memory" : "cpu", chart = "";
  const calm = new Map(), pieces = new Map(), says = el("p", "says"), meters = { cpu: meter(), memory: meter() }, list = el("div", "weighs"), plot = el("div", "day"), choice = el("div", "choice"), title = el("h3");
  const root = el("section", "machine", el("div", "", title, says, meters.cpu.root, meters.memory.root, el("div", "over24", choice, plot)), list);
  root.hidden = true;

  function meter() {
    const name = el("span"), value = el("b"), more = el("small"), bar = el("div", "load");
    return { root: el("div", "meter", el("div", "", name, value, more), bar), name, value, more, bar };
  }
  /** The processor jumps about: half of each new reading, so that it can be read. */
  const soft = (key, value) => { if (value === null) return calm.get(key) ?? null; const old = calm.get(key), next = old === undefined ? value : (old + value) / 2; calm.set(key, next); return next; };
  const called = w => w.kind === "chat" ? data.names[w.id]?.title ?? t("A chat") : w.kind === "app" ? t("The Claude app") : w.kind === "faro" ? "Faro" : t("The rest of the computer");
  const colour = w => w.kind === "chat" ? tone(data.names[w.id]?.project) : w.kind;
  const cpuOf = n => n === null ? "…" : share(n);

  function verdict(chats, cpu, all, room) {
    const held = chats.reduce((n, w) => n + w.memory, 0), most = [...chats].sort((a, b) => b.cpu - a.cpu)[0];
    if (!chats.length) return t("There is no chat open right now.");
    if (room.state !== "fine") return held > room.used / 4 ? t("The computer is short of memory, and your agents take {0}. Closing the chats you are not using helps.", size(held)) : t("The computer is short of memory, but not because of your agents: they take {0}.", size(held));
    if (cpu === null) return t("Measuring…");
    if (all > .7) return cpu > all / 2 ? t("They are weighing on it: your agents take {0} of the processor. The one that takes the most, {1}.", share(cpu), called(most)) : t("The computer is busy, but not because of your agents: they take {0} of the processor.", share(cpu));
    if (cpu > .3) return t("Your agents are working hard, with {0} of the processor, but there is room left.", share(cpu));
    return t("They are light: your agents take {0} of the processor and {1} of memory.", share(cpu), size(held));
  }

  /** The same pieces every time, so that they grow and shrink instead of jumping. */
  function fill(bar, name, parts) {
    const now = new Set();
    for (const { w, value, says } of parts) {
      const key = `${name} ${w.id}`, piece = pieces.get(key) ?? el("i");
      now.add(key);
      pieces.set(key, piece);
      piece.className = `${colour(w)}${faded(w) ? " dim" : ""}`;
      piece.style.width = `${(value * 100).toFixed(2)}%`;
      hint(piece, called(w), [[name === "cpu" ? t("Processor") : t("Memory"), says]]);
    }
    for (const [key, piece] of pieces) if (key.startsWith(`${name} `) && !now.has(key)) { piece.remove(); pieces.delete(key); }
    const order = parts.map(p => pieces.get(`${name} ${p.w.id}`));
    if (order.some((p, i) => bar.children[i] !== p)) bar.replaceChildren(...order);
  }
  const faded = w => only && !(w.kind === "chat" && data.names[w.id]?.project === only);

  function draw() {
    root.hidden = !data?.supported;
    if (root.hidden) return;
    const { memory: room, cores } = data, all = soft("all", data.cpu), who = data.who.map(w => ({ ...w, cpu: soft(w.id, w.cpu) })), chats = who.filter(w => w.kind === "chat").sort((a, b) => a.id < b.id ? -1 : 1);
    for (const key of calm.keys()) if (key !== "all" && !who.some(w => w.id === key)) calm.delete(key);
    const app = who.filter(w => w.kind === "app"), faro = who.filter(w => w.kind === "faro"), known = [...chats, ...app, ...faro], sum = key => known.reduce((n, w) => n + (w[key] ?? 0), 0);
    const rest = { id: "rest", kind: "rest", cpu: all === null ? null : Math.max(0, all - sum("cpu")), memory: Math.max(0, room.used - sum("memory")), parts: [] }, every = [...known, rest], mine = all === null ? null : chats.reduce((n, w) => n + (w.cpu ?? 0), 0);
    title.textContent = t("Your computer, now");
    says.textContent = verdict(chats, mine, all, room);
    meters.cpu.name.textContent = t("Processor");
    meters.cpu.value.textContent = cpuOf(all);
    meters.cpu.more.textContent = t("of its {0} cores", cores);
    meters.memory.name.textContent = t("Memory");
    meters.memory.value.textContent = size(room.used);
    meters.memory.more.textContent = t("of {0}", size(room.total));
    meters.memory.root.classList.toggle("short", room.state !== "fine");
    fill(meters.cpu.bar, "cpu", every.map(w => ({ w, value: w.cpu ?? 0, says: cpuOf(w.cpu) })));
    fill(meters.memory.bar, "memory", every.map(w => ({ w, value: w.memory / Math.max(room.total, sum("memory")), says: size(w.memory) })));
    drawList(chats, [...app, ...faro, rest], room);
    drawDay();
  }

  function drawList(chats, others, room) {
    // A row that changes under your finger would not get the click.
    if (list.matches(":active")) return;
    const weight = w => Math.round((w.cpu ?? 0) * 20) * 10 + w.memory / room.total, focus = list.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const row = w => {
      const project = data.names[w.id]?.project, busy = w.parts.filter(p => p.cpu >= .005 || p.memory > 60 * 2 ** 20), other = busy.filter(p => names[p.name.toLowerCase()] === undefined);
      const under = w.kind !== "chat" ? null : other.length ? t("With {0}", other.slice(0, 2).map(p => p.count > 1 ? `${p.name} ×${p.count}` : p.name).join(", ")) : project;
      const cell = (text, part) => { const i = el("i"); i.style.width = `${Math.min(100, part * 100).toFixed(1)}%`; return el("span", "n", text, el("span", "rail", i)); };
      const n = el(w.kind === "chat" ? "button" : "div", `row ${colour(w)}${faded(w) ? " dim" : ""}`, el("i", "dot"), el("span", "name", el("span", "cut", called(w)), under && el("small", "cut", under)), cell(cpuOf(w.cpu), w.cpu ?? 0), cell(size(w.memory), w.memory / room.total));
      if (w.kind === "chat") { n.type = "button"; n.dataset.key = `w ${w.id}`; n.onclick = () => open(w.id); }
      return busy.length ? hint(n, called(w), busy.map(p => [`${names[p.name.toLowerCase()] ?? p.name}${p.count > 1 ? ` ×${p.count}` : ""}`, `${cpuOf(p.cpu)} · ${size(p.memory)}`])) : n;
    };
    list.replaceChildren(el("div", "row head", el("span"), el("span", "", t("Who takes what")), el("span", "n", t("Processor")), el("span", "n", t("Memory"))), ...chats.sort((a, b) => weight(b) - weight(a)).map(row), ...others.map(row),
      el("p", "soft", t("Each chat with everything it has started. 100% is the whole computer, not one core. Memory is approximate.")));
    if (focus) [...list.querySelectorAll("[data-key]")].find(n => n.dataset.key === focus)?.focus({ preventScroll: true });
  }

  /** The last day. It only changes every five minutes. */
  function drawDay() {
    const key = JSON.stringify([data.day, how, getLang(), Math.floor(Date.now() / 300_000)]);
    if (key === chart) return;
    chart = key;
    choice.replaceChildren(el("span", "soft", t("Last 24 hours")), ...[["cpu", t("Processor")], ["memory", t("Memory")]].map(([name, text]) => { const b = el("button", "", text); b.type = "button"; b.dataset.key = `h ${name}`; b.setAttribute("aria-pressed", how === name); b.onclick = () => { how = name; remember("machine", how); drawDay(); choice.querySelector(`[data-key="h ${name}"]`).focus({ preventScroll: true }); }; return b; }));
    const end = Date.now(), start = end - DAY, points = data.day.filter(([at]) => at >= start), [whole, mine] = how === "cpu" ? [1, 2] : [3, 4];
    if (points.length < 2) { plot.replaceChildren(el("p", "soft", t("Faro has just started looking. The chart fills in while it is running."))); return; }
    const highest = Math.max(...points.map(p => p[whole])), top = [.1, .25, .5, 1].find(n => highest <= n * .95) ?? 1, x = at => (at - start) / DAY * WIDE, y = v => HIGH - Math.min(1, v / top) * HIGH;
    // With Faro stopped, or the computer asleep, there is nothing to draw.
    const runs = [];
    points.forEach((p, i) => { if (!i || p[0] - points[i - 1][0] > GAP) runs.push([]); runs.at(-1).push(p); });
    const area = (i, cls) => make("path", { class: cls, d: runs.map(run => { const line = run.length > 1 ? run : [run[0], [run[0][0] + 300_000, ...run[0].slice(1)]]; return `M${x(line[0][0]).toFixed(1)} ${HIGH}${line.map(p => `L${x(p[0]).toFixed(1)} ${y(p[i]).toFixed(1)}`).join("")}L${x(line.at(-1)[0]).toFixed(1)} ${HIGH}Z`; }).join("") });
    const spots = make("g", {}, ...points.map(p => hint(make("rect", { x: x(p[0]).toFixed(1), y: 0, width: (WIDE / 288 + .2).toFixed(1), height: HIGH, class: "spot" }), new Date(p[0]).toLocaleTimeString(getLang(), { hour: "2-digit", minute: "2-digit" }), [
      [t("Your agents"), share(p[mine]), "light"], [t("The whole computer"), share(p[whole])], ...how === "cpu" && p[5] ? [[t("The one that took the most"), data.names[p[5]]?.title ?? t("A chat")]] : []])));
    const marks = [], first = new Date(start); first.setMinutes(0, 0, 0);
    for (let at = first.getTime() + 3600_000; at < end; at += 3600_000) if (new Date(at).getHours() % 6 === 0) { const n = el("span", "", `${String(new Date(at).getHours()).padStart(2, "0")}:00`); n.style.left = `${x(at) / WIDE * 100}%`; marks.push(n); }
    const lines = [top, top / 2].map(v => { const n = el("span", "line", share(v)); n.style.bottom = `${v / top * 100}%`; return n; });
    plot.replaceChildren(el("div", "field", ...lines, make("svg", { viewBox: `0 0 ${WIDE} ${HIGH}`, preserveAspectRatio: "none" }, area(whole, "whole"), area(mine, "mine"), spots)), el("div", "hours", marks), el("div", "keys", el("span", "", el("i", "dot light"), t("Your agents")), el("span", "", el("i", "dot rest"), t("The whole computer"))));
  }

  async function look() {
    clearTimeout(timer);
    if (!document.hidden) try { const next = await load(); data = next; draw(); } catch {}
    clearTimeout(timer);
    // Only while you are looking.
    if (root.isConnected || !data) timer = setTimeout(look, data?.cpu === null ? 5500 : 3000);
    if (data && !data.supported) clearTimeout(timer);
  }
  return { root, look, only(project) { if (only === project) return; only = project; if (data) draw(); }, draw() { chart = ""; if (data) draw(); } };
}
