// The whole soundtrack is synthesised here - no samples, nothing to license.
import { DURATION, EXCUSES, SLAM, SEND, ARRIVE, CITY, END, KICK } from './timeline.js';

export async function renderAudio(rate = 44100) {
  const ac = new OfflineAudioContext(2, DURATION * rate, rate);
  const master = ac.createDynamicsCompressor();
  master.threshold.value = -14; master.ratio.value = 5; master.attack.value = 0.003;
  const out = ac.createGain(); out.gain.value = 0.6;
  master.connect(out).connect(ac.destination);

  const noise = ac.createBuffer(1, rate * 2, rate);
  let s = 7; const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) { s = (s * 16807) % 2147483647; nd[i] = s / 1073741823 - 1; }

  const env = (t, peak, len, atk = 0.003) => {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(master); return g;
  };
  const tone = (t, f, len, peak, type = 'sine', f2 = f, atk) => {
    const o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + len * 0.8);
    o.connect(env(t, peak, len, atk)); o.start(t); o.stop(t + len + 0.02);
  };
  const hiss = (t, len, peak, type, f, f2 = f, atk) => {
    const n = ac.createBufferSource(); n.buffer = noise; n.loop = true;
    const q = ac.createBiquadFilter(); q.type = type;
    q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(f2, t + len);
    n.connect(q).connect(env(t, peak, len, atk)); n.start(t); n.stop(t + len + 0.02);
  };
  const thud = (t, v = 1) => { tone(t, 150, 0.45, 0.8 * v, 'sine', 38); hiss(t, 0.16, 0.5 * v, 'lowpass', 2400, 200); };
  const kick = (t) => { tone(t, 140, 0.26, 0.75, 'sine', 44); hiss(t, 0.02, 0.2, 'highpass', 3000); };
  const clap = (t) => { for (const d of [0, 0.012, 0.024]) hiss(t + d, 0.13, 0.25, 'bandpass', 1700); };
  const pluck = (t, f, v = 0.16) => { tone(t, f, 0.3, v, 'triangle'); tone(t, f * 2, 0.14, v * 0.4, 'square'); };
  const ding = (t, v = 0.3) => { tone(t, 1318.5, 0.5, v); tone(t + 0.09, 1975.5, 0.9, v); };

  // act 1 - tension
  tone(0.02, 500, 0.3, 0.2, 'triangle', 1100); thud(0.4, 0.35);
  for (let t = 0.5; t < 7.6; t += 0.5) { hiss(t, 0.035, 0.22, 'highpass', 7000); hiss(t + 0.25, 0.02, 0.09, 'highpass', 9000); }
  for (let t = 2; t < 7.5; t += 0.5) tone(t, t % 2 < 1 ? 55 : 58.27, 0.42, 0.3, 'sawtooth');
  EXCUSES.forEach(([t], i) => { hiss(t - 0.3, 0.3, 0.12, 'bandpass', 2500, 500, 0.25); thud(t, 0.7 + i * 0.025); });
  tone(5, 110, 3, 0.09, 'sawtooth', 440, 2.6);
  // held breath, then the slam
  tone(8.3, 62, 0.14, 0.5, 'sine', 45); tone(8.5, 58, 0.18, 0.4, 'sine', 42);
  hiss(8.85, 0.65, 0.4, 'bandpass', 300, 7000, 0.6);
  thud(SLAM, 1.2); tone(SLAM, 90, 2.0, 0.9, 'sine', 24); hiss(SLAM, 1.7, 0.7, 'lowpass', 9000, 120);
  for (const f of [220, 277.2, 329.6, 440]) tone(SLAM + 0.05, f, 2.2, 0.075, 'sawtooth', f, 0.6);
  hiss(11.1, 0.9, 0.2, 'highpass', 800, 9000, 0.8);

  // act 2 - groove, A major: A F#m D E
  const roots = [110, 92.5, 73.42, 82.41];
  const chords = [[440, 554.4, 659.3], [370, 440, 554.4], [440, 587.3, 740], [415.3, 493.9, 659.3]];
  for (let b = 0; b < 20; b++) {
    const t = 12 + b * 0.5; if (t >= 21) break;
    const k = Math.floor(b / 2) % 4;
    kick(t); if (b % 2) clap(t);
    hiss(t + 0.25, 0.05, 0.16, 'highpass', 8000);
    tone(t + 0.25, roots[k], 0.22, 0.34, 'sawtooth'); tone(t + 0.375, roots[k] * 2, 0.12, 0.2, 'square');
    for (let i = 0; i < 4; i++) if (t >= 14 || i % 2 === 0) pluck(t + i * 0.125, chords[k][(b + i) % 3] * (i === 3 ? 2 : 1), 0.11);
  }
  for (let i = 0; i < 12; i++) tone(12.45 + i * 0.06, 900 + i * 60, 0.05, 0.13, 'square');
  tone(SEND, 700, 0.12, 0.4, 'sine', 1400); hiss(SEND + 0.35, 0.8, 0.4, 'bandpass', 600, 5000, 0.4);
  thud(ARRIVE, 0.5); ding(ARRIVE, 0.32);
  for (let i = 0; i < 5; i++) ding(CITY + i * 0.5, 0.13);
  thud(END + 0.3, 0.5); thud(KICK + 0.5, 1); ding(KICK + 0.55, 0.22);
  hiss(KICK - 0.45, 0.45, 0.25, 'bandpass', 3000, 500, 0.4); thud(KICK, 0.9); tone(KICK, 300, 0.5, 0.25, 'triangle', 1800);
  for (const f of [110, 440, 554.4, 659.3, 880]) tone(21, f, 1, 0.13, 'triangle');
  ding(21, 0.2);
  const buf = await ac.startRendering();
  // normalise so the loudest hit peaks just below full scale
  const ch = [buf.getChannelData(0), buf.getChannelData(1)];
  let peak = 0; for (const c of ch) for (const x of c) peak = Math.max(peak, Math.abs(x));
  for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= 0.8 / peak;
  return buf;
}

export function toWav(buf) {
  const n = buf.length, v = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, buf.sampleRate, true);
  v.setUint32(28, buf.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 4, true);
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  for (let i = 0; i < n; i++) {
    v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
    v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
  }
  return v.buffer;
}
