// audio.js — tiny WebAudio bleeps generated in code. No sound files, no network.
// The context is created lazily on the first user gesture, as browsers require.

let ctx = null;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function blip(freq, duration, type = 'square', volume = 0.05, slideTo = null) {
  const ac = ensureContext();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + duration);
  gain.gain.setValueAtTime(volume, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + duration);
}

export const sfx = {
  select() { blip(660, 0.06); },
  move() { blip(440, 0.07, 'triangle', 0.05, 560); },
  hit() { blip(180, 0.12, 'sawtooth', 0.07, 90); },
  miss() { blip(300, 0.09, 'sine', 0.05, 190); },
  heal() { blip(520, 0.14, 'sine', 0.06, 780); },
  fall() { blip(220, 0.3, 'sawtooth', 0.07, 55); },
  phase() { blip(392, 0.1, 'triangle'); setTimeout(() => blip(523, 0.12, 'triangle'), 90); },
  victory() { [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.16, 'triangle', 0.06), i * 120)); },
  defeat() { [392, 330, 262].forEach((f, i) => setTimeout(() => blip(f, 0.18, 'triangle', 0.06), i * 140)); },
};
