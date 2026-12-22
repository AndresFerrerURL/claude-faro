import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LANGS, t } from "../web/i18n.js";

const mac = process.platform === "darwin";

/** Runs a program without going through a shell. Returns "" if it fails. */
function run(file, args, input) {
  return new Promise(resolve => {
    const child = execFile(file, args, { timeout: 5000 }, (error, out) => resolve(error ? "" : out));
    child.on("error", () => resolve(""));
    if (input != null) child.stdin.on("error", () => {}).end(input);
  });
}

export function openURL(url) {
  const [file, args] = mac ? ["open", [url]] : process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  spawn(file, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

const media = /\.(png|jpe?g|gif|webp|svg|heic|pdf|mp4|mov|webm|mp3|wav|m4a)$/i;
/** Opens a file to look at it, never to run it: media in its usual app, the rest in VS Code or, without it, the default text editor. */
export async function openFile(file) {
  const launch = (command, args) => new Promise(resolve => execFile(command, args, { timeout: 10_000 }, error => resolve(!error)));
  if (mac) return media.test(file) ? launch("open", [file]) : await launch("open", ["-a", "Visual Studio Code", file]) || launch("open", ["-t", file]);
  if (process.platform === "win32") return await launch("cmd", ["/c", "code", file]) || launch("notepad", [file]);
  return await launch("code", [file]) || launch("xdg-open", [media.test(file) ? file : path.dirname(file)]);
}

/** System notification, for when no Faro window is open. */
export function systemNotice(title, body) {
  if (mac) run("osascript", ["-e", "on run argv", "-e", "display notification (item 2 of argv) with title (item 1 of argv)", "-e", "end run", title, body]);
  else if (process.platform === "linux") run("notify-send", ["--app-name=Faro", "--", title, body]);
}

/**
 * The network you are on and your address in it. The signature includes the router's physical address: many networks
 * use 192.168.1.1, and that tells yours apart. For now, macOS only.
 */
export async function currentPlace() {
  if (!mac) return null;
  const list = await run("scutil", [], "show State:/Network/Global/IPv4\nlist State:/Network/Service/.*/IPv4\n");
  const main = list.match(/PrimaryService : (\S+)/)?.[1], keys = [...list.matchAll(/= (State:\/Network\/Service\/(\S+)\/IPv4)/g)];
  // With a VPN the main connection is not the Wi-Fi: look for the first one that is on your network.
  keys.sort((a, b) => (b[2] === main) - (a[2] === main));
  for (const [, key] of keys) {
    const service = await run("scutil", [], `show ${key}\n`);
    const address = service.match(/ Addresses : <array> \{\s*0 : ([\d.]+)/)?.[1], network = service.match(/ NetworkSignature : (.+)/)?.[1];
    if (/ InterfaceName : en\d/.test(service) && address && network?.includes("RouterHardwareAddress")) return { address, network };
  }
  return null;
}

/** The language of the system, if Faro speaks it. */
export function systemLang(env = process.env) {
  const code = (env.LC_ALL || env.LC_MESSAGES || env.LANG || Intl.DateTimeFormat().resolvedOptions().locale).slice(0, 2).toLowerCase();
  return Object.hasOwn(LANGS, code) ? code : "en";
}

export async function localName() {
  const name = mac ? (await run("scutil", ["--get", "LocalHostName"])).trim() : os.hostname().split(".")[0];
  return name ? `${name}.local` : null;
}

/** The `node` on your PATH, which survives updates; the one in `process.execPath` has the version in its path. */
export function stableNode() {
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    const file = path.join(dir, "node");
    try { if (dir && fs.realpathSync(file) === fs.realpathSync(process.execPath)) return file; } catch {}
  }
  return process.execPath;
}

/** Starts the central at login, with a macOS agent. */
export class Autostart {
  constructor(script, folder = path.join(os.homedir(), "Library", "LaunchAgents")) {
    this.supported = mac;
    this.file = path.join(folder, "local.faro.plist");
    const xml = s => s.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
    this.content = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>local.faro</string>
  <key>ProgramArguments</key><array><string>${xml(stableNode())}</string><string>${xml(script)}</string><string>serve</string></array>
  <key>RunAtLoad</key><true/>
</dict></plist>
`;
  }
  get on() { return this.supported && fs.existsSync(this.file); }
  set(on) {
    if (!this.supported) throw new Error(t("Only works on macOS for now"));
    if (!on) return fs.rmSync(this.file, { force: true });
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, this.content);
  }
}
