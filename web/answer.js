import { ago, copy, el, icon } from "./common.js";
import { getLang, t } from "./i18n.js";

// Answering what a chat left for you to decide, with time and all in one place. Claude has no way in from outside,
// so what comes out is a text to paste. You may paste it days later, in the middle of something else: it has to make sense on its own.

const PICKS = { yes: "What it recommends", other: "Something else", you: "Let it decide" };
const given = a => !!a && (a.pick === "yes" || a.pick === "you" || !!a.words?.trim());
const when = at => new Date(at).toLocaleString(getLang(), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const past = (now, at) => now - at < 60_000 ? t("just now") : t("{0} ago", ago(now, at));
/** Several lines, still inside their item. */
const inside = text => text.trim().replace(/\s*\n\s*/g, "\n   ");

/** What you paste in the chat. `answers`: text of the question → { pick, words }. */
export function letter(list, answers, now) {
  const done = list.filter(d => given(answers[d.text])), left = list.filter(d => !given(answers[d.text]));
  const times = [...new Set(done.map(d => d.at ?? 0))].sort((a, b) => a - b), out = [t("These are my answers to what you left for me to decide earlier in this chat. They are about that moment, not about the last thing we have been talking about.")];
  let n = 0;
  for (const at of times) {
    const own = done.filter(d => (d.at ?? 0) === at), [{ about, after }] = own;
    const then = [at && t("You asked me this on {0} ({1}).", when(at), past(now, at)), after > 0 && (after === 1 ? t("I have sent you 1 message since.") : t("I have sent you {0} messages since.", after)), about && t("I had just told you: “{0}”", about)].filter(Boolean).join(" ");
    if (then) out.push(then);
    out.push(own.map(d => {
      const { pick, words = "" } = answers[d.text], more = words.trim() && inside(words);
      const answer = pick === "yes" ? t("Go with what you recommended.") : pick === "you" ? t("You decide.") : "";
      return [`${++n}. **${d.text}**`, d.note && `   ${t("You recommended: {0}", d.note)}`, d.blocks && `   ${t("It was holding up: {0}", d.blocks)}`, `   ${t("My answer: {0}", [answer, more].filter(Boolean).join(" "))}`].filter(Boolean).join("\n");
    }).join("\n"));
  }
  if (left.length) out.push(`${t("I have not decided these yet, so keep them on your list:")}\n${left.map(d => `- ${d.text}`).join("\n")}`);
  out.push(t("Before you act on them, check that they still fit how things are now. If one has already been settled or no longer makes sense, tell me instead of undoing work. If you are in the middle of something else, don't drop it: fit this in where it makes sense."));
  return out.join("\n\n");
}

/** What you have answered so far, by chat. It survives closing the page. */
const load = () => { try { return JSON.parse(localStorage.getItem("answers")) ?? {}; } catch { return {}; } };

/** The page. `copied`: what to do once the text is on the clipboard. */
export function answering({ toast, copied, visit, back, now }) {
  let root = null, signature = "", refresh = () => {};
  const build = chat => {
    const all = load(), mine = all[chat.id] ??= {}, store = () => localStorage.setItem("answers", JSON.stringify(all));
    // Of the ones no longer on the list there is nothing to keep.
    for (const text in mine) if (!chat.list.some(d => d.text === text)) delete mine[text];
    const count = el("span", "soft"), send = el("button", "btn main", icon("copy"), chat.local ? t("Copy and go to chat") : t("Copy")), preview = el("pre");
    const items = chat.list.map((d, i) => {
      const a = mine[d.text] ??= {}, words = el("textarea"), choices = el("div", "picks");
      words.rows = 1;
      words.maxLength = 4000;
      words.value = a.words ?? "";
      words.dataset.key = `respuesta ${d.text}`;
      words.setAttribute("aria-label", t("Your answer to: {0}", d.text));
      const grow = () => { words.style.height = "auto"; if (words.scrollHeight) words.style.height = `${words.scrollHeight + 2}px`; };
      const paint = () => {
        for (const b of choices.children) b.setAttribute("aria-pressed", b.dataset.pick === a.pick);
        words.placeholder = a.pick && a.pick !== "other" ? t("Anything to add?") : t("Write your answer");
        box.classList.toggle("given", given(a));
      };
      choices.append(...Object.entries(PICKS).filter(([name]) => name !== "yes" || d.note).map(([name, text]) => {
        const b = el("button", "", t(text));
        b.type = "button";
        b.dataset.pick = name;
        b.dataset.key = `${name} ${d.text}`;
        b.onclick = () => {
          a.pick = a.pick === name ? null : name;
          store();
          paint();
          refresh();
          if (a.pick === "other") return words.focus();
          // On to the next one you have not answered.
          if (a.pick) items.slice(i + 1).find(n => !n.classList.contains("given"))?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        };
        return b;
      }));
      words.oninput = () => { a.words = words.value; if (!a.pick && a.words.trim()) a.pick = "other"; store(); grow(); paint(); refresh(); };
      const box = el("li", "", el("h3", "", d.text), d.blocks && el("p", "blocks", t("Holds up: {0}", d.blocks)), d.note && el("p", "advice", el("b", "", t("Claude recommends")), " ", d.note), choices, words, d.copied && el("p", "soft", t("Copied, but not sent yet.")));
      box.dataset.question = d.text;
      box.grow = grow;
      paint();
      return box;
    });
    const first = chat.list.filter(d => d.at).sort((a, b) => a.at - b.at)[0];
    refresh = () => {
      const n = chat.list.filter(d => given(mine[d.text])).length;
      count.textContent = t("{0} of {1} answered", n, chat.list.length);
      send.disabled = !n;
      preview.textContent = n ? letter(chat.list, mine, now()) : t("Answer at least one.");
    };
    send.onclick = async () => {
      const done = chat.list.filter(d => given(mine[d.text])).map(d => d.text);
      if (!await copy(letter(chat.list, mine, now()))) return toast(t("The browser would not allow copying"));
      toast(t("Copied. Paste it in the chat: once you send it, these leave the list by themselves."));
      copied(chat, done);
    };
    const go = el("button", "link", chat.title), leave = el("button", "tool closes", icon("close"));
    go.title = t("Go to chat");
    go.disabled = !chat.local;
    go.onclick = () => visit(chat);
    leave.title = t("Close");
    leave.setAttribute("aria-label", t("Close"));
    leave.onclick = back;
    refresh();
    root.replaceChildren(el("div", "sheet", el("div", "top", el("h2", "", t("To decide")), leave), el("p", "", go, ` ${chat.project}`),
      first && el("div", "context", el("p", "", [t("Asked on {0}, {1}", when(first.at), past(now(), first.at)), first.after > 0 && (first.after === 1 ? t("1 message of yours since then") : t("{0} messages of yours since then", first.after))].filter(Boolean).join(". ")), first.about && el("p", "", el("b", "", t("You had asked")), " ", first.about)),
      el("ol", "", items), el("details", "", el("summary", "", t("See what is copied")), preview)), el("div", "sendbar", count, send));
    for (const n of items) n.grow();
  };
  return {
    mount() { signature = ""; return root = el("div", "answer"); },
    /** `chat`: the one on the board, with what it still has on its list. */
    update(chat, keep) {
      const text = JSON.stringify([chat, getLang()]);
      if (text === signature) return;
      signature = text;
      if (chat) return keep(root, () => build(chat));
      const b = el("button", "btn main", t("Back"));
      b.onclick = back;
      root.replaceChildren(el("div", "sheet", el("h2", "", t("To decide")), el("p", "", t("That chat has nothing left for you to decide.")), el("div", "actions", b)));
    },
    /** Straight to one of them. */
    show(text) { [...root.querySelectorAll("[data-question]")].find(n => n.dataset.question === text)?.scrollIntoView({ block: "center" }); },
    send() { root.querySelector(".sendbar .btn:not(:disabled)")?.click(); }
  };
}
