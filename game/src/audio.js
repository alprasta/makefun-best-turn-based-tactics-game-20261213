// Synthesised sound for The Ninth Bell: bells, splashes and harpoon
// strings, all from oscillators and filtered noise. No audio files, so
// the game stays a handful of static text files that play offline.

let ctx = null;
let muted = false;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; return muted; }

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume();
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.08, freq = 900, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume();
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

// A bell is a stack of inharmonic partials with a long decay.
export function bell(base = 523, gain = 0.14) {
  for (const [mult, g] of [[1, 1], [2.02, 0.55], [2.74, 0.32], [3.76, 0.18], [5.4, 0.07]]) {
    tone(base * mult, 1.6, { gain: gain * g });
  }
}

export const sfx = {
  select() { tone(660, 0.09, { type: 'triangle', gain: 0.06 }); },
  move() { noise(0.22, { gain: 0.05, freq: 500 }); tone(220, 0.16, { type: 'sine', gain: 0.04, slide: 90 }); },
  strike() { noise(0.14, { gain: 0.12, freq: 1800 }); tone(160, 0.18, { type: 'square', gain: 0.05, slide: -80 }); },
  miss() { noise(0.2, { gain: 0.06, freq: 2600 }); },
  down() { tone(196, 0.7, { type: 'triangle', gain: 0.1, slide: -110 }); noise(0.5, { gain: 0.07, freq: 350 }); },
  heal() { tone(523, 0.35, { gain: 0.06 }); tone(659, 0.4, { gain: 0.06, delay: 0.09 }); tone(784, 0.55, { gain: 0.06, delay: 0.18 }); },
  pin() { tone(1180, 0.16, { type: 'sawtooth', gain: 0.035, slide: -700 }); noise(0.1, { gain: 0.08, freq: 2200 }); },
  rally() { bell(392, 0.1); bell(523, 0.08); },
  phase() { bell(440, 0.09); },
  enemyPhase() { bell(262, 0.11); tone(131, 1.1, { type: 'triangle', gain: 0.07 }); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => bell(f, 0.12), i * 170)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => bell(f, 0.1), i * 260)); },
  denied() { tone(147, 0.16, { type: 'square', gain: 0.045 }); },
};
