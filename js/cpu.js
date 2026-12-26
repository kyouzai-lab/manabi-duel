// 練習モードのCPU（この端末の中だけで動くので Math.random を使ってよい）
import { CARD } from './cards.js';
import { showAnswer } from './judge.js';
import { canPlay, canAttack, attackTargets, validTargets, findCreature, atkOf, defOf, opp } from './game.js';

const isEvo = (c) => c.ab === 'evo' || c.ab === 'evo2';

// CPUの強さ。rate＝問題に正解する確率、pick＝問題のえらび方、miss＝攻撃できるのにうっかり見のがす確率
export const CPU_LEVELS = {
  easy: { name: 'やさしい', rate: 0.3, pick: 'random', miss: 0.3 },
  normal: { name: 'ふつう', rate: 0.5, pick: 'lean', miss: 0 },
  hard: { name: 'つよい', rate: 0.75, pick: 'hard', miss: 0 },
};
let lv = CPU_LEVELS.normal;
export function setCpuLevel(k) { lv = CPU_LEVELS[k] || CPU_LEVELS.normal; }

// 次にすること1つ（なければ ターン終わり）
export function cpuNext(g, ci) {
  const me = g.players[ci];
  const foe = g.players[opp(ci)];

  // 1) 出せるカード：高いものから
  const playable = me.hand
    .filter((h) => canPlay(g, ci, h.uid).ok)
    .map((h) => ({ h, c: CARD[h.id] }))
    .filter(({ c }) => c.fx !== 'fuse' && worthPlaying(g, ci, c)) // ゆうごうは攻撃のあとで（下の 3）
    .sort((a, b) => b.c.cost - a.c.cost);
  if (playable.length) {
    const { h, c } = playable[0];
    let target = null;
    if (c.target === 'evoBase') {
      // しんか：いちばん弱いクリーチャーに重ねる（まだ攻撃していないものを先に）
      const ts = validTargets(g, ci, c).map((u) => findCreature(g, u).c).sort((a, b) => (a.attacks || 0) - (b.attacks || 0) || atkOf(a) - atkOf(b));
      target = ts[0].uid;
    } else if (c.target) {
      const ts = validTargets(g, ci, c).map((u) => findCreature(g, u).c);
      if (c.fx === 'defUp') ts.sort((a, b) => defOf(a) - defOf(b));
      else if (c.fx === 'swap') ts.sort((a, b) => (defOf(b) - atkOf(b)) - (defOf(a) - atkOf(a))); // 守備のほうが大きいものを攻撃むきに
      else ts.sort((a, b) => atkOf(b) - atkOf(a));
      target = c.fx === 'boost' ? ts.find((x) => canAttack(g, ci, x.uid))?.uid ?? ts[0].uid : ts[0].uid;
    }
    return { type: 'play', uid: h.uid, target };
  }

  // 2) 攻撃：勝てる相手か、直接攻撃
  // 相手がわなをふせていたら、弱いものから攻撃する（やさしいCPUは気にしない）
  const order = foe.trap && lv.pick !== 'random' ? me.field.slice().sort((a, b) => atkOf(a) - atkOf(b)) : me.field;
  for (const c of order) {
    if (!canAttack(g, ci, c.uid)) continue;
    if (lv.miss && Math.random() < lv.miss) continue; // やさしい：ときどき見のがす
    const ts = attackTargets(g, ci, c.uid);
    if (ts.includes('life')) return { type: 'attack', uid: c.uid, target: 'life' }; // 【すりぬけ】は いつも直接
    // 守備力より攻撃力が大きい相手のうち、いちばん強いもの
    const mine = atkOf(c);
    const foes = ts.map((u) => findCreature(g, u).c).sort((a, b) => atkOf(b) - atkOf(a));
    const beat = foes.find((f) => defOf(f) < mine);
    if (beat) return { type: 'attack', uid: c.uid, target: beat.uid };
    // 【あいうち】勝てない相手のうち、いちばん強いものに ぶつける
    if (CARD[c.id].ab === 'slayer' && foes.length && atkOf(foes[0]) >= 1500) return { type: 'attack', uid: c.uid, target: foes[0].uid };
  }
  // 2') 1体では勝てないとき：2〜3体でいっしょに攻撃（やさしいCPUは使わない）
  if (lv.pick !== 'random' && foe.field.length) {
    const able = me.field.filter((c) => canAttack(g, ci, c.uid)).sort((a, b) => atkOf(b) - atkOf(a));
    const foes = attackTargets(g, ci).map((u) => findCreature(g, u).c).sort((a, b) => atkOf(b) - atkOf(a));
    for (const n of [2, 3]) {
      if (able.length < n) break;
      const team = able.slice(0, n);
      const sum = team.reduce((x, c) => x + atkOf(c), 0);
      const beat = foes.find((f) => defOf(f) < sum);
      if (beat) return { type: 'attack', uid: team[0].uid, target: beat.uid, helpers: team.slice(1).map((c) => c.uid) };
    }
  }
  // 3) ゆうごう：攻撃が終わってから。相手にたおせない強いクリーチャーがいるか、場が4体以上のとき、弱い2体を合体
  const fuse = me.hand.find((h) => CARD[h.id].fx === 'fuse' && canPlay(g, ci, h.uid).ok);
  if (fuse && lv.pick !== 'random') {
    const mine = me.field.slice().sort((a, b) => atkOf(a) - atkOf(b));
    const top = Math.max(...mine.map(atkOf));
    const wall = foe.field.some((f) => defOf(f) >= top);
    if (mine.length >= 4 || (wall && mine.length >= 2)) return { type: 'play', uid: fuse.uid, target: mine[0].uid, target2: mine[1].uid };
  }
  return { type: 'end' };
}

function worthPlaying(g, ci, c) {
  const me = g.players[ci];
  if (c.type === 'creature') return !isEvo(c) || validTargets(g, ci, c).some((u) => atkOf(findCreature(g, u).c) < c.atk); // しんか：自分より弱いものがいるとき
  switch (c.fx) {
    case 'heal': return me.life <= (g.lifeMax || 4000) * 0.75;
    case 'barrier': return !me.barrier;
    case 'aim': return me.field.some((x) => canAttack(g, ci, x.uid));
    case 'boost': return me.field.some((x) => canAttack(g, ci, x.uid));
    case 'swap': return me.field.some((x) => defOf(x) > atkOf(x) + 300);
    case 'allWeak': case 'allSeal': return g.players[opp(ci)].field.length >= 1;
    case 'teamUp': return me.field.filter((x) => canAttack(g, ci, x.uid)).length >= 2;
    case 'field': return !(g.field && g.field.by === ci) && me.field.some((x) => CARD[x.id].s === c.s || CARD[x.id].s2 === c.s);
    default: return true;
  }
}

// 問題えらび：やさしい＝てきとう、ふつう＝答えが長い（むずかしそうな）ものを少し選びやすく、つよい＝いちばん長いもの
export function cpuPick(choices) {
  if (lv.pick === 'random') return Math.floor(Math.random() * choices.length);
  if (lv.pick === 'hard') return choices.reduce((best, q, i) => (q.a.length > choices[best].a.length ? i : best), 0);
  const w = choices.map((q) => 1 + q.a.length / 4);
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
  return 0;
}

export function cpuAnswer(q) {
  return Math.random() < lv.rate ? showAnswer(q) : null;
}
