import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { Central } from "../src/central.js";
import { letter } from "../web/answer.js";
import { decisions } from "../src/decisions.js";
import { Rules } from "../src/rules.js";
import { LANGS, setLang } from "../web/i18n.js";
import { WRAP, sandbox } from "./helpers.js";

const says = (s, text, at) => ({ ...s.end(at), message: { stop_reason: "end_turn", content: [{ type: "text", text }] } });
const texts = card => card.decisions.map(d => d.text);

test("a list is split into question, advice and what it holds up", () => {
  assert.deepEqual(decisions("All done.\n\n**To decide:**\n\n- Photon or our own server? I would go with `Photon`. Blocks: online play.\n- Analytics in v1.0? Better not.\n  They can wait. Blocks: nothing.\n2. Pick a name\n\nTell me when you can.\n- not this one"), [
    { text: "Photon or our own server?", note: "I would go with Photon.", blocks: "online play" },
    { text: "Analytics in v1.0?", note: "Better not. They can wait.", blocks: null },
    { text: "Pick a name", note: null, blocks: null }
  ]);
});
test("in any language, whatever Faro speaks", () => {
  assert.deepEqual(decisions("### Por decidir\n- ¿Lo publico? Sí. Bloquea: la entrega."), [{ text: "¿Lo publico?", note: "Sí.", blocks: "la entrega" }]);
  for (const text of ["Por decidir: nada", "**To decide:** nothing.", "To decide:\n- Nothing."]) assert.deepEqual(decisions(text), [], text);
});
test("what is not a list is left alone", () => {
  for (const text of ["Nothing to decide here", "I have to decide:\n- A?", "```text\nTo decide:\n- A?\n```", "To decide:\nlater", "To decide:"]) assert.equal(decisions(text), null, text);
});
test("what the rules ask for is what gets read", t => {
  t.after(() => setLang("en"));
  for (const lang of Object.keys(LANGS)) {
    setLang(lang);
    const rules = new Rules(sandbox(t).paths.claude).preview, [first] = decisions(rules);
    assert.ok(first.text.endsWith("?") && first.note && first.blocks, lang);
    assert.deepEqual(decisions(rules.match(/[“«]([^”»]+: \p{L}+)[”»]/u)[1]), [], lang);
  }
});
test("they stay through other messages until another list takes their place", t => {
  const s = sandbox(t), reader = s.reader(), read = () => texts(reader.board({ now: s.now })[0]);
  s.session({ status: "idle" });
  s.log([s.human("A"), s.use(WRAP, { recap: "Done." }), says(s, "To decide:\n- One?\n- Two?", -80), s.human("Something else", -70), says(s, "Here it is", -60)]);
  assert.deepEqual(read(), ["One?", "Two?"]);
  s.log([says(s, "To decide:\n- Two?", -50)], true);
  assert.deepEqual(read(), ["Two?"]);
  s.log([says(s, "To decide: nothing", -40)], true);
  assert.deepEqual(read(), []);
});
test("an old session keeps the ones it had", t => {
  const s = sandbox(t), left = [{ text: "One?", note: null, blocks: null }];
  s.session({ edge: -10 * 86400 });
  assert.deepEqual([s.card({ decisions: { local_1: left } }).decisions, s.card().decisions], [left, []]);
});
test("the rules leave the rest of CLAUDE.md as it was", t => {
  const s = sandbox(t), r = new Rules(s.paths.claude);
  r.uninstall();
  assert.equal(fs.existsSync(r.file), false);
  r.install();
  assert.equal(fs.readFileSync(r.file, "utf8"), r.preview + "\n");
  r.uninstall();
  assert.equal(fs.existsSync(r.file), false);
  for (const text of ["# Mine\n\nBe brief $& $1.\n", "no line at the end"]) {
    fs.writeFileSync(r.file, text, { mode: 0o640 });
    r.install();
    r.install();
    assert.ok(r.installed && fs.readFileSync(r.file, "utf8").startsWith(text));
    assert.equal(fs.readFileSync(r.file, "utf8").split("faro:start").length, 2);
    r.uninstall();
    assert.equal(fs.readFileSync(r.file, "utf8"), text);
    assert.equal(fs.statSync(r.file).mode & 0o777, 0o640);
  }
});

test("each one remembers when it came up and what you had asked, and answering it days later makes sense on its own", async t => {
  const s = sandbox(t), says = (text, at) => ({ type: "assistant", timestamp: new Date(s.now + at * 1000).toISOString(), message: { stop_reason: "end_turn", content: [{ type: "text", text }] } });
  s.session({ status: "idle" });
  s.log([s.human("Make the trailer", -9000), says("Done.\n\nTo decide:\n- Which cover goes first? The blue one. Blocks: the upload.", -8000),
    s.human("Now fix the sign-in", -7000), says("Fixed.\n\nTo decide:\n- Which cover goes first? The blue one. Blocks: the upload.\n- Drop the old form? Yes.", -6000), s.human("And the colours", -100)]);
  const [cover, form] = s.card().decisions;
  assert.deepEqual([cover.about, cover.at, cover.after], ["Make the trailer", s.now - 8000_000, 2]);
  assert.deepEqual([form.about, form.after], ["Now fix the sign-in", 1]);
  const text = letter([cover, form, { text: "Later?", note: null, blocks: null }], { [cover.text]: { pick: "yes", words: "but darker\nand bigger" }, [form.text]: { pick: "other", words: "Keep it until May" } }, s.now);
  assert.match(text, /2 h ago\)\. I have sent you 2 messages since\. I had just told you: “Make the trailer”/);
  assert.match(text, /1\. \*\*Which cover goes first\?\*\*\n {3}You recommended: The blue one\.?\n {3}It was holding up: the upload\n {3}My answer: Go with what you recommended\. but darker\n {3}and bigger/);
  assert.match(text, /2\. \*\*Drop the old form\?\*\*[\s\S]*My answer: Keep it until May/);
  assert.match(text, /keep them on your list:\n- Later\?/);
});
test("the ones you answer from Faro leave the list once you send them, not before", async t => {
  const s = sandbox(t), says = (text, at) => ({ type: "assistant", timestamp: new Date(s.now + at * 1000).toISOString(), message: { stop_reason: "end_turn", content: [{ type: "text", text }] } });
  s.session({ status: "idle" });
  s.log([s.human("Go", -900), says("To decide:\n- Blue or red? Blue.\n- In English too? No.", -800)]);
  const c = await new Central({ paths: s.paths, script: "/x/bin/faro.js", port: 0, phonePort: 0, place: async () => null, open: () => {}, notice: () => {}, plan: { data: { state: "loading", limits: [], at: 0 }, refresh: async () => false }, autostart: { supported: false } }).start();
  t.after(() => c.stop());
  const list = () => c.columns[0].cards[0].decisions;
  await assert.rejects(c.act({ type: "replied", id: "local_1", texts: ["Nope?"] }));
  await c.act({ type: "replied", id: "local_1", texts: ["Blue or red?"] });
  assert.deepEqual(list().map(d => d.copied), [true, undefined]);
  s.log([s.human("Something else entirely", 30)], true);
  c.tick();
  assert.equal(list().length, 2);
  s.log([s.human(letter([list()[0]], { "Blue or red?": { pick: "yes" } }, Date.now()), 60)], true);
  c.tick();
  assert.deepEqual(list().map(d => d.text), ["In English too?"]);
  assert.deepEqual(c.config.data.replied, {});
});
