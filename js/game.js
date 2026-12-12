// 対戦のルール（画面とは切りはなす。オンラインでも同じものを2台で動かす）
import { makeRng, shuffle } from './rng.js';
import { CARD, buildDeck, SUBJECTS } from './cards.js';
import { QUESTIONS } from '../data/questions.js';
import { isCorrect } from './judge.js';

export const LIFE = 4000;
export const MANA_MAX = 8;
export const FIELD_MAX = 5;
export const TURN_LIMIT = 20; // それぞれ10回ずつ
export const TURN_SHORT = 10; // みじかい試合（それぞれ5回ずつ）
// みじかい試合は、ライフを少なく・マナを2つ多くして、10ターンでも決着がつきやすくする（sim で6割がライフ0で決着）
export const SHORT_LIFE = 3000;
export const SHORT_MANA = 2;
export const HAND_START = 4;
export const PICK_SEC = 15;
export const ANSWER_SEC = 12;

const r50 = (n) => Math.round(n / 50) * 50;

// decks：それぞれのデッキ（カード id 30枚）。ないときは教科からランダムに組む
export function newGame({ seed, names, subjects, first, decks, turns }) {
  const rand = makeRng(seed);
  const g = {
    rand, turn: 1, active: first, first, phase: 'main', duel: null, turnLimit: turns === TURN_SHORT ? TURN_SHORT : TURN_LIMIT,
    log: [], uid: 1, used: {}, history: [], winner: null, endReason: '',
    players: [],
  };
  g.lifeMax = g.turnLimit === TURN_SHORT ? SHORT_LIFE : LIFE;
  for (let i = 0; i < 2; i++) {
    const ids = decks?.[i]?.length ? decks[i].filter((id) => CARD[id]) : buildDeck(subjects[i], rand);
    const deck = shuffle(ids.map((id) => ({ uid: g.uid++, id })), rand);
    g.players.push({ name: names[i], subjects: subjects[i], life: g.lifeMax, mana: 0, manaMax: 0, deck, hand: [], field: [], turns: 0, barrier: 0, aim: 0, manaNext: 0 });
  }
  for (let i = 0; i < 2; i++) {
    const n = HAND_START + (i === first ? 0 : 1); // 後攻は1枚多い
    for (let k = 0; k < n; k++) draw(g, i);
  }
  startTurn(g, true);
  return g;
}

// ---------- 小さな道具 ----------
export const opp = (i) => 1 - i;
const P = (g, i) => g.players[i];
function log(g, text) { g.log.push(text); if (g.log.length > 40) g.log.shift(); }
function draw(g, i) {
  const p = P(g, i);
  const c = p.deck.shift();
  if (c) p.hand.push(c);
  return c;
}
export function findCreature(g, uid) {
  for (let i = 0; i < 2; i++) {
    const c = P(g, i).field.find((x) => x.uid === uid);
    if (c) return { c, owner: i };
  }
  return null;
}
// いまの攻撃力（呪文の＋と、ふういんの半分をふくむ）
export function atkOf(c) {
  let p = c.atk + (c.boost || 0) + (c.aura || 0);
  if (c.seal === 'half') p = p / 2;
  return Math.max(0, r50(p));
}
export const defOf = (c) => Math.max(0, c.def);
export const powerOf = atkOf;

// 【おうえん】場にいる「おうえん」の数だけ、ほかの味方の攻撃力 +300。場が変わるたびに計算しなおす
function refreshAura(g) {
  for (const p of g.players) {
    const cheer = p.field.filter((c) => CARD[c.id].ab === 'cheer');
    for (const c of p.field) c.aura = 300 * cheer.filter((x) => x.uid !== c.uid).length;
  }
}
// 場からとりのぞく。【ふっかつ】は1回だけ手札にもどる
function removeCreature(g, owner, uid) {
  const p = P(g, owner);
  const c = p.field.find((x) => x.uid === uid);
  if (!c) return;
  p.field = p.field.filter((x) => x.uid !== uid);
  // 【ばくはつ】たおされたら、相手のクリーチャー全部の守備力 −500
  if (CARD[c.id].ab === 'boom') {
    const o = P(g, opp(owner));
    log(g, `ばくはつ！ 「${CARD[c.id].name}」が ${o.name}のクリーチャー全部の守備力 −500`);
    for (const x of o.field.slice()) { x.def -= 500; if (x.def <= 0) removeCreature(g, opp(owner), x.uid); }
  }
  if (CARD[c.id].ab === 'revive' && !c.revived && !c.clone) {
    p.hand.push({ uid: c.uid, id: c.id, revived: true });
    log(g, `「${CARD[c.id].name}」はふっかつして手札にもどった`);
  }
}

function startTurn(g, isFirst) {
  const p = P(g, g.active);
  p.turns++;
  p.manaMax = Math.min(p.turns + (g.turnLimit === TURN_SHORT ? SHORT_MANA : 0), MANA_MAX);
  p.mana = p.manaMax + (g.active !== g.first && p.turns <= (g.turnLimit === TURN_SHORT ? 1 : 2) ? 1 : 0) + (p.manaNext || 0); // 後攻の1・2ターン目はマナ+1（先攻57%→54%、2026-12-02 sim。みじかい試合は1ターン目だけ：2ターン目もだと先攻39%）。呪文の「マナ＋」もここで足す
  p.manaNext = 0;
  for (const c of p.field) { c.tired = false; c.attacks = 0; }
  if (!isFirst) draw(g, g.active);
  log(g, `${p.name}の番（ターン${g.turn}）`);
}

// ---------- 問題 ----------
function pool(g, s) {
  if (!g.used[s]) g.used[s] = new Set();
  let list = QUESTIONS[s].filter((q) => !g.used[s].has(q.id));
  if (list.length < 6) { g.used[s].clear(); list = QUESTIONS[s].slice(); } // 足りなくなったら出たものから
  return list;
}
function takeQuestions(g, s, n) {
  const list = shuffle(pool(g, s).slice(), g.rand);
  return list.slice(0, n).map((q) => ({ ...q, s }));
}
function markUsed(g, q) { pool(g, q.s); g.used[q.s].add(q.id); }

// ---------- 出せるか・攻撃できるか ----------
export function validTargets(g, pi, card) {
  if (card.target === 'oppCreature') return P(g, opp(pi)).field.map((c) => c.uid);
  if (card.target === 'myCreature') return P(g, pi).field.map((c) => c.uid);
  return null;
}
export function canPlay(g, pi, uid) {
  if (g.phase !== 'main' || g.duel || g.active !== pi) return { ok: false, why: 'いまは出せない' };
  const p = P(g, pi);
  const h = p.hand.find((x) => x.uid === uid);
  if (!h) return { ok: false, why: '' };
  const card = CARD[h.id];
  if (card.cost > p.mana) return { ok: false, why: `マナが足りない（あと${card.cost - p.mana}）` };
  if ((card.type === 'creature' || card.fx === 'copy') && p.field.length >= FIELD_MAX) return { ok: false, why: '場がいっぱい' };
  if (card.target && validTargets(g, pi, card).length === 0) return { ok: false, why: card.target === 'oppCreature' ? '相手の場にクリーチャーがいない' : '自分の場にクリーチャーがいない' };
  if (card.fx === 'aim' && p.aim) return { ok: false, why: 'もう使っている' };
  return { ok: true };
}
export function canAttack(g, pi, uid) {
  if (g.phase !== 'main' || g.duel || g.active !== pi) return false;
  const c = P(g, pi).field.find((x) => x.uid === uid);
  if (!c) return false;
  const max = CARD[c.id].ab === 'twice' ? 2 : 1;
  return (c.attacks || 0) < max && (c.bornTurn !== g.turn || CARD[c.id].ab === 'rush') && c.seal !== 'stop' && c.restTurn !== g.turn;
}
// atkUid：攻撃するクリーチャー（【とびこえ】は まもりを無視できる）
export function attackTargets(g, pi, atkUid = null) {
  const f = P(g, opp(pi)).field;
  if (!f.length) return ['life'];
  const a = atkUid != null ? P(g, pi).field.find((x) => x.uid === atkUid) : null;
  if (a && CARD[a.id].ab === 'leap') return f.map((c) => c.uid);
  const guards = f.filter((c) => CARD[c.id].ab === 'guard');
  return (guards.length ? guards : f).map((c) => c.uid);
}

// 分身・コピー（たおされても ふっかつしない・手札にもどらない）
function cloneOf(g, id, half) {
  const c = CARD[id];
  return { uid: g.uid++, id, atk: half ? r50(c.atk / 2) : c.atk, def: half ? r50(c.def / 2) : c.def, boost: 0, tired: false, bornTurn: g.turn, seal: null, revived: true, clone: true };
}

// ---------- 行動 ----------
export function playCard(g, pi, uid, target = null) {
  const chk = canPlay(g, pi, uid);
  if (!chk.ok) return false;
  const p = P(g, pi);
  const idx = p.hand.findIndex((x) => x.uid === uid);
  const h = p.hand[idx];
  const card = CARD[h.id];
  if (card.target && !validTargets(g, pi, card).includes(target)) return false;
  p.hand.splice(idx, 1);
  p.mana -= card.cost;

  if (card.type === 'creature') {
    p.field.push({ uid: h.uid, id: h.id, atk: card.atk, def: card.def, boost: 0, tired: false, bornTurn: g.turn, seal: null, revived: !!h.revived });
    log(g, `${p.name}は「${card.name}」を出した`);
    if (card.ab === 'heal') { p.life += 500; log(g, `${p.name}のライフ＋500`); }
    if (card.ab === 'draw1') { draw(g, pi); log(g, `${p.name}はカードを1枚引いた`); }
    if (card.ab === 'split' && p.field.length < FIELD_MAX) {
      p.field.push(cloneOf(g, h.id, true));
      log(g, `ぶんしん！「${card.name}」の分身が出た`);
    }
    if (card.ab === 'call' && p.field.length < FIELD_MAX) {
      const k = p.deck.findIndex((x) => CARD[x.id].type === 'creature' && CARD[x.id].cost === 1);
      if (k >= 0) {
        const [x] = p.deck.splice(k, 1);
        p.field.push({ uid: x.uid, id: x.id, atk: CARD[x.id].atk, def: CARD[x.id].def, boost: 0, tired: false, bornTurn: g.turn, seal: null, revived: false });
        log(g, `なかまよび！「${CARD[x.id].name}」が来た`);
      } else log(g, 'なかまよび…山札にマナ1のクリーチャーがいなかった');
    }
    if (card.ab === 'entry') {
      const o = P(g, opp(pi)), s = shield(g, opp(pi), 400, true);
      o.life = Math.max(0, o.life - s.dmg);
      log(g, `でばな！ ${o.name}に ${s.dmg} のダメージ`);
      checkWin(g);
    }
    refreshAura(g);
    return true;
  }

  log(g, `${p.name}は呪文「${card.name}」をつかった`);
  if (card.ask === 'none') {
    if (card.fx === 'aim') p.aim = card.v;
    return true;
  }
  const s = card.s;
  if (card.ask === 'self') {
    const [q] = takeQuestions(g, s, 1);
    markUsed(g, q);
    g.duel = { kind: 'spell', card: card.id, by: pi, answerer: pi, step: 'answer', q, target, s, total: 1, done: 0 };
  } else {
    g.duel = { kind: 'spell', card: card.id, by: pi, answerer: opp(pi), step: 'pick', choices: takeQuestions(g, s, 3), target, s, total: card.count || 1, done: 0 };
  }
  return true;
}

// helpers：いっしょに攻撃するなかま（0〜2体）。いっしょに攻撃は
//  ・相手のクリーチャー1体だけをねらえる（直接攻撃はできない・まもりは無視できない）
//  ・攻撃力は合計。問題は最初にえらんだクリーチャーの教科で1問
//  ・攻撃する側の特技は はたらかない。たおしても こえた分のライフは減らない
//  ・いっしょに攻撃したクリーチャーは、次の自分のターンは休み（攻撃できない）
//  ・攻撃する側が正解したときだけ成功。まちがえたら失敗（何も起きない。休みにはなる）
//    （休みも失敗もなしだと 基本カードだけ対全部そろった が 42%→60% に。休みだけで 53%、両方で 50%、2026-12-08 sim）
export const JOINT_MAX = 3;
export function attack(g, pi, atkUid, target, helpers = []) {
  if (!canAttack(g, pi, atkUid)) return false;
  const hs = [...new Set((helpers || []).filter((u) => u !== atkUid))];
  if (hs.length) {
    if (hs.length > JOINT_MAX - 1 || target === 'life' || hs.some((u) => !canAttack(g, pi, u))) return false;
    if (!attackTargets(g, pi).includes(target)) return false;
  } else if (!attackTargets(g, pi, atkUid).includes(target)) return false;
  const p = P(g, pi);
  const c = p.field.find((x) => x.uid === atkUid);
  const card = CARD[c.id];
  const team = [c, ...hs.map((u) => p.field.find((x) => x.uid === u))];
  for (const x of team) {
    if (hs.length) x.restTurn = g.turn + 2;
    x.attacks = (x.attacks || 0) + 1;
    x.tired = x.attacks >= (CARD[x.id].ab === 'twice' ? 2 : 1);
  }
  let n = hs.length ? 3 : card.ab === 'pick4' ? 4 : card.ab === 'master' ? 5 : 3;
  if (p.aim) { n = Math.max(n, p.aim); p.aim = 0; }
  g.duel = { kind: 'attack', by: pi, answerer: opp(pi), step: 'pick', choices: takeQuestions(g, card.s, n), attacker: atkUid, helpers: hs, target, s: card.s, ans: {} };
  const tName = target === 'life' ? '直接攻撃' : `「${CARD[findCreature(g, target).c.id].name}」`;
  log(g, hs.length ? `${p.name}の${team.map((x) => `「${CARD[x.id].name}」`).join('')}が いっしょに${tName}を攻撃！` : `${p.name}の「${card.name}」が${tName}！`);
  return true;
}
// いっしょに攻撃するなかま（いなくなったものは数えない）
export function helpersOf(g, d) {
  return (d.helpers || []).map((u) => findCreature(g, u)?.c).filter(Boolean);
}

export function pickQuestion(g, pi, index) {
  const d = g.duel;
  if (!d || d.step !== 'pick' || d.by !== pi) return false;
  const q = d.choices[Math.max(0, Math.min(index, d.choices.length - 1))];
  markUsed(g, q);
  d.q = q;
  d.choices = null;
  d.step = 'answer';
  return true;
}

// text が null なら「わからない」か時間ぎれ
// 攻撃のときは攻撃側と守る側の2人とも答える（2人そろったら結果へ）。呪文は answerer だけ
export function answer(g, pi, text) {
  const d = g.duel;
  if (!d || d.step !== 'answer') return false;
  const r = { input: text == null ? '' : String(text), correct: text != null && isCorrect(text, d.q) };
  const card = d.kind === 'attack' ? findCreature(g, d.attacker)?.c.id : d.card;
  const hist = (who, a) => g.history.push({ q: d.q, by: d.by, answerer: who, input: a.input, correct: a.correct, turn: g.turn, kind: d.kind, card });
  if (d.kind === 'attack') {
    if ((pi !== 0 && pi !== 1) || d.ans[pi]) return false;
    d.ans[pi] = r;
    if (!d.ans[0] || !d.ans[1]) return true;
    hist(d.by, d.ans[d.by]); hist(d.answerer, d.ans[d.answerer]);
    d.atkOk = d.ans[d.by].correct;
    d.input = d.ans[d.answerer].input; d.correct = d.ans[d.answerer].correct;
  } else {
    if (d.answerer !== pi) return false;
    d.input = r.input; d.correct = r.correct;
    hist(pi, r);
  }
  d.outcome = computeOutcome(g);
  d.step = 'result';
  return true;
}
// いま pi が答える番か（まだ答えていないか）
export function needsAnswer(g, pi) {
  const d = g.duel;
  return !!d && d.step === 'answer' && (d.kind === 'attack' ? !d.ans[pi] : d.answerer === pi);
}

// ダメージをバリアで減らす（ためしに計算するだけなら consume=false）
function shield(g, who, dmg, consume) {
  const p = P(g, who);
  if (!p.barrier || dmg <= 0) return { dmg, blocked: 0 };
  const blocked = r50(dmg * p.barrier);
  if (consume) p.barrier = 0;
  return { dmg: dmg - blocked, blocked };
}

// 結果を計算する（まだ反映しない）。lines は画面に出す説明
function computeOutcome(g) {
  const d = g.duel;
  const ok = d.correct;
  const by = d.by, other = opp(by);
  const out = { lines: [], fx: [] };
  if (d.kind === 'attack') {
    const a = findCreature(g, d.attacker).c;
    const team = helpersOf(g, d);
    const joint = team.length > 0;
    const ab = joint ? null : CARD[a.id].ab; // いっしょに攻撃は 攻撃する側の特技なし
    // 【ぎゃくてん】自分のライフが相手より少ないと攻撃力2倍
    const back = ab === 'comeback' && P(g, by).life < P(g, other).life;
    const full = joint ? team.reduce((n, x) => n + atkOf(x), atkOf(a)) : atkOf(a) * (back ? 2 : 1);
    if (back) out.lines.push(`ぎゃくてん！攻撃力2倍`);
    if (joint) out.lines.push(`${team.length + 1}体でいっしょに攻撃！ 攻撃力の合計 ${full}`);
    const master = ab === 'master';
    const t0 = d.target !== 'life' ? findCreature(g, d.target)?.c : null;
    // 【はねかえし】守る側が正解したら、その攻撃は0
    if (ok && t0 && CARD[t0.id].ab === 'reflect') {
      out.atkFull = full; out.atkP = 0;
      out.lines.push(`はねかえし！「${CARD[t0.id].name}」が攻撃を0にした`);
      return out;
    }
    // 攻撃側がまちがえたら攻撃力は半分（正解ならそのまま）
    const aOk = d.atkOk;
    // 【いちかばちか】正解で2倍・まちがえたら0
    const kake = ab === 'kake';
    // いっしょに攻撃：攻撃する側がまちがえたら失敗（何も起きない）
    if (joint && !aOk) {
      out.atkFull = full; out.atkP = 0;
      out.lines.push('まちがえたので、いっしょに攻撃は失敗…（何も起きない）');
      return out;
    }
    const atkP = kake ? (aOk ? full * 2 : 0) : aOk ? full : r50(master ? full * 3 / 4 : full / 2);
    out.atkFull = full; out.atkP = atkP;
    if (kake) out.lines.push(aOk ? `いちかばちか成功！攻撃力 ${full} → ${atkP}（2倍）` : `いちかばちか失敗…攻撃力 ${full} → 0`);
    else out.lines.push(aOk ? `攻撃力 ${full}（そのまま）` : `攻撃力 ${full} → ${atkP}（${master ? '3/4' : '半分'}）`);
    // 【まなび】守りで正解したら、ずっと攻守 +200
    if (ok && t0 && CARD[t0.id].ab === 'study') { out.fx.push({ t: 'study', uid: t0.uid, n: 200 }); out.lines.push(`まなび！「${CARD[t0.id].name}」の攻撃力と守備力 ＋200`); }
    // 【こおらせ】相手がまちがえたら、相手のいちばん強いクリーチャーは次のターン攻撃できない
    if (!ok && ab === 'freeze') {
      const foes = P(g, other).field.slice().sort((x, y) => atkOf(y) - atkOf(x));
      if (foes.length) { out.fx.push({ t: 'seal', uid: foes[0].uid, mode: 'stop' }); out.lines.push(`こおらせ！「${CARD[foes[0].id].name}」は次のターン攻撃できない`); }
    }
    // 【せいちょう】相手がまちがえたら、ずっと攻撃力 +300
    if (!ok && ab === 'grow') { out.fx.push({ t: 'grow', uid: a.uid, n: 300 }); out.lines.push(`せいちょう！「${CARD[a.id].name}」の攻撃力 ＋300`); }
    const dmgLine = (who, n) => { const s = shield(g, who, n, false); return `${P(g, who).name}に ${s.dmg} のダメージ` + (s.blocked ? `（バリアで −${s.blocked}）` : ''); };
    if (d.target === 'life') {
      // 直接攻撃：守る側が正解したらダメージ半分
      const dmg = ok ? r50(atkP / 2) : atkP;
      if (ok) out.lines.push(`守りの正解！ダメージ ${atkP} → ${dmg}（半分）`);
      out.fx.push({ t: 'dmg', who: other, n: dmg });
      out.lines.push(dmgLine(other, dmg));
    } else {
      // 攻撃されたクリーチャーは守備力で受ける
      const t = findCreature(g, d.target).c;
      // 守る側がまちがえたら守備力は半分（正解ならそのまま）
      const def0 = defOf(t);
      const defP = ok ? def0 : r50(def0 / 2);
      out.defP = defP;
      out.lines.push(ok ? `守備力 ${def0}（そのまま）` : `守備力 ${def0} → ${defP}（半分）`);
      if (atkP > defP) {
        out.fx.push({ t: 'kill', uid: t.uid });
        out.lines.push(`攻撃 ${atkP} 対 守備 ${defP}：「${CARD[t.id].name}」をたおした！`);
        // 守備力をこえた分は、相手のライフも減る
        if (!joint) { out.fx.push({ t: 'dmg', who: other, n: atkP - defP }); out.lines.push(dmgLine(other, atkP - defP)); }
        if (ab === 'drawOnWin') { out.fx.push({ t: 'draw', who: by, n: 1 }); out.lines.push('カードを1枚引く'); }
      } else if (atkP < defP) {
        out.fx.push({ t: 'dmg', who: by, n: defP - atkP });
        out.lines.push(`攻撃 ${atkP} 対 守備 ${defP}：はね返された！`, dmgLine(by, defP - atkP));
      } else {
        // 同じなら相打ち：どちらも墓地へ
        out.fx.push({ t: 'kill', uid: t.uid }, { t: 'kill', uid: a.uid });
        out.lines.push(`攻撃 ${atkP} 対 守備 ${defP}：相打ち！どちらもたおれた`);
      }
    }
    return out;
  }
  // 呪文
  const card = CARD[d.card];
  const factor = card.ask === 'self' ? (ok ? 1 : 0.5) : (ok ? 0.5 : 1);
  const v = card.v * factor;
  const tgt = d.target != null ? findCreature(g, d.target)?.c : null;
  switch (card.fx) {
    case 'strike': {
      const n = r50(v);
      out.fx.push({ t: 'weaken', uid: tgt.uid, n });
      out.lines.push(`「${CARD[tgt.id].name}」の守備力 −${n}` + (tgt.def - n <= 0 ? '　こわれた！' : `（のこり ${tgt.def - n}）`));
      break;
    }
    case 'defUp':
      out.fx.push({ t: 'defUp', uid: tgt.uid, n: r50(v) });
      out.lines.push(`「${CARD[tgt.id].name}」の守備力 ＋${r50(v)}`);
      break;
    case 'rendan': case 'zap': {
      const n = r50(v);
      const s = shield(g, other, n, false);
      out.fx.push({ t: 'dmg', who: other, n });
      out.lines.push(`${P(g, other).name}に ${s.dmg} のダメージ` + (s.blocked ? `（バリアで −${s.blocked}）` : ''));
      break;
    }
    case 'seal':
      out.fx.push({ t: 'seal', uid: tgt.uid, mode: ok ? 'half' : 'stop' });
      out.lines.push(ok ? `「${CARD[tgt.id].name}」は次のターン 攻撃力半分` : `「${CARD[tgt.id].name}」は次のターン 攻撃できない`);
      break;
    case 'barrier':
      out.fx.push({ t: 'barrier', who: by, n: factor });
      out.lines.push(ok ? '次に受けるダメージは 0 になる' : '次に受けるダメージは 半分になる');
      break;
    case 'heal':
      out.fx.push({ t: 'heal', who: by, n: r50(v) });
      out.lines.push(`${P(g, by).name}のライフ ＋${r50(v)}`);
      break;
    case 'draw':
      out.fx.push({ t: 'draw', who: by, n: Math.round(v) });
      out.lines.push(`カードを ${Math.round(v)}枚 引く`);
      break;
    case 'boost':
      out.fx.push({ t: 'boost', uid: tgt.uid, n: r50(v) });
      out.lines.push(`「${CARD[tgt.id].name}」の攻撃力 ＋${r50(v)}（このターン）`);
      break;
    case 'allWeak': {
      const n = r50(v);
      const foes = P(g, other).field;
      for (const c of foes) out.fx.push({ t: 'weaken', uid: c.uid, n });
      out.lines.push(foes.length ? `相手のクリーチャー全部の守備力 −${n}` : '相手の場にクリーチャーがいなかった');
      const broke = foes.filter((c) => c.def - n <= 0).map((c) => `「${CARD[c.id].name}」`);
      if (broke.length) out.lines.push(`${broke.join('')}がこわれた！`);
      break;
    }
    case 'bounce':
      if (ok) {
        out.fx.push({ t: 'weaken', uid: tgt.uid, n: card.v });
        out.lines.push(`「${CARD[tgt.id].name}」の守備力 −${card.v}` + (tgt.def - card.v <= 0 ? '　こわれた！' : ''));
      } else {
        out.fx.push({ t: 'bounce', uid: tgt.uid });
        out.lines.push(`「${CARD[tgt.id].name}」は手札にもどった`);
      }
      break;
    case 'swap': {
      const plus = ok ? card.v : 0;
      out.fx.push({ t: 'swap', uid: tgt.uid, n: plus });
      out.lines.push(`「${CARD[tgt.id].name}」の攻撃力 ${tgt.def + plus}・守備力 ${tgt.atk} になった`);
      break;
    }
    case 'mana': {
      const n = ok ? card.v : Math.max(1, Math.round(card.v / 2));
      out.fx.push({ t: 'manaNext', who: by, n });
      out.lines.push(`次のターン、マナ ＋${n}`);
      break;
    }
    case 'teamUp': {
      const n = r50(v);
      for (const c of P(g, by).field) out.fx.push({ t: 'boost', uid: c.uid, n });
      out.lines.push(P(g, by).field.length ? `自分のクリーチャー全部の攻撃力 ＋${n}（このターン）` : '自分の場にクリーチャーがいなかった');
      break;
    }
    case 'copy':
      out.fx.push({ t: 'copy', who: by, id: tgt.id, half: ok });
      out.lines.push(ok ? `「${CARD[tgt.id].name}」の半分の強さのコピーが出た` : `「${CARD[tgt.id].name}」のコピーが出た！`);
      break;
    case 'allSeal': {
      const foes = P(g, other).field;
      for (const c of foes) out.fx.push({ t: 'seal', uid: c.uid, mode: ok ? 'half' : 'stop' });
      out.lines.push(!foes.length ? '相手の場にクリーチャーがいなかった' : ok ? '相手のクリーチャー全部 次のターン攻撃力半分' : '相手のクリーチャー全部 次のターン攻撃できない');
      break;
    }
    case 'steal': {
      const n = r50(v);
      const s = shield(g, other, n, false);
      out.fx.push({ t: 'dmg', who: other, n }, { t: 'heal', who: by, n: s.dmg });
      out.lines.push(`${P(g, other).name}のライフを ${s.dmg} うばった` + (s.blocked ? `（バリアで −${s.blocked}）` : ''));
      break;
    }
  }
  return out;
}

function applyFx(g, fx) {
  for (const e of fx) {
    if (e.t === 'dmg') {
      const s = shield(g, e.who, e.n, true);
      P(g, e.who).life = Math.max(0, P(g, e.who).life - s.dmg);
    } else if (e.t === 'kill') {
      const f = findCreature(g, e.uid);
      if (f) removeCreature(g, f.owner, e.uid);
    } else if (e.t === 'weaken') {
      const f = findCreature(g, e.uid);
      if (f) { f.c.def -= e.n; if (f.c.def <= 0) removeCreature(g, f.owner, e.uid); }
    } else if (e.t === 'bounce') {
      const f = findCreature(g, e.uid);
      if (f) { const p = P(g, f.owner); p.field = p.field.filter((x) => x.uid !== e.uid); if (!f.c.clone) p.hand.push({ uid: f.c.uid, id: f.c.id, revived: f.c.revived }); }
    } else if (e.t === 'swap') {
      const f = findCreature(g, e.uid);
      if (f) { const a = f.c.atk; f.c.atk = Math.max(0, f.c.def) + e.n; f.c.def = a; }
    } else if (e.t === 'grow') {
      const f = findCreature(g, e.uid); if (f) f.c.atk += e.n;
    } else if (e.t === 'manaNext') {
      P(g, e.who).manaNext = (P(g, e.who).manaNext || 0) + e.n;
    } else if (e.t === 'defUp') {
      const f = findCreature(g, e.uid); if (f) f.c.def += e.n;
    } else if (e.t === 'seal') {
      const f = findCreature(g, e.uid); if (f) f.c.seal = e.mode;
    } else if (e.t === 'barrier') {
      P(g, e.who).barrier = Math.max(P(g, e.who).barrier, e.n);
    } else if (e.t === 'heal') {
      P(g, e.who).life += e.n;
    } else if (e.t === 'draw') {
      for (let k = 0; k < e.n; k++) draw(g, e.who);
    } else if (e.t === 'study') {
      const f = findCreature(g, e.uid); if (f) { f.c.atk += e.n; f.c.def += e.n; }
    } else if (e.t === 'copy') {
      const p = P(g, e.who); if (p.field.length < FIELD_MAX) p.field.push(cloneOf(g, e.id, e.half));
    } else if (e.t === 'boost') {
      const f = findCreature(g, e.uid); if (f) f.c.boost += e.n;
    }
  }
  refreshAura(g);
}

// 結果を見せたあとに呼ぶ
export function resolve(g) {
  const d = g.duel;
  if (!d || d.step !== 'result') return false;
  applyFx(g, d.outcome.fx);
  for (const l of d.outcome.lines) log(g, l);
  if (checkWin(g)) { g.duel = null; return true; }
  if (d.kind === 'spell' && ++d.done < d.total) {
    // れんぞく出題：次の問題
    g.duel = { ...d, step: 'pick', choices: takeQuestions(g, d.s, 3), q: null, input: null, correct: null, outcome: null };
    return true;
  }
  g.duel = null;
  return true;
}

function checkWin(g) {
  const dead = g.players.map((p) => p.life <= 0);
  if (!dead[0] && !dead[1]) return false;
  g.phase = 'over';
  g.winner = dead[0] && dead[1] ? -1 : dead[0] ? 1 : 0;
  g.endReason = 'life';
  return true;
}

export function endTurn(g, pi) {
  if (g.phase !== 'main' || g.duel || g.active !== pi) return false;
  const p = P(g, pi);
  for (const c of p.field) { c.boost = 0; c.seal = null; }
  p.aim = 0;
  if (g.turn >= g.turnLimit) {
    g.phase = 'over';
    const [a, b] = g.players.map((x) => x.life);
    g.winner = a === b ? -1 : a > b ? 0 : 1;
    g.endReason = 'turns';
    return true;
  }
  g.turn++;
  g.active = opp(pi);
  startTurn(g, false);
  return true;
}

export function subjName(s) { return SUBJECTS[s].name; }
