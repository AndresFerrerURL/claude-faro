import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const passing = /^(\/private)?\/(tmp|var\/folders)\/|\/(node_modules|\.git)\//;

/**
 * Files changed by a command. The transcript does not say, so it is worked out without guessing:
 * they have to be named in the command and have been saved while it was running.
 */
export function touched(command, cwd, from, to) {
  const absolute = (p, base) => path.resolve(base, p.replace(/^["']|["']$/g, "").replace(/^~(?=\/|$)/, os.homedir()));
  const folders = [cwd];
  for (const [, folder] of command.matchAll(/\bcd\s+("[^"]+"|'[^']+'|[^\s;&|]+)/g)) folders.push(absolute(folder, folders.at(-1)));
  const names = [...new Set(command.match(/[\w@.~/+-]*\w\.[a-z]\w{0,9}\b/gi) ?? [])].slice(0, 80);
  return [...new Set(names.flatMap(n => folders.map(f => absolute(n, f))))].filter(file => {
    if (passing.test(file)) return false;
    try { const s = fs.statSync(file); return s.isFile() && s.mtimeMs >= from && s.mtimeMs <= to + 500; } catch { return false; }
  });
}
