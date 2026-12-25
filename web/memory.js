// How you leave Faro: the page, the open chat, the hidden sections… The central keeps it, so it is the same in any browser.
// This browser has a copy, to start without waiting.

const NAMES = ["view", "chat", "hours", "hidden", "folded", "unfolded", "sounds", "ear", "volume", "levels", "sizes", "places"];
// Names from before 1.0. Some versions went on writing them, so what they hold is the latest.
for (const [old, name] of Object.entries({ vista: "view", horas: "hours", ocultos: "hidden", sonidos: "sounds", sitios: "places" })) {
  const value = localStorage.getItem(old);
  if (value !== null) localStorage.setItem(name, value);
  localStorage.removeItem(old);
}
if (["yes", "no"].includes(localStorage.getItem("sounds"))) localStorage.setItem("sounds", localStorage.getItem("sounds") === "yes");

let pending = {}, timer = null, deliver = null;

export const recall = (name, other) => { try { return JSON.parse(localStorage.getItem(name)) ?? other; } catch { return other; } };
export function remember(name, value) {
  const text = JSON.stringify(value);
  if (localStorage.getItem(name) === text) return;
  localStorage.setItem(name, text);
  pending[name] = value;
  clearTimeout(timer);
  timer = setTimeout(flush, 300);
}
/** What the central had. What only this browser knew goes the other way. */
export function restore(prefs = {}, send) {
  deliver = send;
  for (const name of NAMES) {
    if (Object.hasOwn(prefs, name)) localStorage.setItem(name, JSON.stringify(prefs[name]));
    else if (recall(name, null) !== null) pending[name] = recall(name);
  }
  flush();
}
/** If the central is not there, it waits for the next time. */
export async function flush() {
  clearTimeout(timer);
  const prefs = pending;
  if (!deliver || !Object.keys(prefs).length) return;
  pending = {};
  if (!await deliver(prefs)) pending = { ...prefs, ...pending };
}
addEventListener("pagehide", flush);
