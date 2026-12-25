import fs from "node:fs";
import path from "node:path";

const TYPES = { ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".ogg": "audio/ogg" };

/** Your own sounds: files in Faro's data folder named after what they are for, like `done.mp3`. What is not there, Faro makes up. */
export class Sounds {
  constructor(data) { this.folder = path.join(data, "sounds"); }
  get #files() {
    try { return new Map(fs.readdirSync(this.folder).filter(f => TYPES[path.extname(f)] && /^[a-zA-Z]{1,20}$/.test(path.parse(f).name)).map(f => [path.parse(f).name, f])); } catch { return new Map(); }
  }
  get names() { return [...this.#files.keys()].sort(); }
  /** By name only: a path never comes from outside. */
  read(name) {
    const file = this.#files.get(name);
    try { return file ? { type: TYPES[path.extname(file)], body: fs.readFileSync(path.join(this.folder, file)) } : null; } catch { return null; }
  }
}
