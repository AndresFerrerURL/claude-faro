import os from "node:os";
import path from "node:path";

export const GENERAL = "General";
/** Folders that only hold projects: the useful name is the one inside. */
const containers = new Set(["Documents", "Desktop", "Downloads", "StudioProjects", "Developer", "Projects", "Code", "dev", "src"]);

export function projectName(cwd, home = os.homedir()) {
  if (!cwd?.startsWith(home + path.sep)) return null;
  const first = cwd.slice(home.length + 1).split(path.sep).filter(Boolean).find(p => !containers.has(p));
  if (!first || first.startsWith(".") || first === "Library") return null;
  return first[0].toUpperCase() + first.slice(1);
}

/** Which session goes in which project, and in what order they show. */
export class ProjectBook {
  constructor({ assigned = {}, order = [], renamed = {} } = {}) {
    this.assigned = { ...assigned };
    this.order = [...order];
    this.renamed = { ...renamed };
  }

  /** Places new sessions. What already has a place never moves. */
  place(cards) {
    for (const card of cards) {
      if (!Object.hasOwn(this.assigned, card.id) && card.place) this.assigned[card.id] = Object.hasOwn(this.renamed, card.place) ? this.renamed[card.place] : card.place;
      this.#add(this.project(card.id));
    }
  }
  project(id) { return Object.hasOwn(this.assigned, id) ? this.assigned[id] : GENERAL; }

  move(id, name) {
    this.assigned[id] = name;
    this.#add(name);
  }
  rename(old, name) {
    if (!name || name === old || old === GENERAL) return;
    for (const table of [this.assigned, this.renamed]) for (const key in table) if (table[key] === old) table[key] = name;
    this.renamed[old] = name;
    const i = this.order.indexOf(old);
    if (this.order.includes(name)) this.order = this.order.filter(n => n !== old);
    else if (i >= 0) this.order[i] = name;
  }
  /** Columns in a fixed order and, inside, by age: nothing changes place when its state changes. */
  columns(cards) {
    return [...this.order.filter(n => n !== GENERAL), GENERAL]
      .map(name => ({ name, cards: cards.filter(c => this.project(c.id) === name).sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1)) }))
      .filter(column => column.cards.length);
  }
  #add(name) { if (!this.order.includes(name)) this.order.push(name); }
}
