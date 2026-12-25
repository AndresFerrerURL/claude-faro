import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { t } from "../web/i18n.js";

export const newKey = () => crypto.randomBytes(24).toString("base64url");
export const sameKey = (a, b) => {
  const x = Buffer.from(String(a ?? "")), y = Buffer.from(String(b ?? ""));
  return y.length >= 32 && x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Faro's settings, in a single file only your user can read. */
export class Config {
  constructor(file) {
    this.file = file;
    let saved = {};
    if (fs.existsSync(file)) {
      try { saved = JSON.parse(fs.readFileSync(file, "utf8")); } catch { throw new Error(t("{0} could not be read. Fix it, or delete it to start over.", file)); }
    }
    this.data = { key: newKey(), lang: null, ready: false, projects: {}, hidden: {}, parked: {}, removed: {}, decisions: {}, settled: {}, replied: {}, solo: {}, todo: [], news: null, prefs: {}, ...saved, mobile: { on: false, key: newKey(), networks: [], ip: false, ...saved.mobile } };
    this.save();
  }
  save() {
    const text = JSON.stringify(this.data, null, 2) + "\n";
    if (text === this.last) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(`${this.file}.nuevo`, text, { mode: 0o600 });
    fs.renameSync(`${this.file}.nuevo`, this.file);
    this.last = text;
  }
}
