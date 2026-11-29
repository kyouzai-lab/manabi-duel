// 効果音：その場で作る音（ファイルなし）。音の入/切は 🔊 ボタン（端末に覚える）
let ctx = null;
let on = true;
try { on = localStorage.getItem('manabiDuel.sound') !== '0'; } catch { /* なし */ }

export const soundOn = () => on;
export function setSound(v) {
  on = !!v;
  try { localStorage.setItem('manabiDuel.sound', on ? '1' : '0'); } catch { /* なし */ }
}

function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
// iPad はタップのときに音を「起こす」必要がある
export function unlock() { if (on) ac(); }

function tone(freq, dur, { type = 'sine', vol = 0.16, at = 0, slide = 0 } = {}) {
  if (!on) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
// ざっという音（攻撃・こわれる）
function noise(dur, { vol = 0.12, at = 0, freq = 1200 } = {}) {
  if (!on) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime + at;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(c.destination); src.start(t);
}

export const sfx = {
  tap: () => tone(700, 0.06, { type: 'triangle', vol: 0.08 }),
  // クリーチャーを出す：下から上へ光がのぼる
  summon: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.18, { type: 'triangle', at: i * 0.045, vol: 0.12 })); },
  // 呪文：きらきら
  spell: () => { [1047, 1319, 1568, 1319, 1760].forEach((f, i) => tone(f, 0.14, { type: 'sine', at: i * 0.05, vol: 0.1 })); },
  // 攻撃：対決が始まる
  attack: () => { noise(0.25, { vol: 0.16, freq: 900 }); tone(330, 0.35, { type: 'sawtooth', vol: 0.07, slide: 0.5 }); tone(196, 0.4, { type: 'square', at: 0.12, vol: 0.06 }); },
  // 問題をぶつける
  pick: () => { tone(500, 0.16, { type: 'triangle', vol: 0.1, slide: 2.2 }); tone(1200, 0.1, { type: 'sine', at: 0.13, vol: 0.08 }); },
  ok: () => { [784, 988, 1319].forEach((f, i) => tone(f, 0.22, { type: 'triangle', at: i * 0.07, vol: 0.14 })); },
  ng: () => { tone(220, 0.18, { type: 'square', vol: 0.07 }); tone(165, 0.3, { type: 'square', at: 0.16, vol: 0.07 }); },
  // ライフが減る・ふえる
  hit: () => { noise(0.18, { vol: 0.14, freq: 500 }); tone(160, 0.25, { type: 'sawtooth', vol: 0.08, slide: 0.6 }); },
  heal: () => { [659, 880, 1175].forEach((f, i) => tone(f, 0.2, { type: 'sine', at: i * 0.08, vol: 0.1 })); },
  // クリーチャーがこわれる
  break: () => { noise(0.35, { vol: 0.15, freq: 2200 }); tone(880, 0.25, { type: 'square', vol: 0.05, slide: 0.3, at: 0.03 }); },
  myturn: () => { tone(880, 0.12, { type: 'triangle', vol: 0.1 }); tone(1319, 0.22, { type: 'triangle', at: 0.1, vol: 0.1 }); },
  tick: () => tone(1500, 0.05, { type: 'square', vol: 0.05 }),
  // パック：カードがめくれる・新しいカード・キラ
  flip: () => { noise(0.08, { vol: 0.08, freq: 3000 }); tone(900, 0.07, { type: 'triangle', vol: 0.06, at: 0.02 }); },
  tear: () => { noise(0.4, { vol: 0.16, freq: 4000 }); tone(400, 0.3, { type: 'sawtooth', vol: 0.04, slide: 2.5 }); },
  burst: () => { noise(0.5, { vol: 0.1, freq: 1500 }); [523, 784, 1047, 1568].forEach((f, i) => tone(f, 0.35, { type: 'sine', at: 0.05 + i * 0.04, vol: 0.09 })); },
  newCard: () => { [988, 1319].forEach((f, i) => tone(f, 0.16, { type: 'triangle', at: i * 0.07, vol: 0.12 })); },
  kira: () => { [1047, 1319, 1568, 2093, 1568, 2093, 2637].forEach((f, i) => tone(f, 0.2, { type: 'sine', at: i * 0.06, vol: 0.11 })); },
  // ウルトラレア：低い音から金色にかけのぼる
  ultra: () => { tone(130, 0.6, { type: 'sawtooth', vol: 0.06, slide: 4 }); [523, 659, 784, 1047, 1319, 1568, 2093, 2637, 3136].forEach((f, i) => tone(f, 0.32, { type: 'sine', at: 0.35 + i * 0.07, vol: 0.12 })); noise(0.6, { vol: 0.08, freq: 5000, at: 0.35 }); },
  win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, { type: 'triangle', at: i * 0.12, vol: 0.14 })); },
  lose: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.32, { type: 'triangle', at: i * 0.18, vol: 0.12 })); },
};
