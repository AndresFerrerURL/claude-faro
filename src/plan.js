import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const EVERY = 5 * 60_000, WAITING = 60_000;

/** The `claude` command. When the system starts Faro it does not inherit your PATH, so the usual places are checked too. */
function findClaude() {
  const folders = [...(process.env.PATH ?? "").split(path.delimiter), path.join(os.homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"];
  return folders.filter(Boolean).map(f => path.join(f, "claude")).find(f => { try { fs.accessSync(f, fs.constants.X_OK); return true; } catch { return false; } }) ?? null;
}
/** Without what a Claude session leaves in the environment, in case Faro was started from one. */
const clean = env => Object.fromEntries(Object.entries(env).filter(([k]) => k === "CLAUDE_CONFIG_DIR" || !/^(CLAUDE|ANTHROPIC|USE_\w+_OAUTH$)/.test(k)));

/** The limits in the answer to `/usage`, as percent used like Claude counts them, or null if there are none. */
export function limits(output) {
  for (const line of output.split("\n")) {
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    const list = row?.usage_report?.rate_limits?.limits;
    if (Array.isArray(list)) return list.filter(l => Number.isFinite(l?.percent)).map(l => ({
      kind: String(l.kind), only: l.scope?.model?.display_name ?? l.scope?.surface?.display_name ?? null, used: Math.min(100, Math.max(0, Math.round(l.percent))), resets: Date.parse(l.resets_at) || null, low: l.percent >= 80 || (!!l.severity && l.severity !== "normal")
    }));
  }
  return null;
}

/**
 * Plan limits. It asks the official command with `/usage`, which spends no tokens:
 * Faro never reads your credentials nor talks to Anthropic.
 */
export class Plan {
  #next = 0;
  #busy = false;

  constructor(paths, find = findClaude) {
    this.folder = path.join(paths.data, "usage");
    this.find = find;
    this.data = { state: "loading", limits: [], at: 0 };
  }

  /** Asks if it is time to. Returns whether anything changed. */
  async refresh(now = Date.now()) {
    if (this.#busy || now < this.#next) return false;
    this.#busy = true;
    try {
      const before = JSON.stringify(this.data);
      this.data = await this.#ask(now);
      this.#next = now + (this.data.state === "ok" ? EVERY : WAITING);
      return JSON.stringify(this.data) !== before;
    } finally { this.#busy = false; }
  }

  async #ask(now) {
    const claude = this.find();
    if (!claude) return { state: "missing", limits: [], at: 0 };
    fs.mkdirSync(this.folder, { recursive: true });
    const run = args => new Promise(resolve => {
      const child = execFile(claude, args, { cwd: this.folder, env: clean(process.env), timeout: 30_000, maxBuffer: 5_000_000 }, (error, out) => resolve(out ?? ""));
      child.stdin?.end();
    });
    // No extensions, settings or tools: just the question.
    const found = limits(await run(["-p", "/usage", "--output-format", "stream-json", "--verbose", "--no-session-persistence", "--strict-mcp-config", "--setting-sources", "", "--tools", ""]));
    if (found?.length) return { state: "ok", limits: found, at: now };
    let signed = {};
    try { signed = JSON.parse(await run(["auth", "status"])) ?? {}; } catch {}
    // With a bare token, like the one from `claude setup-token`, you can work but not see the limits.
    if (signed.loggedIn === false || signed.authMethod === "oauth_token") return { state: "login", limits: [], at: 0 };
    // A single failure does not wipe what was last known.
    return this.data.state === "ok" ? this.data : { state: "none", limits: [], at: 0 };
  }
}
