import { t } from "../web/i18n.js";

const going = c => c.state === "work" || c.state === "need";
/** What Claude takes, at most, to wake up the chat in charge once its chats are done. */
const WAKES = 90_000;

/**
 * Chats that start other chats. Leaves in `boss` who started each one and in `sent` who it has written to,
 * and tells the one that waits for its chats from the one that has really finished.
 * `solo`: the ones you have said are the only ones you talk to. What their chats ask or bring is for them, not for you.
 */
export function link(cards, { solo = {}, hidden = {}, now = Date.now() } = {}) {
  const byID = new Map(cards.map(c => [c.id, c])), above = c => { const out = []; for (let b = byID.get(c.boss); b && out.length < 20; b = byID.get(b.boss)) out.push(b); return out; };
  for (const c of cards) if (c.boss === c.id || !byID.has(c.boss)) c.boss = null;
  // A loop would hang from nothing: whoever is in it goes back to the lighthouse.
  for (const c of cards) if (above(c).length >= 20) c.boss = null;
  /** Messages go to an id, to a short name or to a subagent. */
  const who = (c, to) => byID.has(to) ? to : c.agents.some(a => a.id === to) ? `${c.id}/${to}` : (cards.find(x => x.called === to && (x.boss === c.id || x.boss === c.boss)) ?? cards.find(x => x.title === to))?.id;
  const led = c => above(c).some(b => solo[b.id] === true);
  const last = (c, kind) => { if (c.spans.length) c.spans = [...c.spans.slice(0, -1), [kind, ...c.spans.at(-1).slice(1)]]; };

  for (const c of cards) {
    c.sent = c.sent.map(([to, at]) => [who(c, to), at]).filter(([to]) => to && to !== c.id);
    c.solo = solo[c.id] === true;
    // Claude says which ones wake up whoever started them. If you only talk to that one, it is in charge of all of them all the same.
    if (led(c)) { c.waits = true; inward(c); }
  }
  /** It has asked something, and the answer is up to the chat that started it. */
  function hold(c, text) { Object.assign(c, { asks: text, now: text, holder: byID.get(c.boss).title, need: null, replies: [], state: "hold", doing: "hold", recent: false, removed: false }); }
  /** What it leaves for you when it finishes goes to the chat that started it. A permission or a question that holds it up stays yours: nobody else can answer those. */
  function inward(c) {
    c.decisions = [];
    if (c.need?.kind === "followUp") {
      const working = c.agents.some(a => a.state === "running");
      hold(c, c.need.text);
      if (working) Object.assign(c, { state: "work", doing: "team" });
      last(c, working ? "work" : "done");
    } else if (c.state === "done") Object.assign(c, { state: "idle", recent: true });
  }

  // From the bottom up: the one in the middle can be waiting too.
  for (const c of [...cards].sort((a, b) => above(b).length - above(a).length)) {
    const crew = cards.filter(x => x.boss === c.id && x.waits && x.state !== "parked");
    if (!crew.length || !["done", "idle", "hold"].includes(c.state)) continue;
    const left = crew.filter(going).length, asking = crew.filter(x => x.asks && x.since > c.last), over = crew.filter(x => !going(x) && !asking.includes(x)).length, news = Math.max(...crew.map(x => x.since));
    const waits = text => { Object.assign(c, { state: "work", doing: "team", recent: false, removed: false, now: text }); last(c, "work"); };
    if (left) waits(crew.length === 1 ? t("Waiting for the chat it started") : [t("Coordinating {0} chats", crew.length), over && (over === 1 ? t("1 finished") : t("{0} finished", over)), asking.length && (asking.length === 1 ? t("1 with a question") : t("{0} with questions", asking.length))].filter(Boolean).join(", "));
    // Between the last one finishing and Claude waking it up there are a few seconds in which nobody seems to be doing anything.
    else if (news > c.last && now - news < WAKES) waits(t("Picking up what its chats bring"));
    else if (asking.length) {
      // It should have asked you by now. So that the question is not lost, it claims you itself.
      const [first] = asking.sort((a, b) => a.since - b.since), stamp = `crew:${first.id}:${first.since}`;
      if (hidden[c.id] === stamp) Object.assign(c, { state: "idle", stamp, recent: !c.removed });
      // Unless it has somebody above, who is the one you talk to.
      else if (led(c)) { hold(c, t("“{0}” asks it: {1}", first.title, first.asks)); Object.assign(c, { stamp, since: first.since }); last(c, "done"); }
      else { Object.assign(c, { state: "need", doing: null, recent: false, removed: false, stamp, since: first.since, need: { kind: "followUp", text: t("“{0}” asks it: {1}", first.title, first.asks) } }); last(c, "need"); }
    }
  }
  for (const c of cards) for (const inner of ["called", "waits", "last"]) delete c[inner];
  return cards;
}
