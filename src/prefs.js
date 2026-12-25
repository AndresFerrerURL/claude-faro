const text = v => typeof v === "string" && v.length > 0 && v.length <= 200;
const list = (v, max, each) => Array.isArray(v) && v.length <= max && v.every(each);
const pixels = v => Number.isFinite(v) && Math.abs(v) < 100_000;

/** What the page may ask to remember, and what each thing looks like. */
const PREFS = {
  view: v => ["panel", "status", "stats", "todo", "settings"].includes(v),
  chat: v => v === null || (list(v, 2, text) && v.length > 0),
  stats: v => list(v, 2, () => true) && [7, 30, 90, 365].includes(v[0]) && ["minutes", "asks", "lines", "tokens"].includes(v[1]),
  hidden: v => list(v, 20, text),
  folded: v => typeof v === "boolean",
  unfolded: v => list(v, 500, text),
  sounds: v => typeof v === "boolean",
  ear: v => typeof v === "boolean",
  volume: v => Number.isInteger(v) && v >= 0 && v <= 100,
  levels: v => list(v, 30, p => list(p, 2, () => true) && p.length === 2 && text(p[0]) && Number.isInteger(p[1]) && p[1] >= 0 && p[1] <= 100),
  sizes: v => list(v, 200, p => list(p, 2, () => true) && p.length === 2 && text(p[0]) && Number.isFinite(p[1]) && p[1] > 0 && p[1] <= 1000),
  places: v => list(v, 1000, p => list(p, 2, () => true) && text(p[0]) && list(p[1], 2, pixels) && p[1].length === 2)
};
/** Only what is known and well formed: the rest is left out. */
export const validPrefs = prefs => Object.fromEntries(Object.entries(prefs ?? {}).filter(([name, value]) => Object.hasOwn(PREFS, name) && PREFS[name](value)));
