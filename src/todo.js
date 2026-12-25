import crypto from "node:crypto";
import { arrange } from "../web/arrange.js";

const LISTS = 40, ITEMS = 500, LONG = 4000, NAME = 60;
const words = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";

/** Your to-do lists. They are yours: each has the name you give it and nothing to do with any chat. On the page they are split in columns, one or more lists in each. The ones with `away` are minimized: they keep their place, but are only in the bar at the bottom. */
export class Todo {
  constructor(columns) { this.columns = Array.isArray(columns) ? columns : []; }

  get lists() { return this.columns.flatMap(c => c.lists); }
  list(id) { return this.lists.find(l => l.id === id) ?? null; }
  #item(id) { for (const list of this.lists) { const item = list.items.find(i => i.id === id); if (item) return { list, item }; } return null; }

  #column(list) { return this.columns.find(c => c.lists.includes(list)); }

  /** To the right of `beside`, or at the end. */
  open({ name, beside }) {
    if (this.lists.length >= LISTS) return null;
    const list = { id: crypto.randomUUID(), name: words(name, NAME), items: [] }, at = this.columns.indexOf(this.#column(this.list(beside)));
    this.columns.splice(at < 0 ? this.columns.length : at + 1, 0, { id: crypto.randomUUID(), lists: [list] });
    return list;
  }
  /** Minimizes it, or brings it back where it was. */
  fold(id, on) {
    const list = this.list(id);
    if (list && on) list.away = true; else if (list) delete list.away;
    return list;
  }
  /** To a side of another one, or in exchange for it. Going to a side also brings it back if it was minimized. */
  place(id, by, side) {
    const columns = arrange(this.columns, id, by, side, () => crypto.randomUUID()), list = this.list(id);
    if (!columns) return null;
    this.columns = columns;
    if (side !== "swap") delete list.away;
    return list;
  }
  rename(id, name) { const list = this.list(id); return list && Object.assign(list, { name: words(name, NAME) }); }
  close(id) {
    const list = this.list(id);
    for (const c of this.columns) c.lists = c.lists.filter(l => l !== list);
    this.columns = this.columns.filter(c => c.lists.length);
    return list;
  }

  /** With no list yet, it makes the first one. */
  add(id, text, now = Date.now()) {
    const said = words(text, LONG), list = said && (id ? this.list(id) : this.lists[0] ?? this.open({}));
    if (!list || list.items.length >= ITEMS) return null;
    const item = { id: crypto.randomUUID(), text: said, at: now, done: null };
    list.items.push(item);
    return item;
  }
  edit(id, text) { const found = this.#item(id), said = words(text, LONG); return found && said ? Object.assign(found.item, { text: said }) : null; }
  tick(id, on, now = Date.now()) { const found = this.#item(id); return found && Object.assign(found.item, { done: on ? now : null }); }
  drop(id) { const found = this.#item(id); if (found) found.list.items = found.list.items.filter(i => i !== found.item); return found; }
  /** To another list, or to another place in the same one: before `before`, or at the end. */
  move(id, to, before) {
    const found = this.#item(id), list = this.list(to);
    if (!found || !list || id === before) return null;
    this.drop(id);
    const at = list.items.findIndex(i => i.id === before);
    list.items.splice(at < 0 ? list.items.length : at, 0, found.item);
    return found.item;
  }
  /** Takes away the ones that are done. */
  clear(id) { const list = this.list(id); if (list) list.items = list.items.filter(i => !i.done); return list; }
}
