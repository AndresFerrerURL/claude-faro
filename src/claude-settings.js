import fs from "node:fs";
import path from "node:path";
import { t } from "../web/i18n.js";
import { stableNode } from "./system.js";

const EVENT = "PermissionRequest";
const isObject = v => v !== null && typeof v === "object" && !Array.isArray(v);
const quote = s => `'${s.replaceAll("'", "'\\''")}'`;
const mine = hook => typeof hook?.command === "string" && /faro\.js' (bridge|puente)/.test(hook.command);

/** In one go, with the permissions it had. If the file is a link, it writes to the real one. */
export function writeSafely(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const real = fs.existsSync(file) ? fs.realpathSync(file) : file, mode = fs.existsSync(real) ? fs.statSync(real).mode & 0o777 : 0o600;
  const temporary = `${real}.faro-${process.pid}`;
  fs.writeFileSync(temporary, text, { mode });
  fs.renameSync(temporary, real);
}

/** Adds Faro's bridge to the Claude Code settings and removes it, touching nothing else. */
export class ClaudeSettings {
  constructor(folder, script, node = stableNode()) {
    this.file = path.join(folder, "settings.json");
    this.entry = { hooks: [{ type: "command", command: `f=${quote(script)}; if [ -f "$f" ]; then exec ${quote(node)} ${quote(script)} bridge; fi`, timeout: 86400 }] };
  }

  /** What gets added, to show it beforehand. */
  get preview() { return JSON.stringify({ hooks: { [EVENT]: [this.entry] } }, null, 2); }

  get installed() {
    try { return !!this.#read().hooks?.[EVENT]?.some?.(g => g?.hooks?.some?.(h => h.command === this.entry.hooks[0].command)); } catch { return false; }
  }

  install() {
    const all = this.#without();
    all.hooks ??= {};
    all.hooks[EVENT] = [...(all.hooks[EVENT] ?? []), this.entry];
    this.#write(all);
  }
  uninstall() { if (JSON.stringify(this.#read()) !== JSON.stringify(this.#without())) this.#write(this.#without()); }

  /** The settings without anything from Faro. A group left empty goes away. */
  #without() {
    const all = this.#read(), groups = all.hooks?.[EVENT];
    if (!groups) return all;
    all.hooks[EVENT] = groups.flatMap(group => {
      if (!Array.isArray(group?.hooks) || !group.hooks.some(mine)) return [group];
      const others = group.hooks.filter(h => !mine(h));
      return others.length ? [{ ...group, hooks: others }] : [];
    });
    if (!all.hooks[EVENT].length) delete all.hooks[EVENT];
    if (!Object.keys(all.hooks).length) delete all.hooks;
    return all;
  }

  #read() {
    if (!fs.existsSync(this.file)) return {};
    const text = fs.readFileSync(this.file, "utf8");
    if (!text.trim()) return {};
    let all;
    try { all = JSON.parse(text); } catch {}
    const hooks = all?.hooks;
    if (!isObject(all) || (hooks !== undefined && !isObject(hooks)) || (hooks?.[EVENT] !== undefined && !Array.isArray(hooks[EVENT]))) {
      throw new Error(t("Your settings.json could not be read, so Faro left it alone. Check it and try again."));
    }
    return all;
  }

  /** In the same format Claude Code uses. */
  #write(all) { writeSafely(this.file, JSON.stringify(all, null, 2) + "\n"); }
}
