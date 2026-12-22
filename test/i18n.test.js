import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { LANGS, setLang, t } from "../web/i18n.js";

const root = new URL("../", import.meta.url), read = file => fs.readFileSync(new URL(file, root), "utf8");
const code = ["src", "bin", "web"].flatMap(d => fs.readdirSync(new URL(`${d}/`, root)).filter(f => f.endsWith(".js") && !(f.replace(".js", "") in LANGS)).map(f => read(`${d}/${f}`)));
const pages = ["web/central.html", "web/phone.html"].map(read);
/** Every text passed straight to t(), plus those of the fixed parts of the pages. */
const texts = new Set([
  ...code.flatMap(s => [...s.matchAll(/\bt\(("(?:[^"\\]|\\.)*")/g)].map(m => JSON.parse(m[1]))),
  ...pages.flatMap(s => [...s.matchAll(/data-t>([^<]+)</g)].map(m => m[1])),
  ...pages.flatMap(s => [...s.matchAll(/<[^>]*data-a[^>]*>/g)].flatMap(m => [...m[0].matchAll(/(?:title|placeholder|aria-label)="([^"]+)"/g)].map(a => a[1])))
]);

for (const lang of Object.keys(LANGS).filter(l => l !== "en")) test(`${LANGS[lang]}: nothing missing, nothing left over`, async () => {
  const { default: words } = await import(`../web/${lang}.js`), all = code.join("\n") + pages.join("\n");
  assert.deepEqual([...texts].filter(k => !Object.hasOwn(words, k)), [], "missing");
  assert.deepEqual(Object.keys(words).filter(k => !all.includes(JSON.stringify(k).slice(1, -1))), [], "no longer used");
  const holes = s => [...s.matchAll(/\{\d\}/g)].map(m => m[0]).sort().join();
  assert.deepEqual(Object.entries(words).filter(([k, v]) => holes(k) !== holes(v)).map(([k]) => k), [], "different {0}, {1}…");
});
test("fills in the values and falls back to English", () => {
  setLang("es");
  assert.equal(t("Step {0} of {1}, ~{2}%", 1, 4, 0), "Paso 1 de 4, ~0 %");
  assert.equal(t("Not translated {0}", "x"), "Not translated x");
  assert.equal(setLang("nope"), true);
  assert.equal(t("Step: {0}", "$& {1}"), "Step: $& {1}");
});
