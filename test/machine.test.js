import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { Central } from "../src/central.js";
import { Machine, millis, processes, program, usedByMac } from "../src/machine.js";
import { sandbox } from "./helpers.js";

const MB = 2 ** 20, START = 1_800_000_000_000;
const proc = (pid, ppid, time, memory, file) => ({ pid, ppid, time, memory: memory * MB, file });
/** A computer with two cores where time only passes when you say so. */
function computer(...list) {
  const it = { list, all: 0, busy: 0, reads: 0, pass(ms, busy = 0) { it.all += ms * 2; it.busy += busy; }, read: async () => { it.reads++; return { cores: 2, all: it.all, busy: it.busy, memory: { total: 8192 * MB, used: 4096 * MB, state: "fine" }, processes: it.list.map(p => ({ ...p })) }; } };
  return it;
}
const chats = [{ id: "a", pid: 10 }, { id: "b", pid: 20 }];
const table = view => Object.fromEntries(view.who.map(w => [w.id, [w.cpu, Math.round(w.memory / MB), w.count]]));

test("reads what the system says about each process", () => {
  assert.deepEqual(["0:00.05", "123:04.50", "01:02:03", "2-01:00:00", "nothing"].map(millis), [50, 7384500, 3723000, 176400000, 0]);
  const list = processes("  12     1 0:01.00  2048 /Applications/My App.app/Contents/MacOS/My App\n 13 12 00:00:02 10 node\nrubbish\n");
  assert.deepEqual(list, [{ pid: 12, ppid: 1, time: 1000, memory: 2 * MB, file: "/Applications/My App.app/Contents/MacOS/My App" }, { pid: 13, ppid: 12, time: 2000, memory: 10240, file: "node" }]);
  assert.deepEqual(["/a/Google Chrome Helper (Renderer)", "/a/Google Chrome", "node", "(ps)"].map(program), ["Google Chrome", "Google Chrome", "node", "(ps)"]);
  const text = "Mach Virtual Memory Statistics: (page size of 4096 bytes)\nPages wired down:   100.\nPages purgeable:   10.\nAnonymous pages:   200.\nPages occupied by compressor:   50.\n";
  assert.equal(usedByMac(text), 340 * 4096);
  assert.equal(usedByMac(""), null);
});
test("each chat carries what it has started, and nobody counts twice", async t => {
  const c = computer(proc(1, 0, 0, 1, "launchd"), proc(5, 1, 0, 300, "/Applications/Claude.app/Contents/MacOS/Claude"), proc(6, 5, 0, 1, "disclaimer"), proc(10, 6, 0, 100, "claude"), proc(12, 11, 0, 400, "node"), proc(11, 10, 0, 1, "zsh"),
    proc(20, 12, 0, 100, "claude"), proc(30, 1, 0, 50, "node"), proc(40, 1, 0, 900, "Safari"));
  const m = new Machine(sandbox(t).paths.data, { read: c.read, self: 30, supported: true });
  assert.equal((await m.now(chats, START)).cpu, null, "with a single reading there is nothing to compare");
  c.pass(10_000, 9000);
  for (const [pid, ms] of [[12, 5000], [20, 1000], [5, 200], [40, 2000]]) c.list.find(p => p.pid === pid).time += ms;
  // Born since the last time: all it has spent is new.
  c.list.push(proc(13, 11, 1000, 20, "git"));
  const view = await m.now(chats, START + 10_000);
  assert.deepEqual(table(view), { app: [.01, 301, 2], a: [.3, 521, 4], faro: [0, 50, 1], b: [.05, 100, 1] });
  assert.equal(view.cpu, .45);
  assert.deepEqual(view.who.find(w => w.id === "a").parts.slice(0, 2).map(p => [p.name, p.cpu]), [["node", .25], ["git", .05]]);
});
test("what a chat leaves running on its own is still its own, until the chat closes", async t => {
  const c = computer(proc(10, 1, 0, 100, "claude"), proc(11, 10, 0, 1, "zsh"), proc(12, 11, 0, 400, "node"), proc(13, 12, 0, 10, "esbuild")), m = new Machine(sandbox(t).paths.data, { read: c.read, self: 0, supported: true });
  await m.now(chats, START);
  c.pass(5000);
  c.list = [c.list[0], c.list[3], { ...c.list[2], ppid: 1 }, proc(50, 1, 0, 5, "node")];
  assert.equal(table(await m.now(chats, START + 5000)).a[2], 3);
  c.pass(5000);
  // Another process that is given the same number is somebody else's.
  c.list[2] = proc(12, 1, 0, 400, "Music");
  assert.equal(table(await m.now(chats, START + 10_000)).a[2], 1);
  c.pass(5000);
  assert.deepEqual((await m.now([], START + 15_000)).who, []);
});
test("keeps the last day, minute by minute, and shows it in pieces of five", async t => {
  const { paths } = sandbox(t), c = computer(proc(10, 1, 0, 1024, "claude"), proc(40, 1, 0, 1, "Safari")), m = new Machine(paths.data, { read: c.read, self: 0, supported: true }), begin = Math.ceil(START / 300_000) * 300_000;
  for (let i = 0; i <= 12; i++) { await m.minute(chats, begin + i * 60_000 - 1000); c.pass(60_000, 60_000); c.list[0].time += i < 6 ? 0 : 24_000; }
  assert.equal(m.day.length, 12);
  const { day } = await m.now(chats, begin + 13 * 60_000);
  assert.deepEqual(day.map(([at, all, mine, ...rest]) => [(at - begin) / 60_000, all, ...rest]), [[0, .5, .5, .125, null], [5, .5, .5, .125, "a"], [10, .5, .5, .125, "a"]]);
  assert.deepEqual([day[0][2], day[2][2]], [0, .2]);
  m.save();
  assert.equal(fs.statSync(m.file).mode & 0o777, 0o600);
  assert.equal(new Machine(paths.data).day.length, 12);
  await m.minute(chats, begin + 26 * 3600_000);
  assert.equal(m.day.length, 1, "what is older than a day goes");
});
test("several windows share a reading, and a system it cannot read is left out", async t => {
  const { paths } = sandbox(t), c = computer(proc(10, 1, 0, 1, "claude")), m = new Machine(paths.data, { read: c.read, supported: true });
  await Promise.all([m.now(chats, START), m.now(chats, START), m.now(chats, START + 1000)]);
  assert.equal(c.reads, 1);
  assert.deepEqual(await new Machine(paths.data, { read: async () => { throw new Error(); }, supported: true }).now(chats), { supported: false });
  assert.deepEqual(await new Machine(paths.data, { supported: false }).now(chats), { supported: false });
});
test("the page gets names, never paths, and only with the key", async t => {
  const s = sandbox(t);
  s.session({ status: "busy" });
  s.live({ status: "busy", pid: process.pid });
  const c = computer(proc(process.pid, 1, 0, 100, "claude"), proc(2, process.pid, 0, 100, "/Users/someone/secret/tool")), machine = new Machine(s.paths.data, { read: c.read, self: 0, supported: true });
  const central = await new Central({ paths: s.paths, script: "/x", port: 0, phonePort: 0, place: async () => null, open: () => {}, notice: () => {}, plan: { data: { state: "loading", limits: [], at: 0 }, refresh: async () => false }, autostart: { supported: false }, machine }).start();
  t.after(() => central.stop());
  const url = `http://127.0.0.1:${central.port}/api/machine`;
  assert.equal((await fetch(url)).status, 401);
  const text = await (await fetch(url, { headers: { "x-faro-key": central.config.data.key } })).text(), view = JSON.parse(text);
  assert.deepEqual(view.names, { local_1: { title: "Web", project: central.book.project("local_1") } });
  assert.equal(view.who[0].count, 2);
  assert.ok(!text.includes("secret"));
});
