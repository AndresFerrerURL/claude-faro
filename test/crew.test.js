import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { link } from "../src/crew.js";
import { Sounds } from "../src/sounds.js";
import { audible, changes } from "../web/events.js";
import { sandbox } from "./helpers.js";

const card = (id, more = {}) => ({ id, title: id, state: "work", recent: false, doing: "run", now: null, stamp: 1, errors: 0, acts: 0, agents: [], spans: [], sent: [], boss: null, waits: true, called: null, last: 1, since: 2, need: null, replies: [], decisions: [], ...more });
const board = (...cards) => ({ projects: [{ cards }] }), kinds = events => events.map(e => e.kind);

/** Two chats: the first one starts the second. */
function pair(s, parent = {}) {
  const base = { cwd: "/x/web", lastActivityAt: s.now - 50_000, lastFocusedAt: s.now - 1e6, lastTurnEdgeAt: s.now - 50_000 };
  fs.writeFileSync(`${s.root}/desk/a/b/local_2.json`, JSON.stringify({ sessionId: "local_2", cliSessionId: "two", title: "Pages", ...base, spawnedFrom: { sessionId: "local_1", sideSession: true, wakeParent: true, name: "pages", ...parent } }));
  fs.writeFileSync(`${s.root}/claude/projects/p/two.jsonl`, JSON.stringify(s.human("do the pages")) + "\n");
  fs.writeFileSync(`${s.root}/claude/sessions/8.json`, JSON.stringify({ pid: 8, sessionId: "two", hostSessionId: "local_2", entrypoint: "claude-desktop", status: "busy", statusUpdatedAt: s.now - 50_000, startedAt: s.now - 5e6 }));
  return () => Object.fromEntries(s.reader().board({ now: s.now }).map(c => [c.id, c]));
}

test("a chat waiting for the ones it started has not finished", t => {
  const s = sandbox(t);
  s.session({ status: "idle" });
  s.log([s.human("start it"), s.end(-60)]);
  const cards = pair(s)();
  assert.equal(cards.local_2.boss, "local_1");
  assert.equal(cards.local_2.state, "work");
  assert.deepEqual([cards.local_1.state, cards.local_1.doing, cards.local_1.now], ["work", "team", "Waiting for the chat it started"]);
});
test("a copy of a chat is not something it started, and a proposal nobody waits for holds nothing up", t => {
  const s = sandbox(t);
  s.session({ status: "idle" });
  s.log([s.human("start it"), s.end(-60)]);
  const copy = pair(s, { userFork: true })();
  assert.equal(copy.local_2.boss, null);
  assert.notEqual(copy.local_1.state, "work");
  const loose = pair(s, { wakeParent: undefined })();
  assert.equal(loose.local_2.boss, "local_1");
  assert.notEqual(loose.local_1.state, "work");
});
test("who writes to whom comes from the transcript, once per message", t => {
  const s = sandbox(t), write = s.use("SendMessage", { to: "local_2", message: "hi" }, { at: -70 }), { timestamp, ...again } = write;
  s.session({ status: "busy" });
  s.log([s.human("start it"), write, again, s.use("mcp__ccd_session_mgmt__send_message", { session_id: "local_2", message: "more" }, { id: "t2", at: -60 }), s.use("SendMessage", { to: "nobody", message: "lost" }, { id: "t3", at: -50 })]);
  const { sent } = pair(s)().local_1;
  assert.deepEqual(sent.map(m => m[0]), ["local_2", "local_2"]);
  assert.ok(sent[0][1] < sent[1][1]);
});
test("the count of an orchestrator, and names, loops and missing chats", () => {
  const [boss, , , c] = link([card("a", { state: "done" }), card("b", { boss: "a" }), card("c", { boss: "a", state: "done", called: "third" }), card("d", { boss: "a", state: "need", sent: [["third", 5], ["d", 6]] })]);
  assert.equal(boss.now, "Coordinating 3 chats, 1 finished");
  assert.deepEqual(c.sent, [["c", 5]]);
  assert.ok(!("called" in boss) && !("waits" in boss));
  // The one in the middle waits too, and so does the one above it.
  assert.deepEqual(link([card("a", { state: "done" }), card("b", { boss: "a", state: "done" }), card("c", { boss: "b" })]).map(x => x.state), ["work", "work", "work"]);
  assert.ok(link([card("a", { boss: "b" }), card("b", { boss: "a" })]).some(x => x.boss === null));
  assert.equal(link([card("a", { boss: "gone" })])[0].boss, null);
  assert.equal(link([card("a", { state: "need" }), card("b", { boss: "a" })])[0].state, "need");
});
test("if you only talk to the chat in charge, what the others ask or finish goes to it", () => {
  const now = 1e9, ask = { kind: "followUp", text: "Which server?" }, solo = { a: true };
  const team = (more, boss = {}) => [card("a", { state: "done", last: now - 600_000, ...boss }), card("b", { boss: "a", since: now - 5000, ...more }), card("c", { boss: "a", state: "done", since: now - 400_000, decisions: [{ text: "x" }] })];
  let [a, b, c] = link(team({ state: "need", need: ask }), { now });
  assert.deepEqual([a.state, b.state, c.state, c.decisions.length], ["work", "need", "done", 1]);
  [a, b, c] = link(team({ state: "need", need: ask }), { now, solo });
  assert.deepEqual([b.state, b.doing, b.need, b.asks, b.now, b.holder], ["hold", "hold", null, "Which server?", "Which server?", "a"]);
  // The same if Claude says that this one does not wake up the one in charge.
  assert.equal(link(team({ state: "need", need: ask, waits: false }), { now, solo })[1].state, "hold");
  assert.equal(link(team({ state: "need", need: ask, waits: false }), { now })[1].state, "need");
  assert.deepEqual([c.state, c.recent, c.decisions], ["idle", true, []]);
  // They have just finished: Claude is about to wake it up.
  assert.deepEqual([a.state, a.now], ["work", "Picking up what its chats bring"]);
  // While others go on, it says there is a question waiting for it.
  assert.equal(link([...team({ state: "need", need: ask }), card("d", { boss: "a" })], { now, solo })[0].now, "Coordinating 3 chats, 1 finished, 1 with a question");
  // Nobody picked it up: it claims you from the chat you do talk to, until you mark it as seen.
  const late = { state: "need", need: ask, since: now - 200_000 };
  [a] = link(team(late), { now, solo });
  assert.deepEqual([a.state, a.need.text], ["need", "“b” asks it: Which server?"]);
  assert.equal(link(team(late), { now, solo, hidden: { a: a.stamp } })[0].state, "idle");
  // It did something afterwards: it already knows.
  assert.equal(link(team(late, { last: now - 1000 }), { now, solo })[0].state, "done");
  // Permissions and questions that hold a chat up can only be answered by you.
  for (const kind of ["permission", "question"]) assert.equal(link(team({ state: "need", need: { kind, text: "?" } }), { now, solo })[1].state, "need");
  // It also reaches the chats started by its chats.
  assert.equal(link([card("a"), card("b", { boss: "a" }), card("c", { boss: "b", state: "need", need: ask })], { now, solo })[2].state, "hold");
  // The one in the middle passes it on, and it still does not claim you: the one above does.
  const chain = link([card("a", { state: "done", last: now - 600_000 }), card("b", { boss: "a", state: "done", last: now - 500_000, since: now - 500_000 }), card("c", { boss: "b", ...late })], { now, solo });
  assert.deepEqual(chain.map(x => x.state), ["need", "hold", "hold"]);
  assert.match(chain[1].now, /^“c” asks it/);
});
test("what happens between two boards", () => {
  const agent = { id: "x", state: "running", acts: 0, doing: "run" }, before = board(card("a"), card("b", { boss: "a", agents: [agent] }));
  assert.deepEqual(changes(null, before), []);
  assert.deepEqual(changes(before, before), []);
  assert.deepEqual(changes(before, board(card("a", { sent: [["b", 9]] }), card("b", { boss: "a", agents: [agent] }))), [{ kind: "message", id: "a", to: "b" }]);
  assert.deepEqual(changes(before, board(card("a"), card("b", { boss: "a", state: "done", agents: [{ ...agent, state: "finished" }] }))), [{ kind: "message", id: "b", to: "a" }, { kind: "done", id: "b" }, { kind: "agentDone", id: "b/x" }]);
  assert.deepEqual(kinds(changes(before, board(card("a", { state: "need" }), card("b", { errors: 1, acts: 1, doing: "write", agents: [agent, { ...agent, id: "y" }] }), card("c")))), ["need", "error", "start", "launch", "write"]);
});
test("asking the chat in charge is a message to it, not an end", () => {
  assert.deepEqual(changes(board(card("a"), card("b", { boss: "a" })), board(card("a"), card("b", { boss: "a", state: "hold", doing: "hold" }))), [{ kind: "message", id: "b", to: "a" }]);
});
test("with a lot going on, small things are few and what needs you is always heard", () => {
  const many = [{ kind: "need", id: "a" }, ...Array.from({ length: 20 }, (_, i) => ({ kind: ["write", "run", "look"][i % 3], id: `s${i}` }))];
  assert.deepEqual(audible(many).map(e => e.id), ["a", "s0", "s1", "s2", "s3"]);
  // Of the same chat and its subagents, one at a time.
  assert.equal(audible([{ kind: "write", id: "a" }, { kind: "run", id: "a/x" }, { kind: "look", id: "a" }]).length, 1);
});
test("your own sounds are read by name, and nothing else is", t => {
  const { paths } = sandbox(t), sounds = new Sounds(paths.data);
  assert.deepEqual(sounds.names, []);
  fs.mkdirSync(`${paths.data}/sounds/originals`, { recursive: true });
  for (const f of ["done.mp3", "need.wav", "notes.txt", "with space.mp3"]) fs.writeFileSync(`${paths.data}/sounds/${f}`, f);
  assert.deepEqual(sounds.names, ["done", "need"]);
  assert.deepEqual([sounds.read("done").type, String(sounds.read("done").body)], ["audio/mpeg", "done.mp3"]);
  for (const name of ["notes", "originals", "../config", "done.mp3", "", "constructor"]) assert.equal(sounds.read(name), null, name);
});
