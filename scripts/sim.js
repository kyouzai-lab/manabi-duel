// CPUどうしで何試合も回して、ルールがこわれないか・1試合の長さを見る
import { newGame, playCard, attack, pickQuestion, answer, needsAnswer, resolve, endTurn } from '../js/game.js';
import { cpuNext, cpuPick, cpuAnswer } from '../js/cpu.js';
import { fresh, autoDeck, MAX_COPY } from '../js/collection.js';
import { CARDS } from '../js/cards.js';

// デッキ：random=いまのランダム（カード集めなし） / base=基本カードだけ / old=前の80枚ぜんぶ / v120=第2弾より前の120枚ぜんぶ / v160=第3弾より前の160枚ぜんぶ / new3=基本＋第3弾だけ / full=200枚ぜんぶそろった
//   node scripts/sim.js 500 base full  … A は基本カードだけ、B は全部そろった
//   TURNS=10 node scripts/sim.js 500 full full  … みじかい試合（10ターン）
const MODE = [process.argv[3] || 'random', process.argv[4] || process.argv[3] || 'random'];
const FULL = fresh(); for (const c of CARDS) FULL.own[c.id] = MAX_COPY;
const BASE = fresh();
const OLD = fresh(); for (const c of CARDS) if (!c.pack) OLD.own[c.id] = MAX_COPY; // パック用（2026-11-29）より前の80枚
const V120 = fresh(); for (const c of CARDS) if (!/c2[2-8]$|s1[0-2]$/.test(c.id)) V120.own[c.id] = MAX_COPY; // 第2弾（2026-12-02）より前
const V160 = fresh(); for (const c of CARDS) if (!/c(29|3[0-4])$|s1[3-6]$/.test(c.id)) V160.own[c.id] = MAX_COPY; // 第3弾（2026-12-25）より前
const NEW3 = fresh(); for (const c of CARDS) if (/c(29|3[0-4])$|s1[3-6]$/.test(c.id)) NEW3.own[c.id] = MAX_COPY; // 基本＋第3弾だけ
const deckFor = (mode, subj) => (mode === 'random' ? null : autoDeck(mode === 'full' ? FULL : mode === 'old' ? OLD : mode === 'v120' ? V120 : mode === 'v160' ? V160 : mode === 'new3' ? NEW3 : BASE, subj));

const SUBJ = ['算', '社', '理', '国'];
const N = Number(process.argv[2] || 300);
const stats = { turns: [], questions: [], ends: { life: 0, turns: 0 }, firstWins: 0, draws: 0, aWins: 0 };

for (let k = 0; k < N; k++) {
  const pick2 = () => { const s = SUBJ.slice().sort(() => Math.random() - 0.5); return s.slice(0, 2); };
  const subjects = [pick2(), pick2()];
  const g = newGame({ seed: (Math.random() * 2 ** 32) >>> 0, names: ['A', 'B'], subjects, first: k % 2, decks: [deckFor(MODE[0], subjects[0]), deckFor(MODE[1], subjects[1])], turns: Number(process.env.TURNS) || 20 });
  let guard = 0;
  while (g.phase !== 'over') {
    if (++guard > 5000) throw new Error('終わらない');
    if (g.duel) {
      const d = g.duel;
      if (d.step === 'pick') pickQuestion(g, d.by, cpuPick(d.choices));
      else if (d.step === 'answer') { for (const pi of [0, 1]) if (needsAnswer(g, pi)) answer(g, pi, cpuAnswer(d.q)); }
      else resolve(g);
      continue;
    }
    const a = cpuNext(g, g.active);
    let ok;
    if (a.type === 'play') ok = playCard(g, g.active, a.uid, a.target, a.target2);
    else if (a.type === 'attack') ok = attack(g, g.active, a.uid, a.target, a.helpers);
    else ok = endTurn(g, g.active);
    if (!ok) throw new Error('できない行動: ' + JSON.stringify(a));
  }
  stats.turns.push(g.turn);
  stats.questions.push(g.history.length);
  stats.ends[g.endReason]++;
  if (g.winner === -1) stats.draws++; else if (g.winner === g.first) stats.firstWins++;
  if (g.winner === 0) stats.aWins++;
}
const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(`デッキ A=${MODE[0]} B=${MODE[1]}  Aの勝ち ${(stats.aWins / N * 100).toFixed(0)}%`);
console.log(`${N}試合  平均ターン ${avg(stats.turns)}  平均の出題 ${avg(stats.questions)}問`);
console.log(`ライフ0で決着 ${stats.ends.life}  ターン切れで決着 ${stats.ends.turns}  先攻の勝ち ${(stats.firstWins / N * 100).toFixed(0)}%  引き分け ${stats.draws}`);
