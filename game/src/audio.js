// Oathline sound: tiny WebAudio figures, no audio files. A soft
// pluck for selection, a thock for hits, a falling tone for a
// miss, a warm chord for mending and a small fanfare for victory.
// The context opens on the first click, as browsers require.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, at, length, type, gain) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + at);
  amp.gain.setValueAtTime(gain, ac.currentTime + at);
  amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + at + length);
  osc.connect(amp).connect(ac.destination);
  osc.start(ac.currentTime + at);
  osc.stop(ac.currentTime + at + length + 0.02);
}

export const sfx = {
  select() { tone(660, 0, 0.09, 'triangle', 0.05); },
  move() { tone(330, 0, 0.07, 'sine', 0.04); tone(392, 0.07, 0.07, 'sine', 0.035); },
  hit() { tone(140, 0, 0.16, 'square', 0.07); tone(90, 0.02, 0.2, 'sine', 0.09); },
  crit() { tone(880, 0, 0.12, 'square', 0.05); tone(1174, 0.08, 0.18, 'triangle', 0.06); },
  miss() { tone(520, 0, 0.14, 'sine', 0.045); tone(349, 0.1, 0.18, 'sine', 0.04); },
  shield() { tone(523, 0, 0.14, 'triangle', 0.05); tone(784, 0.09, 0.2, 'triangle', 0.05); },
  mend() { tone(523, 0, 0.2, 'sine', 0.05); tone(659, 0.12, 0.2, 'sine', 0.05); tone(784, 0.24, 0.3, 'sine', 0.045); },
  volley() { tone(740, 0, 0.08, 'square', 0.035); tone(659, 0.09, 0.08, 'square', 0.035); tone(587, 0.18, 0.12, 'square', 0.04); },
  death() { tone(262, 0, 0.3, 'triangle', 0.06); tone(175, 0.16, 0.42, 'triangle', 0.055); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.14, 0.34, 'triangle', 0.06)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.18, 0.4, 'triangle', 0.055)); },
  turn() { tone(494, 0, 0.1, 'triangle', 0.04); },
};
