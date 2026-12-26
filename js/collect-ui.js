// カード集めの画面：パックを開ける・デッキをくむ・図鑑（ずかん）
import { CARDS, CARD, SUBJECTS, FUSIONS, orbHTML } from './cards.js';
import * as Col from './collection.js';
import { sfx } from './sound.js';

const $ = (id) => document.getElementById(id);
let D = null;        // main.js からもらう道具 { cardHTML, show, getSubjects, setSubjects }
export let col = Col.load();
export const saveCol = () => Col.save(col);

export function setupCollect(deps) { D = deps; }

// ---------- 試合のあと ----------
// 勝敗が決まったら呼ぶ。もらえる枚数をためておく（パックを開ける前に閉じても消えない）
export function earnPack({ win, correct, answered }) {
  const n = Col.packSize({ win, correct, answered });
  col.pending.push(n);
  saveCol();
  return n;
}
export const pendingCount = () => col.pending.length;
// ゆうごう体：試合で作ると ずかんにのる
export const hasFused = (id) => Col.hasFused(col, id);
export function noteFused(id) { if (!Col.markFused(col, id)) return false; saveCol(); return true; }

// ---------- パック ----------
let packBack = null;
export function openPacks(back) {
  packBack = back;
  if (!col.pending.length) { back(); return; }
  D.show('s-pack');
  packPickSubject();
}
function packPickSubject() {
  const n = col.pending[0];
  $('s-pack').innerHTML = `<h2 class="scr-h">パックを開けよう</h2>
    <p class="scr-p">カード <b>${n}枚</b> 入り${col.pending.length > 1 ? `　あと ${col.pending.length} こ` : ''}</p>
    <div class="subj-grid">${Object.entries(SUBJECTS).map(([k, s]) => {
    const have = CARDS.filter((c) => c.s === k && Col.rarity(c.id) !== 'N');
    const got = have.filter((c) => Col.owned(col, c.id) > 0).length;
    return `<button class="subj" data-s="${k}" style="--c:${s.color};--cl:${s.light}">${orbHTML(k)}<b>${s.name}</b><small>${got} / ${have.length}</small></button>`;
  }).join('')}</div>
    <div class="row-btns"><button class="btn ghost" id="pk-later">あとで開ける</button></div>`;
  $('s-pack').querySelector('.subj-grid').onclick = (e) => {
    const b = e.target.closest('.subj'); if (!b) return;
    packShow(b.dataset.s);
  };
  $('pk-later').onclick = () => packBack();
}
// パックの背景：宇宙の夜空・星座・うかぶ教科の紋章（見た目だけなので Math.random でよい）
function packSky() {
  const stars = Array.from({ length: 70 }, () => `<i class="pk-star" style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;--s:${(1 + Math.random() * 2.6).toFixed(1)}px;--d:${(Math.random() * 3).toFixed(2)}s"></i>`).join('');
  const line = (pts) => `<polyline points="${pts.map((q) => q.join(',')).join(' ')}"/>${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3"/>`).join('')}`;
  const cons = `<svg class="pk-cons" viewBox="0 0 1024 768" preserveAspectRatio="none">${line([[120, 330], [185, 290], [230, 345], [300, 318], [282, 405]])}${line([[700, 170], [762, 132], [826, 182], [790, 246], [870, 268]])}${line([[640, 640], [700, 600], [760, 650]])}</svg>`;
  const syms = [['ko', 96, 132, 74], ['sa', 860, 96, 66], ['sh', 70, 590, 84], ['ri', 880, 560, 78], ['sa', 230, 680, 48], ['ko', 770, 690, 44]]
    .map(([e, x, y, z], i) => `<span class="pk-sym" style="left:${x}px;top:${y}px;--z:${z}px;--d:${i * -0.7}s;background-image:url(assets/emblem/${e}.jpg)"></span>`).join('');
  return `<div class="pk-sky" id="pk-sky">${stars}${cons}${syms}</div>`;
}
// パックの位置（#s-pack の中、1024px 基準）と、やぶれた口の位置
const PK_TILT = -8;
function packGeom() {
  const scale = $('stage').getBoundingClientRect().width / 1024 || 1;
  const sp = $('s-pack').getBoundingClientRect();
  const pr = $('pk-pack').getBoundingClientRect();
  const cx = (pr.left + pr.width / 2 - sp.left) / scale, cy = (pr.top + pr.height / 2 - sp.top) / scale;
  const t = PK_TILT * Math.PI / 180, half = 185;
  return { scale, sp, cx, cy, mx: cx + half * Math.sin(t), my: cy - half * Math.cos(t) };
}
// 口からきらきらが飛び出す
function packSparkle(gm, n = 34) {
  const fx = $('pk-fx'); if (!fx) return;
  fx.insertAdjacentHTML('beforeend', Array.from({ length: n }, () => {
    const a = (-90 + PK_TILT) * Math.PI / 180 + (Math.random() - 0.5) * 2.6, d = 140 + Math.random() * 320;
    const c = ['#fff', '#ffe9a0', '#ffd34d', '#a0e8ff', '#ffb3d9'][Math.floor(Math.random() * 5)];
    return `<i class="pk-sp" style="left:${gm.mx}px;top:${gm.my}px;--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d).toFixed(0)}px;--z:${(8 + Math.random() * 16).toFixed(0)}px;--c:${c};--t:${(0.8 + Math.random() * 0.7).toFixed(2)}s"></i>`;
  }).join(''));
}
function packShow(s) {
  const sub = SUBJECTS[s];
  $('s-pack').innerHTML = `${packSky()}<div class="pk-rays" id="pk-rays"><i></i></div>
    <div class="pk-stage" id="pk-stage"><div class="pk-tilt" style="transform:rotate(${PK_TILT}deg)">
    <button class="pk-pack" id="pk-pack" style="--c:${sub.color};--cl:${sub.light}">
      <span class="pk-foil"></span>
      <span class="pk-frame">${orbHTML(s, 'pk-orb')}<span class="pk-ttl">マナビデュエル</span><span class="pk-sub">${sub.name}のパック</span><span class="pk-n">${col.pending[0]}枚入り</span></span>
      <span class="pk-top"></span><span class="pk-bottom"></span><span class="pk-mouth"></span></button></div>
    <p class="pk-tap" id="pk-tap">タップして開ける</p></div><div class="pk-fx" id="pk-fx"></div><div class="pk-flash" id="pk-flash" style="--c:${sub.light}"></div>`;
  const pack = $('pk-pack');
  pack.onclick = () => {
    if (pack.classList.contains('shake')) return;
    // ぶるぶる → 上がやぶれて虹色の光とキラキラがあふれる → カードが扇のように出てくる → 並ぶ
    pack.classList.add('shake'); $('pk-tap').textContent = '';
    [0, 180, 360, 540].forEach((t) => setTimeout(sfx.flip, t));
    setTimeout(() => {
      const gm = packGeom();
      pack.classList.add('tear'); $('pk-flash').classList.add('on'); sfx.tear();
      const rays = $('pk-rays'); rays.style.left = `${gm.mx}px`; rays.style.top = `${gm.my}px`; rays.classList.add('on');
      packSparkle(gm);
      setTimeout(sfx.burst, 120);
    }, 800);
    setTimeout(() => packOpen(s), 1050);
  };
}
function packOpen(s) {
  const n = col.pending.shift();
  const got = Col.openPack(col, s, n);
  saveCol();
  const w = n >= 5 ? 160 : 176, h = w * 1.4;
  // 並んだあとの画面を先に作り（パックのうしろ）、カードはパックの中から動かす
  const fin = document.createElement('div');
  fin.className = 'pk-final'; fin.id = 'pk-final';
  fin.innerHTML = `<h2 class="scr-h pk-fade" style="margin-top:56px">${SUBJECTS[s].name}のパック</h2>
    <p class="scr-p pk-guide pk-fade" id="pk-guide">カードをタップして めくろう</p>
    <div class="pk-row">${got.map((x, i) => `<div class="pk-card" data-i="${i}" style="--w:${w}px">
      <div class="pk-back" style="--c:${SUBJECTS[s].color}">${orbHTML(s, 'pk-bk')}</div>
      <div class="pk-front">${D.cardHTML(x.id, { w, mini: true })}
        <div class="pk-label ${x.isNew ? 'new' : x.kakera ? 'kk' : ''}">${x.isNew ? 'NEW!' : x.kakera ? 'かけら＋1' : '2枚目'}</div>
        <div class="pk-rar ${Col.rarity(x.id)}">${Col.RARITY_NAME[Col.rarity(x.id)]}</div></div></div>`).join('')}</div>
    <p class="pk-note" id="pk-note"></p>
    <div class="row-btns pk-fade" style="margin-top:22px" id="pk-btns"><button class="btn gold big" id="pk-all">ぜんぶめくる</button></div>`;
  $('pk-stage').before(fin);
  const pack = $('pk-pack');
  const cards = [...fin.querySelectorAll('.pk-card')];
  const gm = packGeom();
  const mid = (n - 1) / 2;
  const at = cards.map((el) => {
    const r = el.getBoundingClientRect();
    return { x: (r.left + r.width / 2 - gm.sp.left) / gm.scale, y: (r.top + r.height / 2 - gm.sp.top) / gm.scale };
  });
  const tf = (x, y, a, t) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${a.toFixed(1)}deg) translateY(${t.toFixed(1)}px)`;
  // 1) パックの中（前の面のうしろ）に重ねておく
  cards.forEach((el, i) => { el.style.transition = 'none'; el.style.transform = tf(gm.cx - at[i].x, gm.cy - at[i].y, PK_TILT, 30); });
  void fin.offsetWidth;
  // 2) やぶれた口から、扇のように広がって出てくる
  cards.forEach((el, i) => setTimeout(() => {
    el.style.transition = 'transform .55s cubic-bezier(.2,.85,.3,1.15)';
    el.style.transform = tf(gm.mx - at[i].x, gm.my - at[i].y, PK_TILT + (i - mid) * 12, -h * 0.44 - (n - 1 - Math.abs(i - mid)) * 4);
    sfx.flip();
  }, 80 + i * 150));
  const risen = 80 + n * 150 + 800;
  setTimeout(() => packSparkle(gm, 18), risen - 500);
  // 3) パックと光が消えて、カードが並ぶ
  setTimeout(() => {
    pack.classList.add('away'); $('pk-rays')?.classList.add('off');
    cards.forEach((el, i) => setTimeout(() => {
      el.style.transition = 'transform .65s cubic-bezier(.2,.9,.3,1.08)';
      el.style.transform = tf(0, 0, 0, 0);
    }, i * 70));
  }, risen);
  // 4) 文字とボタンを出して、めくれるようにする
  setTimeout(() => {
    $('pk-stage')?.remove(); $('pk-flash')?.remove(); $('pk-rays')?.remove();
    fin.classList.add('show');
    cards.forEach((el) => { el.style.transition = ''; el.style.transform = ''; });
    ready();
  }, risen + 700 + n * 70);

  function ready() {
    const flip = (el) => {
      if (el.classList.contains('open')) return;
      el.classList.add('open');
      const x = got[Number(el.dataset.i)];
      const rr = Col.rarity(x.id);
      if (rr === 'UR') { sfx.ultra(); el.classList.add('ur-open'); } else if (rr === 'SR') sfx.kira(); else if (x.isNew) sfx.newCard(); else sfx.flip();
      if (cards.every((c) => c.classList.contains('open'))) packDone(s, got);
    };
    fin.querySelector('.pk-row').onclick = (e) => { const el = e.target.closest('.pk-card'); if (el) flip(el); };
    $('pk-all').onclick = () => {
      $('pk-all').disabled = true;
      cards.filter((c) => !c.classList.contains('open')).forEach((el, k) => setTimeout(() => flip(el), k * 380));
    };
  }
}
// ぜんぶめくったら：まとめと、新しいカードをデッキに入れる案内
function packDone(s, got) {
  const nw = got.filter((y) => y.isNew).length, kk = got.filter((y) => y.kakera).length;
  $('pk-guide').textContent = '';
  $('pk-note').textContent = `新しいカード ${nw}${kk ? `　かけら＋${kk}` : ''}　あつめた数 ${Col.kinds(col)}/${CARDS.length}`;
  const next = col.pending.length ? 'つぎのパックへ' : 'OK';
  const deckSub = nw ? Col.savedDeckSubjects(col, s) : null;
  if (deckSub) {
    $('pk-btns').innerHTML = `<button class="btn gold big" id="pk-deck">新しいカードをデッキに入れよう</button><button class="btn ghost big" id="pk-next">${next}</button>`;
  } else {
    $('pk-btns').innerHTML = `<button class="btn gold big" id="pk-next">${next}</button>`;
  }
  const after = () => { if (col.pending.length) packPickSubject(); else packBack(); };
  $('pk-next').onclick = after;
  if (deckSub) $('pk-deck').onclick = () => openDeck(after, deckSub);
}

// ---------- デッキ ----------
let dk = null; // { subjects, cnt:{id:n}, back }
export function openDeck(back, subjects = D.getSubjects()) {
  dk = { subjects: subjects.length === 2 ? subjects.slice() : ['算', '国'], cnt: {}, back, msg: '' };
  D.setSubjects(dk.subjects);
  loadDeck();
  D.show('s-deck');
  renderDeck();
}
function loadDeck() {
  const ids = Col.savedDeck(col, dk.subjects) || Col.autoDeck(col, dk.subjects);
  dk.cnt = {};
  for (const id of ids) dk.cnt[id] = (dk.cnt[id] || 0) + 1;
  dk.saved = !!Col.savedDeck(col, dk.subjects);
}
const deckIds = () => Object.entries(dk.cnt).flatMap(([id, n]) => Array(n).fill(id));
function renderDeck() {
  const ids = deckIds();
  const n = ids.length;
  const fresh = col.fresh || {};
  const list = CARDS.filter((c) => dk.subjects.includes(c.s) && Col.owned(col, c.id) > 0)
    .sort((a, b) => (fresh[b.id] ? 1 : 0) - (fresh[a.id] ? 1 : 0) || a.s.localeCompare(b.s) || a.cost - b.cost || a.type.localeCompare(b.type));
  const curve = [1, 2, 3, 4, 5, 6].map((m) => ids.filter((id) => Math.min(6, CARD[id].cost) === m).length);
  const spells = ids.filter((id) => CARD[id].type === 'spell').length;
  $('s-deck').innerHTML = `<div class="dk-top">
      <h2>デッキをくむ</h2>
      <div class="dk-subj">${Object.entries(SUBJECTS).map(([k, s]) => `<button class="pill dk-s ${dk.subjects.includes(k) ? 'on' : ''}" data-s="${k}" style="--c:${s.color}">${s.name}</button>`).join('')}</div>
      <div class="dk-count ${n === Col.DECK_SIZE ? 'ok' : ''}"><b>${n}</b>/${Col.DECK_SIZE}枚</div>
      <button class="btn ghost" id="dk-auto">おまかせ</button>
      <button class="btn gold" id="dk-save" ${n === Col.DECK_SIZE ? '' : 'disabled'}>${dk.saved ? '保存ずみ' : '保存する'}</button>
      <button class="btn ghost" id="dk-back">もどる</button></div>
    <div class="dk-info">マナ ${curve.map((v, i) => `<span>${i === 5 ? '6〜' : i + 1}<b>${v}</b></span>`).join('')}<span class="sep">クリーチャー <b>${n - spells}</b>　呪文 <b>${spells}</b></span>
      <span class="sep ${dk.msg ? 'dk-msg' : ''}">${dk.msg || 'タップで 1枚 → 2枚 → 0枚'}</span></div>
    <div class="dk-grid">${list.map((c) => {
    const k = dk.cnt[c.id] || 0, own = Col.owned(col, c.id);
    return `<button class="dk-c ${k ? 'in' : ''}" data-id="${c.id}">${fresh[c.id] ? '<span class="dk-new">NEW</span>' : ''}${D.cardHTML(c.id, { w: 92, mini: true })}
      <span class="dk-k">${k ? `×${k}` : ''}</span><span class="dk-own">持っている ${own}</span></button>`;
  }).join('')}</div>`;
}
function deckClick(e) {
  const t = e.target;
  const s = t.closest('.dk-s');
  if (s) {
    const k = s.dataset.s;
    if (dk.subjects.includes(k)) return; // 2つえらんだまま、入れかえる
    dk.subjects = [dk.subjects[1], k];
    D.setSubjects(dk.subjects);
    loadDeck(); renderDeck(); return;
  }
  if (t.closest('#dk-auto')) { const ids = Col.autoDeck(col, dk.subjects); dk.cnt = {}; for (const id of ids) dk.cnt[id] = (dk.cnt[id] || 0) + 1; dk.saved = false; renderDeck(); return; }
  if (t.closest('#dk-save')) { saveDeckNow(); renderDeck(); return; }
  if (t.closest('#dk-back')) {
    const n = deckIds().length;
    if (!dk.saved && n === Col.DECK_SIZE) saveDeckNow();
    else if (!dk.saved && !confirm(`${n}枚なので保存できません（30枚にすると保存できる）。もどりますか？`)) return;
    col.fresh = {}; saveCol(); // NEW の印は、デッキ画面を見たら消す
    dk.back(); return;
  }
  const c = t.closest('.dk-c');
  if (c) {
    const id = c.dataset.id, own = Col.owned(col, id);
    const k = dk.cnt[id] || 0;
    const total = deckIds().length;
    let next = k + 1 > own ? 0 : k + 1;
    dk.msg = '';
    if (next > k && total >= Col.DECK_SIZE) { // 30枚のときは、ふやせない
      if (k === 0) { dk.msg = '30枚になっているよ。先に、ほかのカードをタップして はずしてね'; renderDeck(); return; }
      next = 0;
    }
    if (next) dk.cnt[id] = next; else delete dk.cnt[id];
    dk.saved = false;
    renderDeck();
  }
}
function saveDeckNow() {
  const ids = deckIds();
  if (!Col.deckOk(col, dk.subjects, ids)) return;
  Col.setDeck(col, dk.subjects, ids);
  saveCol();
  dk.saved = true;
}
// 試合で使うデッキ：保存したデッキ（その2教科）か、おまかせ
export function myDeck(subjects) { return Col.savedDeck(col, subjects) || Col.autoDeck(col, subjects); }
export const hasSavedDeck = (subjects) => !!Col.savedDeck(col, subjects);
export function cpuDeck(subjects) { return Col.autoDeck(Col.cpuCollection(col, subjects), subjects); }

// ---------- 図鑑 ----------
let zk = { s: '算', back: null };
export function openZukan(back) {
  zk.back = back;
  D.show('s-zukan');
  renderZukan();
}
function renderZukan() {
  const fus = zk.s === 'F'; // ゆうごう体のページ
  const list = fus ? FUSIONS : CARDS.filter((c) => c.s === zk.s);
  const can = col.kakera >= Col.KAKERA_COST;
  $('s-zukan').innerHTML = `<div class="dk-top">
      <h2>ずかん</h2>
      <div class="dk-subj">${Object.entries(SUBJECTS).map(([k, s]) => `<button class="pill zk-s ${zk.s === k ? 'on' : ''}" data-s="${k}" style="--c:${s.color}">${s.name} ${CARDS.filter((c) => c.s === k && Col.owned(col, c.id) > 0).length}/${CARDS.filter((c) => c.s === k).length}</button>`).join('')}<button class="pill zk-s ${fus ? 'on' : ''}" data-s="F" style="--c:#8f7bd8">ゆうごう ${FUSIONS.filter((c) => Col.hasFused(col, c.id)).length}/${FUSIONS.length}</button></div>
      <div class="dk-count"><small>あつめた数</small> <b>${Col.kinds(col)}</b>/${CARDS.length}</div>
      <div class="zk-kk ${can ? 'can' : ''}">かけら <b>${col.kakera}</b>/${Col.KAKERA_COST}</div>
      ${col.pending.length ? `<button class="btn gold" id="zk-pack">🎁 パック ×${col.pending.length}</button>` : ''}
      <button class="btn ghost" id="zk-back">もどる</button></div>
    <div class="dk-info">${fus ? '「ゆうごう」の呪文で2体を合体させると、できた ゆうごう体がここにのる（デッキには入らない）' : can ? '<b class="zk-hint">かけらが10こ！ ほしいカードをタップして交換</b>' : 'かけら10こで好きなカード1枚と交換（ウルトラレアは30こ）'}</div>
    <div class="dk-grid zk">${list.map((c) => {
    const own = fus ? (Col.hasFused(col, c.id) ? 1 : 0) : Col.owned(col, c.id), r = Col.rarity(c.id);
    const face = own ? D.cardHTML(c.id, { w: 120, mini: true })
      : `<div class="card mini locked" style="--w:120px;--c:${SUBJECTS[c.s].color}"><div class="in"></div><div class="cost">${fus ? '合' : c.cost}</div><div class="lk">？</div></div>`;
    return `<button class="dk-c zk-c ${own ? '' : 'no'} ${!fus && Col.canExchange(col, c.id) ? 'swap' : ''}" data-id="${c.id}">${face}
      <span class="pk-rar ${r}">${fus ? c.s + (c.s2 ? '×' + c.s2 : '×' + c.s) : Col.RARITY_NAME[r]}</span><span class="dk-own">${own ? (fus ? 'できた' : `${own}枚`) : 'まだ'}</span></button>`;
  }).join('')}</div>
    <div class="modal" id="zk-big" hidden></div>`;
}
function zukanClick(e) {
  const t = e.target;
  const s = t.closest('.zk-s');
  if (s) { zk.s = s.dataset.s; renderZukan(); return; }
  if (t.closest('#zk-back')) { zk.back(); return; }
  if (t.closest('#zk-pack')) { openPacks(() => openZukan(zk.back)); return; }
  if (t.closest('#zk-big')) { $('zk-big').hidden = true; return; }
  const c = t.closest('.zk-c');
  if (!c) return;
  const id = c.dataset.id, own = CARD[id].fusion ? (Col.hasFused(col, id) ? 1 : 0) : Col.owned(col, id);
  if (!CARD[id].fusion && Col.canExchange(col, id) && confirm(`かけら${Col.kakeraCost(id)}こで「${own ? CARD[id].name : 'このカード'}」を1枚もらいますか？`)) {
    Col.exchange(col, id); saveCol(); sfx.newCard(); renderZukan(); return;
  }
  if (!own) return;
  const big = $('zk-big');
  big.innerHTML = `<div class="zk-bigcard">${D.cardHTML(id, { w: 300 })}<p>タップでとじる</p></div>`;
  big.hidden = false;
}
export function bindCollect() {
  $('s-deck').addEventListener('click', deckClick);
  $('s-zukan').addEventListener('click', zukanClick);
}
