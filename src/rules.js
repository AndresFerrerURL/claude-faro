import fs from "node:fs";
import path from "node:path";
import { t } from "../web/i18n.js";
import { writeSafely } from "./claude-settings.js";

const START = "<!-- faro:start -->", END = "<!-- faro:end -->";
const BLOCK = new RegExp(`${START}[\\s\\S]*?${END}`), WITH_GAP = new RegExp(`\\n?${START}[\\s\\S]*?${END}\\n?`);

/** Asks every Claude session, in your CLAUDE.md, to list what is left for you to decide. Touches nothing else in it. */
export class Rules {
  constructor(folder) { this.file = path.join(folder, "CLAUDE.md"); }

  /** What gets added, to show it beforehand. `src/decisions.js` reads what comes out of it. */
  get preview() {
    return [START, t("## Decisions left (Faro)\n\nIf a turn ends with something only the user can decide, finish the message with this list, in this exact format and not inside a code block:\n\n{0}:\n- Short question? What you recommend. {1}: what cannot go on without it.\n\n- One line per decision, and only the user's own: what you can settle yourself, settle it.\n- Leave out “{1}:” if nothing is held up.\n- Repeat the whole list in every final message until they answer. When none is left, write “{0}: {2}” once.\n- If you have shared work out to other chats, do not repeat their decisions. If the user only wants to talk to you, tell those chats so and gather their decisions in your list.\n- If the chat that launched you says the user only talks to it, or you are a subagent, do not use the list or ask the user anything: leave your questions in your final message.", t("To decide"), t("Blocks"), t("nothing")), END].join("\n");
  }
  get installed() { return BLOCK.test(this.#read()); }

  install() {
    const text = this.#read();
    this.#write(BLOCK.test(text) ? text.replace(BLOCK, () => this.preview) : `${text}${text && "\n"}${this.preview}\n`);
  }
  uninstall() {
    const text = this.#read();
    if (!BLOCK.test(text)) return;
    const rest = text.replace(WITH_GAP, "");
    // If there was nothing else, the file was Faro's.
    if (!rest && !fs.lstatSync(this.file).isSymbolicLink()) fs.rmSync(this.file); else this.#write(rest);
  }

  #read() { return fs.existsSync(this.file) ? fs.readFileSync(this.file, "utf8") : ""; }
  #write(text) { if (text !== this.#read()) writeSafely(this.file, text); }
}
