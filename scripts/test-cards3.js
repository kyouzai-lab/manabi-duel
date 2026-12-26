// 第3弾（ゆうごう・しんか・わな・フィールド・新しい特技）のルールの小さいテスト
//   node scripts/test-cards3.js
import * as G from '../js/game.js';
import { CARD, CARDS, FUSIONS } from '../js/cards.js';
import { showAnswer } from '../js/judge.js';
import { rarity, fresh, openPack, autoDeck, deckOk, MAX_COPY, markFused, hasFused } from '../js/collection.js';

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`NG ${name}\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`); }
};

// 手札・場をからにして、マナ8ではじめる（A＝0 が算・国、B＝1 が社・理。Aの番）
const mk = () => {
  const g = G.newGame({ seed: 7, names: ['A', 'B'], subjects: [['算', '国'], ['社', '理']], first: 0 });
  for (const p of g.players) { p.hand = []; p.field = []; p.mana = 8; p.manaMax = 8; }
  return g;
};
const hand = (g, pi, id) => { const h = { uid: g.uid++, id }; g.players[pi].hand.push(h); return h.uid; };
const put = (g, pi, id, extra = {}) => {
  const c = { uid: g.uid++, id, atk: CARD[id].atk, def: CARD[id].def, boost: 0, tired: false, bornTurn: 0, seal: null, revived: false, ...extra };
  g.players[pi].field.push(c); return c;
};
// いまの対決を最後まで進める。atk＝出した側が正解するか、def＝相手が正解するか
const run = (g, atk, def) => {
  if (g.duel.step === 'pick') G.pickQuestion(g, g.duel.by, 0);
  const d = g.duel, right = showAnswer(d.q);
  if (d.kind === 'attack') { G.answer(g, d.by, atk ? right : null); G.answer(g, 1 - d.by, def ? right : null); }
  else G.answer(g, d.answerer, (d.answerer === d.by ? atk : def) ? right : null);
  const lines = g.duel.outcome.lines.slice();
  G.resolve(g);
  return lines;
};
const ids = (g, pi) => g.players[pi].field.map((c) => c.id);
const turnToB = (g) => { G.endTurn(g, 0); g.players[1].mana = 8; };

// ---------- ゆうごう ----------
{ // 同じ教科・正解：合計＋500
  const g = mk(); const a = put(g, 0, 'sac1'), b = put(g, 0, 'sac3'); const sp = hand(g, 0, 'sas13');
  eq('ゆうごう 1体だけ指定はだめ', G.playCard(g, 0, sp, a.uid, a.uid), false);
  eq('ゆうごう 出せる', G.playCard(g, 0, sp, a.uid, b.uid), true);
  run(g, true, false);
  const f = g.players[0].field;
  eq('同じ教科→きわみ', [f.length, f[0].id, f[0].atk, f[0].def], [1, 'saf1', 600 + 1000 + 500, 400 + 600 + 500]);
  eq('ゆうごうの記録', g.fused[0], ['saf1']);
  eq('マナ −2', g.players[0].mana, 6);
  eq('出たターンは攻撃できない', G.canAttack(g, 0, f[0].uid), false);
}
{ // ちがう教科・まちがい：合計のまま
  const g = mk(); const a = put(g, 0, 'koc1'), b = put(g, 0, 'sac3'); const sp = hand(g, 0, 'kos13');
  G.playCard(g, 0, sp, a.uid, b.uid); run(g, false, false);
  const f = g.players[0].field[0];
  eq('ちがう教科→ふたつの力', [f.id, f.atk, f.def], ['fkosa', 1600, 1000]);
  // 攻撃の問題：2教科から2つずつ
  f.bornTurn = 0; put(g, 1, 'shc5');
  G.attack(g, 0, f.uid, g.players[1].field[0].uid);
  eq('ふたつの力 4問', g.duel.choices.map((q) => q.s), ['国', '国', '算', '算']);
}
{ // たね：＋500
  const g = mk(); const a = put(g, 0, 'sac29'), b = put(g, 0, 'sac1'); const sp = hand(g, 0, 'sas13');
  G.playCard(g, 0, sp, a.uid, b.uid); run(g, true, false);
  const f = g.players[0].field[0];
  eq('たね', [f.atk, f.def], [600 + 600 + 500 + 500, 600 + 400 + 500 + 500]);
}
{ // 1体しかいないと出せない
  const g = mk(); put(g, 0, 'sac1'); const sp = hand(g, 0, 'sas13');
  eq('ゆうごう 1体では出せない', G.canPlay(g, 0, sp).ok, false);
}
{ // きわみ：5問・まもり無視
  const g = mk(); const a = put(g, 0, 'sac1'), b = put(g, 0, 'sac3'); const sp = hand(g, 0, 'sas13');
  G.playCard(g, 0, sp, a.uid, b.uid); run(g, true, false);
  const f = g.players[0].field[0]; f.bornTurn = 0;
  const guard = put(g, 1, 'shc5'), other = put(g, 1, 'shc3');
  eq('きわみ まもり無視', G.attackTargets(g, 0, f.uid).sort(), [guard.uid, other.uid].sort());
  G.attack(g, 0, f.uid, other.uid);
  eq('きわみ 5問', g.duel.choices.length, 5);
}
{ // ふたつの力：たおされたら材料の強いほうがもどる
  const g = mk(); const a = put(g, 0, 'koc1'), b = put(g, 0, 'sac3'); const sp = hand(g, 0, 'kos13');
  G.playCard(g, 0, sp, a.uid, b.uid); run(g, false, false); // 1600/1000
  turnToB(g);
  const big = put(g, 1, 'shc13'); // 3100
  G.attack(g, 1, big.uid, g.players[0].field[0].uid); run(g, true, true);
  eq('ゆうごうがとけて強いほうがもどる', [ids(g, 0), g.players[0].field[0].atk, g.players[0].field[0].uid], [['sac3'], 1000, b.uid]);
}
{ // ゆうごう体のコピーは、いまの攻守で
  const g = mk(); const a = put(g, 0, 'sac1'), b = put(g, 0, 'sac3'); const sp = hand(g, 0, 'sas13');
  G.playCard(g, 0, sp, a.uid, b.uid); run(g, false, false); // 1600/1000
  turnToB(g);
  const cp = hand(g, 1, 'shs11');
  G.playCard(g, 1, cp, g.players[0].field[0].uid); run(g, true, false); // A がまちがえる→そのままのコピー
  const c = g.players[1].field[0];
  eq('ゆうごう体のコピー', [c.id, c.atk, c.def, !!c.clone], ['saf1', 1600, 1000, true]);
}

// ---------- しんか ----------
{
  const g = mk(); const base = put(g, 0, 'sac1', { bornTurn: g.turn }); put(g, 0, 'koc1'); const ev = hand(g, 0, 'sac30');
  eq('しんか ねらえるのは同じ教科だけ', G.validTargets(g, 0, CARD.sac30), [base.uid]);
  eq('しんか 出す', G.playCard(g, 0, ev, base.uid), true);
  const f = g.players[0].field;
  eq('しんか 重なる', [f.length, f[0].id, f[0].atk, f[0].def, f[0].uid], [2, 'sac30', CARD.sac30.atk, CARD.sac30.def, ev]);
  eq('しんか すぐ攻撃できる', G.canAttack(g, 0, ev), true);
}
{ // 同じ教科がいないと出せない・場がいっぱいでも出せる
  const g = mk(); put(g, 0, 'koc1'); const ev = hand(g, 0, 'sac30');
  eq('しんか 教科ちがいは出せない', G.canPlay(g, 0, ev).ok, false);
  for (let i = 0; i < 4; i++) put(g, 0, 'sac1');
  eq('しんか 場がいっぱいでも出せる', [g.players[0].field.length, G.canPlay(g, 0, ev).ok], [5, true]);
}
{ // 攻撃したあとのクリーチャーに重ねても、もう攻撃できない
  const g = mk(); const base = put(g, 0, 'sac1', { attacks: 1, tired: true }); const ev = hand(g, 0, 'sac30');
  G.playCard(g, 0, ev, base.uid);
  eq('しんか 攻撃ずみは攻撃できない', G.canAttack(g, 0, ev), false);
}
{ // 大しんか：下の半分をもらう
  const g = mk(); const base = put(g, 0, 'sac3'); const ev = hand(g, 0, 'sac34');
  G.playCard(g, 0, ev, base.uid);
  const c = g.players[0].field[0];
  eq('大しんか', [c.atk, c.def], [CARD.sac34.atk + 500, CARD.sac34.def + 300]);
}

// ---------- わな ----------
{ // おとしあな：正解→攻撃0・手札にもどる（しんかは下のカードも）
  const g = mk(); const base = put(g, 0, 'sac1'); const ev = hand(g, 0, 'sac30'); G.playCard(g, 0, ev, base.uid);
  g.players[1].trap = { uid: 999, id: 'shs14' };
  G.attack(g, 0, ev, 'life');
  const lines = run(g, true, true);
  eq('おとしあな 正解', [g.players[1].life, ids(g, 0), g.players[0].hand.map((h) => h.id), g.players[1].trap], [4000, [], ['sac30', 'sac1'], null]);
  eq('おとしあな 説明', lines[0].includes('空ぼりのわな'), true);
}
{ // おとしあな：まちがい→攻撃力半分
  const g = mk(); const a = put(g, 0, 'sac3'); g.players[1].trap = { uid: 999, id: 'shs14' };
  G.attack(g, 0, a.uid, 'life'); run(g, true, false);
  eq('おとしあな まちがい', [g.players[1].life, ids(g, 0), g.players[1].trap], [4000 - 500, ['sac3'], null]);
}
{ // おとしあな：ゆうごう体は とけて材料が手札へ
  const g = mk(); const a = put(g, 0, 'koc1'), b = put(g, 0, 'sac3'); const sp = hand(g, 0, 'kos13');
  G.playCard(g, 0, sp, a.uid, b.uid); run(g, false, false);
  const f = g.players[0].field[0]; f.bornTurn = 0;
  g.players[1].trap = { uid: 999, id: 'ris14' };
  G.attack(g, 0, f.uid, 'life'); run(g, true, true);
  eq('おとしあな ゆうごう体', [ids(g, 0), g.players[0].hand.map((h) => h.id).sort()], [[], ['koc1', 'sac3']]);
}
{ // はね返し：正解→全部はね返す／まちがい→半分ずつ
  const g = mk(); const a = put(g, 0, 'sac3'); g.players[1].trap = { uid: 999, id: 'shs15' };
  G.attack(g, 0, a.uid, 'life'); run(g, true, true); // 1000 → 守り正解で 500 → 全部はね返す
  eq('はね返し 正解', [g.players[0].life, g.players[1].life, g.players[1].trap], [3500, 4000, null]);
  const g2 = mk(); const a2 = put(g2, 0, 'sac3'); g2.players[1].trap = { uid: 999, id: 'shs15' };
  G.attack(g2, 0, a2.uid, 'life'); run(g2, true, false); // 1000 → 半分ずつ
  eq('はね返し まちがい', [g2.players[0].life, g2.players[1].life], [3500, 3500]);
}
{ // はね返し：ライフが減らない攻撃では ひらかない
  const g = mk(); const a = put(g, 0, 'sac1'); put(g, 1, 'shc8'); g.players[1].trap = { uid: 999, id: 'shs15' };
  G.attack(g, 0, a.uid, g.players[1].field[0].uid); run(g, true, true);
  eq('はね返し ひらかない', !!g.players[1].trap, true);
}
{ // ふせる・1まいまで・わなやぶり
  const g = mk(); const t1 = hand(g, 0, 'sas14'), t2 = hand(g, 0, 'kos15');
  eq('わな ふせる', [G.playCard(g, 0, t1), g.players[0].trap.id, g.duel, g.log[g.log.length - 1].includes('ひっかけ')], [true, 'sas14', null, false]);
  eq('わな 2まい目はだめ', G.canPlay(g, 0, t2).ok, false);
  turnToB(g);
  const u = hand(g, 1, 'shc31'); G.playCard(g, 1, u);
  eq('わなやぶり', g.players[0].trap, null);
}

// ---------- フィールド ----------
{
  const g = mk(); const a = put(g, 0, 'sac1'), k = put(g, 0, 'koc1'); const e = put(g, 1, 'shc1'); const f = hand(g, 0, 'sas16');
  G.playCard(g, 0, f); run(g, true, false);
  eq('フィールド 正解 +300', [g.field.id, g.field.n, G.atkOf(a), G.atkOf(k), G.atkOf(e)], ['sas16', 300, 900, 600, 600]);
  turnToB(g);
  const f2 = hand(g, 1, 'shs16'); G.playCard(g, 1, f2); run(g, false, false);
  eq('フィールド 上書き・まちがい +150', [g.field.id, g.field.n, G.atkOf(a), G.atkOf(e)], ['shs16', 150, 600, 750]);
}

// ---------- すりぬけ・あいうち ----------
{
  const g = mk(); const s = put(g, 0, 'sac32'); const wall = put(g, 1, 'shc12');
  eq('すりぬけ 直接もねらえる', G.attackTargets(g, 0, s.uid), [wall.uid, 'life']);
  G.attack(g, 0, s.uid, 'life'); run(g, true, false);
  eq('すりぬけ ダメージ', g.players[1].life, 4000 - 800);
}
{
  const g = mk(); const s = put(g, 0, 'sac33'); const wall = put(g, 1, 'shc12'); // 守備 2300
  G.attack(g, 0, s.uid, wall.uid); run(g, true, true);
  eq('あいうち 正解', [ids(g, 0), ids(g, 1), g.players[0].life], [[], [], 4000]);
  const g2 = mk(); const s2 = put(g2, 0, 'sac33'); const w2 = put(g2, 1, 'shc12');
  G.attack(g2, 0, s2.uid, w2.uid); run(g2, false, true);
  eq('あいうち まちがい', [ids(g2, 0), ids(g2, 1), g2.players[0].life], [['sac33'], ['shc12'], 4000 - (CARD.shc12.def - CARD.sac33.atk / 2)]);
}

// ---------- カード集め ----------
{
  eq('枚数', [CARDS.length, FUSIONS.length], [200, 10]);
  eq('レア度', [rarity('sac29'), rarity('sac34'), rarity('sas13'), rarity('saf1'), rarity('fkosa')], ['R', 'SR', 'R', 'F', 'F']);
  const col = fresh(); let seen = new Set();
  for (let i = 0; i < 400; i++) for (const x of openPack(col, '算', 5)) seen.add(x.id);
  eq('パックに ゆうごう体は入らない', [...seen].some((id) => CARD[id].fusion), false);
  eq('パックに第3弾が入る', ['sac29', 'sac34', 'sas13', 'sas16'].every((id) => seen.has(id)), true);
  const full = fresh(); for (const c of CARDS) full.own[c.id] = MAX_COPY;
  const deck = autoDeck(full, ['算', '国']);
  eq('おまかせデッキ', [deck.length, deckOk(full, ['算', '国'], deck), deck.some((id) => CARD[id].fusion)], [30, true, false]);
  eq('ゆうごうの登録', [markFused(col, 'saf1'), hasFused(col, 'saf1'), markFused(col, 'saf1'), markFused(col, 'sac1')], [true, true, false, false]);
}

console.log(`${pass} 個OK・${fail} 個NG`);
process.exit(fail ? 1 : 0);
