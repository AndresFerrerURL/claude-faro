import { el } from "./common.js";
import { t } from "./i18n.js";

// Faro's own questions, on top of the page and with everything behind them blurred, instead of the browser's.

/** `value`: what the field starts with; without it there is no field. Returns what was written, true, or null if you changed your mind. */
export function ask({ title, text, yes, value = null }) {
  const go = el("button", "btn main", yes), no = el("button", "btn", t("Cancel")), field = value !== null && el("input"), form = el("form", "", el("h2", "", title), text && el("p", "", text), field, el("div", "actions", no, go)), box = el("dialog", "asks", form);
  no.type = "button";
  if (field) { field.type = "text"; field.maxLength = 60; field.value = value; field.setAttribute("aria-label", title); }
  box.setAttribute("aria-label", title);
  document.body.append(box);
  return new Promise(answer => {
    let said = null;
    form.onsubmit = e => { e.preventDefault(); said = field ? field.value.trim() || null : true; box.close(); };
    no.onclick = () => box.close();
    // Pressed on what is behind, not a drag that ends there.
    box.onpointerdown = e => { if (e.target === box) box.close(); };
    box.onclose = () => { box.remove(); answer(said); };
    box.showModal();
    (field || go).focus();
    if (field) field.select();
  });
}
/** Whether there is one waiting for you. */
export const asking = () => !!document.querySelector(".asks[open]");
