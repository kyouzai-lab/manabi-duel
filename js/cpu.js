// 練習モードのCPU（この端末の中だけで動くので Math.random を使ってよい）
import { CARD } from './cards.js';
import { canPlay, canAttack, attackTargets, validTargets, findCreature, atkOf, defOf, opp } from './game.js';

export const CPU_CORRECT_RATE = 0.5;

// 次にすること1つ（なければ ターン終わり）
export function cpuNext(g, ci) {
  const me = g.players[ci];
  const foe = g.players[opp(ci)];

  // 1) 出せるカード：高いものから
  const playable = me.hand
    .filter((h) => canPlay(g, ci, h.uid).ok)
    .map((h) => ({ h, c: CARD[h.id] }))
    .filter(({ c }) => worthPlaying(g, ci, c))
    .sort((a, b) => b.c.cost - a.c.cost);
  if (playable.length) {
    const { h, c } = playable[0];
    let target = null;
    if (c.target) {
      const ts = validTargets(g, ci, c).map((u) => findCreature(g, u).c);
      if (c.fx === 'defUp') ts.sort((a, b) => defOf(a) - defOf(b));
      else if (c.fx === 'swap') ts.sort((a, b) => (defOf(b) - atkOf(b)) - (defOf(a) - atkOf(a))); // 守備のほうが大きいものを攻撃むきに
      else ts.sort((a, b) => atkOf(b) - atkOf(a));
      target = c.fx === 'boost' ? ts.find((x) => canAttack(g, ci, x.uid))?.uid ?? ts[0].uid : ts[0].uid;
    }
    return { type: 'play', uid: h.uid, target };
  }

  // 2) 攻撃：勝てる相手か、直接攻撃
  for (const c of me.field) {
    if (!canAttack(g, ci, c.uid)) continue;
    const ts = attackTargets(g, ci, c.uid);
    if (ts[0] === 'life') return { type: 'attack', uid: c.uid, target: 'life' };
    // 守備力より攻撃力が大きい相手のうち、いちばん強いもの
    const mine = atkOf(c);
    const foes = ts.map((u) => findCreature(g, u).c).sort((a, b) => atkOf(b) - atkOf(a));
    const beat = foes.find((f) => defOf(f) < mine);
    if (beat) return { type: 'attack', uid: c.uid, target: beat.uid };
  }
  void foe;
  return { type: 'end' };
}

function worthPlaying(g, ci, c) {
  const me = g.players[ci];
  if (c.type === 'creature') return true;
  switch (c.fx) {
    case 'heal': return me.life <= 3000;
    case 'barrier': return !me.barrier;
    case 'aim': return me.field.some((x) => canAttack(g, ci, x.uid));
    case 'boost': return me.field.some((x) => canAttack(g, ci, x.uid));
    case 'swap': return me.field.some((x) => defOf(x) > atkOf(x) + 300);
    case 'allWeak': return g.players[opp(ci)].field.length >= 1;
    default: return true;
  }
}

// 問題えらび：答えが長い（むずかしそうな）ものを少し選びやすく
export function cpuPick(choices) {
  const w = choices.map((q) => 1 + q.a.length / 4);
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
  return 0;
}

export function cpuAnswer(q) {
  return Math.random() < CPU_CORRECT_RATE ? q.a : null;
}
