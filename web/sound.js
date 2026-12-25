import { recall, remember } from "./memory.js";

// Wood and bell, very quiet. Made on the spot, with no files. If you leave your own in Faro's folder, those are used.
// Each note: [when it starts, frequency, how long it lasts, volume], in seconds and hertz.
const sounds = {
  tap: { knock: 0.5, notes: [[0, 330, 0.07, 0.8]] },
  open: { knock: 0.35, notes: [[0, 392, 0.09, 0.6], [0.045, 587, 0.13, 0.5]] },
  close: { knock: 0.35, notes: [[0, 523, 0.08, 0.5], [0.045, 349, 0.12, 0.55]] },
  on: { knock: 0.5, notes: [[0, 440, 0.07, 0.5], [0.05, 659, 0.15, 0.55]] },
  off: { knock: 0.5, notes: [[0, 440, 0.07, 0.5], [0.05, 294, 0.13, 0.6]] },
  good: { knock: 0.3, notes: [[0, 523, 0.16, 0.5], [0.06, 784, 0.24, 0.5], [0.12, 1047, 0.32, 0.28]] },
  plug: { knock: 1, notes: [[0, 196, 0.09, 0.9], [0.03, 294, 0.08, 0.4]] },
  // What your sessions do.
  write: { knock: 1.4, notes: [[0, 1200, 0.02, 0.12]] },
  run: { knock: 0.7, notes: [[0, 220, 0.05, 0.6], [0.06, 220, 0.05, 0.4]] },
  look: { knock: 0.5, notes: [[0, 660, 0.05, 0.25], [0.07, 740, 0.05, 0.2]] },
  start: { knock: 1.2, notes: [[0, 196, 0.1, 0.9], [0.08, 392, 0.18, 0.6]] },
  launch: { knock: 0.4, notes: [[0, 440, 0.08, 0.6], [0.05, 880, 0.12, 0.4]] },
  agentDone: { knock: 0.2, notes: [[0, 880, 0.14, 0.45]] },
  send: { knock: 0.3, notes: [[0, 392, 0.08, 0.5], [0.06, 523, 0.08, 0.5], [0.12, 698, 0.16, 0.45]] },
  arrive: { knock: 0.3, notes: [[0, 698, 0.1, 0.5], [0.08, 523, 0.24, 0.5]] },
  done: { knock: 0.3, notes: [[0, 523, 0.2, 0.6], [0.1, 659, 0.24, 0.6], [0.2, 784, 0.45, 0.55]] },
  need: { knock: 0.4, notes: [[0, 784, 0.3, 0.8], [0.16, 1047, 0.5, 0.8]] },
  error: { knock: 0.8, notes: [[0, 233, 0.14, 0.8], [0.12, 185, 0.22, 0.8]] }
};
const VOLUME = 0.07;

/** How loud each thing is next to the rest: what goes on all the time, barely; what needs you, clearly. */
const LEVELS = { write: 0.22, run: 0.26, look: 0.24, launch: 0.42, agentDone: 0.36, start: 0.5, send: 0.4, arrive: 0.42, done: 0.7, need: 0.9, error: 0.5 };

export function schedule(audio, name, at = audio.currentTime, tune = 1, volume = 1, end = audio.destination) {
  const { knock, notes } = sounds[name], out = audio.createGain();
  out.gain.value = VOLUME * volume;
  out.connect(end);
  // The knock: a tiny puff of noise, which is what makes it feel like a key and not a beep.
  const noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.012), audio.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / data.length * 6);
  const hit = audio.createBufferSource(), soft = audio.createBiquadFilter(), force = audio.createGain();
  hit.buffer = noise;
  soft.type = "bandpass";
  soft.frequency.value = 1900;
  force.gain.value = knock;
  hit.connect(soft).connect(force).connect(out);
  hit.start(at);
  for (const [wait, pitch, length, volume] of notes) for (const [times, part] of [[1, 1], [2.76, 0.16]]) {
    const wave = audio.createOscillator(), shape = audio.createGain(), start = at + wait, end = start + length / Math.sqrt(times);
    wave.frequency.setValueAtTime(pitch * times * tune * 1.05, start);
    wave.frequency.exponentialRampToValueAtTime(pitch * times * tune, start + 0.018);
    shape.gain.setValueAtTime(0.0001, start);
    shape.gain.exponentialRampToValueAtTime(volume * part, start + 0.004);
    shape.gain.exponentialRampToValueAtTime(0.0001, end);
    wave.connect(shape).connect(out);
    wave.start(start);
    wave.stop(end + 0.01);
  }
}

let audio = null, fetchSound = null, yours = [];
const files = new Map();
/** The browser lets nothing sound until you touch the page once. */
function wake() {
  audio ??= new AudioContext({ latencyHint: "interactive" });
  if (audio.state !== "running") audio.resume();
  gather();
}
function gather() {
  if (!audio || !fetchSound) return;
  for (const name of yours) if (!files.has(name)) {
    files.set(name, null);
    fetchSound(name).then(data => audio.decodeAudioData(data)).then(sample => files.set(name, sample), () => {});
  }
}
// On a phone, only lifting the finger counts as touching.
for (const type of ["pointerdown", "pointerup", "keydown"]) addEventListener(type, () => { try { wake(); } catch {} }, { capture: true });

/** Plays it through its own file or, if there is none, the one made here. */
function emit(name, { at = audio.currentTime, tune = 1, pan = 0, volume = 1 } = {}) {
  const side = audio.createStereoPanner(), sample = files.get(name);
  side.pan.value = pan;
  side.connect(audio.destination);
  if (!sample) return schedule(audio, name, at, tune, volume, side);
  const source = audio.createBufferSource(), out = audio.createGain();
  source.buffer = sample;
  source.playbackRate.value = tune;
  out.gain.value = volume * 0.55;
  source.connect(out).connect(side);
  source.start(at);
}
export const sound = {
  get on() { return recall("sounds", true); },
  set(on) { remember("sounds", on); },
  /** Whether you hear what your sessions do, and how loud, from 0 to 100. */
  get ear() { return recall("ear", true); },
  listen(on) { remember("ear", on); },
  get volume() { return recall("volume", 60); },
  turn(volume) { remember("volume", volume); },
  /** On the phone: the volumes of the computer. */
  follow({ own, volume, levels }, get) { if (volume !== null) remember("volume", volume); remember("levels", levels); if (String(own) !== String(yours)) this.use(own, get); },
  /** `names`: those you have your own file for. */
  use(names, get) { yours = names; fetchSound = get; gather(); },
  /** How loud each one is, from 0 to 100. In the middle, as it comes. `click` is all of the ones the page makes. */
  level(name) { return new Map(recall("levels", [])).get(name) ?? 50; },
  setLevel(name, value) { const all = new Map(recall("levels", [])); if (value === 50) all.delete(name); else all.set(name, value); remember("levels", [...all]); },
  play(name) {
    const level = this.level("click");
    if (!this.on || !level) return;
    try {
      wake();
      // Never two alike: a pinch of difference and it stops sounding like a machine.
      schedule(audio, name, audio.currentTime, 0.98 + Math.random() * 0.04, level / 50);
    } catch {}
  },
  /** Something a session has done. While nothing can sound it is dropped: kept, it would all go off at once later. */
  tell(name, { pan = 0, tune = 1, test = false } = {}) {
    if (!this.ear && !test) return;
    try {
      if (test) wake();
      if (!audio || (audio.state !== "running" && !test)) return;
      const own = !!files.get(name);
      emit(name, { pan: pan * 0.8, tune: tune * (0.985 + Math.random() * 0.03), volume: LEVELS[name] * this.level(name) / 50 * this.volume / 60 * (own ? 1 : 2.4) });
    } catch {}
  }
};

/** What each thing sounds like when you click it. */
export function voice(target) {
  const on = target.closest?.("button, summary, input[type=checkbox], input[type=radio]");
  if (!on) return null;
  // Those that make a sound of their own.
  if (on.matches(".mute, .sample")) return null;
  if (on.matches("input")) return on.checked ? "on" : "off";
  if (on.matches("summary")) return on.parentNode.open ? "close" : "open";
  if (on.hasAttribute("aria-checked")) return on.getAttribute("aria-checked") === "true" ? "off" : "on";
  if (on.matches(".talk, .btn.main")) return "good";
  if (on.matches(".closes")) return "close";
  return on.matches(".pick, .who, .finished, #find, #plan, .track, .open, .words") ? "open" : "tap";
}
