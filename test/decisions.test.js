import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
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
