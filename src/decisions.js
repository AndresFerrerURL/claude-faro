import { every } from "../web/i18n.js";
import { clean } from "./text.js";

const MAX = 30;
const any = text => every(text).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
const HEAD = new RegExp(`^[\\s#*_]*(?:${any("To decide")})[\\s:*_]*(${any("nothing")})?[\\s.*_]*$`, "iu");
const NOTHING = new RegExp(`^(?:${any("nothing")})\\.?$`, "iu");
const BLOCKS = new RegExp(`(?:^|\\s)(?:${any("Blocks")}):\\s*(.+)$`, "iu");
const cut = (s, max) => s.length > max ? s.slice(0, max).trimEnd() + "…" : s;

/**
 * The “To decide” list of a message, in any of Faro's languages. Null if it has none; empty if it says nothing is left.
 * Inside a code block it is an example, not a list.
 */
export function decisions(message) {
  let list = null, open = false, fenced = false;
  for (const line of message.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; open = false; continue; }
    if (fenced) continue;
    const head = line.match(HEAD);
    if (head) { open = !head[1]; list = open ? null : []; continue; }
    if (!open || !line.trim()) continue;
    const item = line.match(/^(\s*)(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (item && (!list || item[1].length < 2)) (list ??= []).push(item[2]);
    else if (list && /^\s/.test(line)) list[list.length - 1] += ` ${item?.[2] ?? line.trim()}`;
    else open = false;
  }
  return list && list.map(clean).filter(s => s && !NOTHING.test(s)).slice(0, MAX).map(parts);
}

/** “Question? Advice. Blocks: what.” → its three parts. */
function parts(line) {
  const held = line.match(BLOCKS), rest = held ? line.slice(0, held.index).trim() : line, end = rest.match(/\?(?=\s|$)|[.:](?=\s)/);
  const blocks = held?.[1].replace(/\.$/, "") ?? null, at = end ? end.index + (end[0] === "?" ? 1 : 0) : rest.length;
  return { text: cut(rest.slice(0, at), 240), note: cut(rest.slice(at).replace(/^[.:\s]+/, ""), 320) || null, blocks: blocks && !NOTHING.test(blocks) ? cut(blocks, 160) : null };
}
