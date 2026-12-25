import es from "./es.js";

/** The languages Faro speaks. To add one, copy es.js, translate it and list it here and in `texts`. */
export const LANGS = { en: "English", es: "Español" };
const texts = { es };
let lang = "en";
// In the browser, until the central says otherwise: what this browser speaks.
if (typeof document !== "undefined") setLang((localStorage.getItem("lang") ?? navigator.language).slice(0, 2));

export const getLang = () => lang;
/** Returns whether it has changed. */
export function setLang(code) {
  const next = Object.hasOwn(LANGS, code ?? "") ? code : "en", changed = next !== lang;
  lang = next;
  if (typeof document !== "undefined") try { localStorage.setItem("lang", lang); } catch {}
  return changed;
}

/** The text in the current language. English is the key: if a translation is missing, that is what shows. */
export function t(text, ...values) {
  return (texts[lang]?.[text] ?? text).replace(/\{(\d)\}/g, (whole, i) => values[i] ?? whole);
}

/** The same text in every language, for what may be written in any of them. */
export const every = text => [text, ...Object.values(texts).map(words => words[text]).filter(Boolean)];

/** Translates the fixed parts of the page: the text of [data-t] and the attributes that are read aloud or shown. */
export function translatePage() {
  document.documentElement.lang = lang;
  for (const n of document.querySelectorAll("[data-t]")) n.textContent = t(n.dataset.t ||= n.textContent);
  for (const name of ["title", "placeholder", "aria-label"]) for (const n of document.querySelectorAll(`[data-a][${name}]`)) {
    const original = n[`en ${name}`] ??= n.getAttribute(name);
    n.setAttribute(name, t(original));
  }
}
