#!/usr/bin/env node
import { spawn } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { bridge } from "../src/bridge.js";
import { standardPaths } from "../src/paths.js";
import { systemLang } from "../src/system.js";
import { setLang, t } from "../web/i18n.js";

const paths = standardPaths(), script = realpathSync(process.argv[1]), command = process.argv[2] ?? "";
setLang(readLang() ?? systemLang());

function readLang() { try { return JSON.parse(readFileSync(paths.config, "utf8")).lang; } catch { return null; } }

/** Talks to the central if it is already running. */
async function ask(path, options = {}) {
  const { Config } = await import("../src/config.js"), { PORT } = await import("../src/central.js"), { data } = new Config(paths.config);
  const url = `http://127.0.0.1:${PORT}`;
  try {
    const r = await fetch(url + path, { ...options, headers: { "x-faro-key": data.key, "content-type": "application/json" }, signal: AbortSignal.timeout(2000) });
    return { ok: r.ok, taken: !r.ok, page: `${url}/#${data.key}` };
  } catch { return { ok: false, taken: false }; }
}

switch (command) {
  case "bridge":
    await bridge(paths);
    process.exit(0);
  case "serve": case "servir": {
    const { Central } = await import("../src/central.js");
    try {
      const central = await new Central({ paths, script }).start();
      console.log(t("Faro is running. Open it with: faro\nPort {0}, on this computer only.", central.port));
      for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { central.stop(); process.exit(0); });
    } catch (e) {
      if (e.code !== "EADDRINUSE") throw e;
      console.log(t("Faro was already running, or another app is using its port."));
    }
    break;
  }
  case "stop": case "parar":
    if (!(await ask("/api/act", { method: "POST", body: '{"type":"stop"}' })).ok) { console.log(t("Faro was not running.")); break; }
    // It answers before it closes: without waiting, a "faro" right after would see it alive and not start another.
    for (let i = 0; i < 40 && (await ask("/api/ping")).ok; i++) await new Promise(r => setTimeout(r, 50));
    console.log(t("Faro has stopped."));
    break;
  case "": {
    let state = await ask("/api/ping");
    if (!state.ok && !state.taken) {
      spawn(process.execPath, [script, "serve"], { detached: true, stdio: "ignore" }).unref();
      for (let i = 0; i < 40 && !state.ok; i++) { await new Promise(r => setTimeout(r, 250)); state = await ask("/api/ping"); }
    }
    if (!state.ok) { console.error(t("Faro could not start. Run “faro serve” to see why.")); process.exit(1); }
    const { openURL } = await import("../src/system.js");
    openURL(state.page);
    console.log(t("Opening Faro in your browser."));
    break;
  }
  default:
    console.log(t("faro         open Faro in your browser\nfaro serve   keep it running in this window\nfaro stop    stop it"));
}
