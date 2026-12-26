// 新しい型（カードの種類）ごとの強さ：前の160枚のおまかせデッキに、その型を各教科2枚ずつ入れて、入れていないデッキと戦わせる
//   node scripts/sim-frame.js 1500 c29 c30 s13 …（何も書かないと第3弾ぜんぶ）
import { newGame, playCard, attack, pickQuestion, answer, needsAnswer, resolve, endTurn } from '../js/game.js';
import { cpuNext, cpuPick, cpuAnswer } from '../js/cpu.js';
import { fresh, autoDeck, MAX_COPY } from '../js/collection.js';
import { CARDS, CARD } from '../js/cards.js';

const N = Number(process.argv[2] || 1000);
const frames = process.argv.slice(3).length ? process.argv.slice(3) : ['c29', 'c30', 'c31', 'c32', 'c33', 'c34', 's13', 's14', 's15', 's16'];
const NEW = /c(29|3[0-4])$|s1[3-6]$/;
const V160 = fresh(); for (const c of CARDS) if (!NEW.test(c.id)) V160.own[c.id] = MAX_COPY;
const SUBJ = ['算', '社', '理', '国'];
const PRE = { 算: 'sa', 社: 'sh', 理: 'ri', 国: 'ko' };

function play(decks, subjects, first, count) {
  const g = newGame({ seed: (Math.random() * 2 ** 32) >>> 0, names: ['A', 'B'], subjects, first, decks });
  let guard = 0;
  while (g.phase !== 'over') {
    if (++guard > 5000) throw new Error('終わらない');
    if (g.duel) {
      const d = g.duel;
      if (d.step === 'pick') pickQuestion(g, d.by, cpuPick(d.choices));
      else if (d.step === 'answer') { for (const pi of [0, 1]) if (needsAnswer(g, pi)) answer(g, pi, cpuAnswer(d.q)); }
      else { if (count) for (const l of d.outcome.lines) for (const k of Object.keys(count)) if (l.includes(k)) count[k]++; resolve(g); }
      continue;
    }
    const a = cpuNext(g, g.active);
    const ok = a.type === 'play' ? playCard(g, g.active, a.uid, a.target, a.target2) : a.type === 'attack' ? attack(g, g.active, a.uid, a.target, a.helpers) : endTurn(g, g.active);
    if (!ok) throw new Error('できない行動: ' + JSON.stringify(a));
  }
  return g.winner;
}

for (const fr of frames) {
  let win = 0, games = 0;
  const count = { 'ゆうごう！': 0, 'わな「': 0, 'フィールド「': 0, 'あいうち！': 0 };
  for (let k = 0; k < N; k++) {
    const s = SUBJ.slice().sort(() => Math.random() - 0.5);
    const subjects = [s.slice(0, 2), SUBJ.slice().sort(() => Math.random() - 0.5).slice(0, 2)];
    const a = autoDeck(V160, subjects[0]);
    // 同じ教科の、マナが近いカードと入れかえる（2枚ずつ）
    for (const sj of subjects[0]) {
      const id = PRE[sj] + fr;
      for (let n = 0; n < 2; n++) {
        const cand = a.map((x, i) => [x, i]).filter(([x]) => CARD[x].s === sj && !NEW.test(x) && CARD[x].type === CARD[id].type);
        const pool = cand.length ? cand : a.map((x, i) => [x, i]).filter(([x]) => CARD[x].s === sj && !NEW.test(x));
        pool.sort((p, q) => Math.abs(CARD[p[0]].cost - CARD[id].cost) - Math.abs(CARD[q[0]].cost - CARD[id].cost) || Math.random() - 0.5);
        a[pool[0][1]] = id;
      }
    }
    const w = play([a, autoDeck(V160, subjects[1])], subjects, k % 2, count);
    if (w === 0) win++; if (w !== -1) games++;
  }
  const c = CARD['sa' + fr];
  console.log(`${fr} ${(c.ab || c.fx).padEnd(10)} 勝ち ${(win / games * 100).toFixed(1)}%   1試合あたり ${Object.entries(count).filter(([, v]) => v).map(([k, v]) => `${k} ${(v / N).toFixed(2)}`).join(' ')}`);
}
