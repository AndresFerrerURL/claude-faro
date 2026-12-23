import { recall, remember } from "./memory.js";

// Click sounds: wood and bell, very quiet. Made on the spot, with no files.
// Each note: [when it starts, frequency, how long it lasts, volume], in seconds and hertz.
const sounds = {
  tap: { knock: 0.5, notes: [[0, 330, 0.07, 0.8]] },
  open: { knock: 0.35, notes: [[0, 392, 0.09, 0.6], [0.045, 587, 0.13, 0.5]] },
  close: { knock: 0.35, notes: [[0, 523, 0.08, 0.5], [0.045, 349, 0.12, 0.55]] },
  on: { knock: 0.5, notes: [[0, 440, 0.07, 0.5], [0.05, 659, 0.15, 0.55]] },
  off: { knock: 0.5, notes: [[0, 440, 0.07, 0.5], [0.05, 294, 0.13, 0.6]] },
  good: { knock: 0.3, notes: [[0, 523, 0.16, 0.5], [0.06, 784, 0.24, 0.5], [0.12, 1047, 0.32, 0.28]] },
  plug: { knock: 1, notes: [[0, 196, 0.09, 0.9], [0.03, 294, 0.08, 0.4]] }
};
const VOLUME = 0.07;

export function schedule(audio, name, at = audio.currentTime, tune = 1) {
  const { knock, notes } = sounds[name], out = audio.createGain();
  out.gain.value = VOLUME;
  out.connect(audio.destination);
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

let audio = null;
export const sound = {
  get on() { return recall("sounds", true); },
  set(on) { remember("sounds", on); },
  play(name) {
    if (!this.on) return;
    try {
      audio ??= new AudioContext({ latencyHint: "interactive" });
      if (audio.state === "suspended") audio.resume();
      // Never two alike: a pinch of difference and it stops sounding like a machine.
      schedule(audio, name, audio.currentTime, 0.98 + Math.random() * 0.04);
    } catch {}
  }
};

/** What each thing sounds like when you click it. */
export function voice(target) {
  const on = target.closest?.("button, summary, input[type=checkbox], input[type=radio]");
  if (!on) return null;
  if (on.matches("input")) return on.checked ? "on" : "off";
  if (on.matches("summary")) return on.parentNode.open ? "close" : "open";
  if (on.hasAttribute("aria-checked")) return on.getAttribute("aria-checked") === "true" ? "off" : "on";
  if (on.matches(".talk, .btn.main")) return "good";
  if (on.matches(".closes")) return "close";
  return on.matches(".pick, .who, .finished, #find, #plan, .track, .open") ? "open" : "tap";
}
