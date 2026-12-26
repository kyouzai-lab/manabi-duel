// カード集め：持っているカード・パック・かけら・デッキ（くわしくは docs/08-card-collect.md）
// 保存はその iPad の中（localStorage）。保存できないときも、その場では遊べる。
import { CARDS, CARD, SUBJECTS } from './cards.js';

export const MAX_COPY = 2;        // 同じカードは2枚まで（持つのもデッキも）。ウルトラレアだけ1枚
export const DECK_SIZE = 30;
export const KAKERA_COST = 10;    // かけら10個で好きなカード1枚（ウルトラレアは30個）
export const UR_KAKERA = 30;
export const SR_RATE = 1 / 8;     // パックの1枚ごとにスーパーレアが出る確率
export const UR_RATE = 1 / 40;    // ウルトラレアが出る確率（2026-11-29 追加）
const KEY = 'manabiDuel.collection';

// 基本カード：マナ1〜4のクリーチャー10種（c1〜c10）＋軽い呪文2種
// （c1〜c8 だけだと、基本カードどうしの試合の4割が20ターンまで決着しなかった。2026-11-28 npm run sim）
const BASE_CREATURES = 10;
const BASE_SPELLS = { 算: ['sas1', 'sas5'], 社: ['shs5', 'shs1'], 理: ['ris2', 'ris6'], 国: ['kos4', 'kos1'] };
const num = (id) => Number(id.slice(3));
// クリーチャー：c1〜c10 基本・c13 c14 c20 c28 c34 スーパーレア・c21 ウルトラレア・ほかはレア。ゆうごう体は F（パックには入らない）
export function rarity(id) {
  const c = CARD[id];
  if (c.fusion) return 'F';
  if (c.type === 'creature') {
    const n = num(id);
    return n <= BASE_CREATURES ? 'N' : n === 21 ? 'UR' : (n === 13 || n === 14 || n === 20 || n === 28 || n === 34) ? 'SR' : 'R';
  }
  return BASE_SPELLS[c.s].includes(id) ? 'N' : 'R';
}
export const RARITY_NAME = { N: '基本', R: 'レア', SR: 'スーパーレア', UR: 'ウルトラレア', F: 'ゆうごう' };
export const maxCopy = (id) => (rarity(id) === 'UR' ? 1 : MAX_COPY);
export const kakeraCost = (id) => (rarity(id) === 'UR' ? UR_KAKERA : KAKERA_COST);
export const BASE_IDS = CARDS.filter((c) => rarity(c.id) === 'N').map((c) => c.id);

// ---------- 保存 ----------
export function fresh() {
  return { v: 1, own: Object.fromEntries(BASE_IDS.map((id) => [id, MAX_COPY])), kakera: 0, pending: [], packs: 0, decks: {}, fresh: {}, fused: {} };
}
export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const c = JSON.parse(raw);
      if (c && c.v === 1 && c.own) {
        const base = fresh();
        for (const id of BASE_IDS) c.own[id] = Math.max(c.own[id] || 0, MAX_COPY); // 基本カードはいつも2枚
        for (const id of Object.keys(c.own)) if (!CARD[id]) delete c.own[id];
        return { ...base, ...c };
      }
    }
  } catch { /* こわれていたら作りなおす */ }
  return fresh();
}
export function save(col) {
  try { localStorage.setItem(KEY, JSON.stringify(col)); return true; } catch { return false; }
}

export const owned = (col, id) => Math.min(maxCopy(id), col.own[id] || 0);
export const kinds = (col) => CARDS.filter((c) => owned(col, c.id) > 0).length;
// ゆうごう体：試合で1回でも作ると ずかんにのる（デッキには入らない）
export const hasFused = (col, id) => !!(col.fused && col.fused[id]);
export function markFused(col, id) { if (!CARD[id]?.fusion || hasFused(col, id)) return false; (col.fused ||= {})[id] = 1; return true; }

// ---------- パック ----------
// 試合が終わったときにもらえる枚数：基本3枚、勝つと＋1、答えた問題の7割以上正解で＋1（2026-12-02 に「5問正解」から変更）
export const goodAnswers = ({ correct, answered }) => answered > 0 && correct >= answered * 0.7;
export function packSize({ win, correct, answered }) { return 3 + (win ? 1 : 0) + (goodAnswers({ correct, answered }) ? 1 : 0); }

// その教科の「基本カード以外」から n 枚。1枚ごとに UR_RATE でウルトラレア・SR_RATE でスーパーレア
export function openPack(col, s, n, rand = Math.random) {
  const pool = CARDS.filter((c) => c.s === s && rarity(c.id) !== 'N');
  const by = (r) => pool.filter((c) => rarity(c.id) === r);
  const ur = by('UR'), sr = by('SR'), r = by('R');
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = rand();
    const list = x < UR_RATE ? ur : x < UR_RATE + SR_RATE ? sr : r;
    const id = list[Math.floor(rand() * list.length)].id;
    const have = owned(col, id);
    if (have < maxCopy(id)) {
      col.own[id] = have + 1;
      if (have === 0) (col.fresh ||= {})[id] = 1; // デッキ画面で NEW の印
      out.push({ id, isNew: have === 0, kakera: false });
    }
    else { col.kakera++; out.push({ id, isNew: false, kakera: true }); }
  }
  col.packs++;
  return out;
}

// かけらで交換（持っていない・1枚だけのカード）
export function canExchange(col, id) { return col.kakera >= kakeraCost(id) && owned(col, id) < maxCopy(id); }
export function exchange(col, id) {
  if (!canExchange(col, id)) return false;
  col.kakera -= kakeraCost(id);
  if (!owned(col, id)) (col.fresh ||= {})[id] = 1;
  col.own[id] = owned(col, id) + 1;
  return true;
}

// ---------- デッキ ----------
const subjKey = (subjects) => subjects.slice().sort().join('');
// 2教科のカードからちょうど30枚。同じカードは持っている枚数（2枚まで）まで
export function deckOk(col, subjects, ids) {
  if (!Array.isArray(ids) || ids.length !== DECK_SIZE) return false;
  const cnt = {};
  for (const id of ids) {
    const c = CARD[id];
    if (!c || !subjects.includes(c.s)) return false;
    cnt[id] = (cnt[id] || 0) + 1;
    if (cnt[id] > owned(col, id)) return false;
  }
  return true;
}
export function savedDeck(col, subjects) {
  const ids = col.decks[subjKey(subjects)];
  return deckOk(col, subjects, ids) ? ids.slice() : null;
}
// その教科が入った、保存したデッキの2教科（なければ null）
export function savedDeckSubjects(col, s) {
  for (const key of Object.keys(col.decks)) {
    const subj = key.split('');
    if (subj.includes(s) && savedDeck(col, subj)) return subj;
  }
  return null;
}
export function setDeck(col, subjects, ids) { col.decks[subjKey(subjects)] = ids.slice(); }

// おまかせ：マナのバランスがよくなるように、持っているカードから組む
const CURVE = { 1: 6, 2: 8, 3: 7, 4: 4, 5: 3, 6: 2 }; // 6 は マナ6以上
const SPELL_MAX = 8;
const GUARD_MAX = 4; // まもりが多すぎると決着しない
export function autoDeck(col, subjects, rand = Math.random) {
  const copies = [];
  for (const c of CARDS) if (subjects.includes(c.s)) for (let k = 0; k < owned(col, c.id); k++) copies.push({ ...c });
  for (let i = copies.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [copies[i], copies[j]] = [copies[j], copies[i]]; }
  const bucket = (c) => Math.min(6, c.cost);
  const deck = [], left = [];
  const used = { spell: 0, guard: 0 }, inB = {};
  const capped = (c) => (c.type === 'spell' && used.spell >= SPELL_MAX) || (c.ab === 'guard' && used.guard >= GUARD_MAX);
  const take = (c) => { deck.push(c); if (c.type === 'spell') used.spell++; if (c.ab === 'guard') used.guard++; };
  for (const c of copies) {
    const b = bucket(c);
    if ((inB[b] || 0) < CURVE[b] && !capped(c)) { take(c); inB[b] = (inB[b] || 0) + 1; } else left.push(c);
  }
  // 足りない分は、のこりのマナが多いカードから（クリーチャーを先に）
  left.sort((a, b) => (b.type === 'creature') - (a.type === 'creature') || b.cost - a.cost);
  for (const c of left) { if (deck.length >= DECK_SIZE) break; if (!capped(c)) take(c); }
  for (const c of left) { if (deck.length >= DECK_SIZE) break; if (!deck.includes(c)) take(c); }
  return deck.slice(0, DECK_SIZE).map((c) => c.id);
}

// CPU の持ちカード：基本カード＋（あなたが集めたレア以上の枚数に合わせて）その教科のレア以上をいくつか
export function cpuCollection(col, subjects, rand = Math.random) {
  const cpu = fresh();
  const mine = CARDS.filter((c) => rarity(c.id) !== 'N').reduce((n, c) => n + owned(col, c.id), 0);
  let k = Math.round(mine / Object.keys(SUBJECTS).length * subjects.length);
  const pool = [];
  for (const c of CARDS) if (subjects.includes(c.s) && rarity(c.id) !== 'N') for (let i = 0; i < maxCopy(c.id); i++) pool.push(c.id);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  for (const id of pool) { if (k-- <= 0) break; cpu.own[id] = (cpu.own[id] || 0) + 1; }
  return cpu;
}
