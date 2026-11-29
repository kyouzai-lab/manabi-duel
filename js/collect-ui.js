// カード集めの画面：パックを開ける・デッキをくむ・図鑑（ずかん）
import { CARDS, CARD, SUBJECTS, orbHTML } from './cards.js';
import * as Col from './collection.js';
import { sfx } from './sound.js';

const $ = (id) => document.getElementById(id);
let D = null;        // main.js からもらう道具 { cardHTML, show, getSubjects, setSubjects }
export let col = Col.load();
export const saveCol = () => Col.save(col);

export function setupCollect(deps) { D = deps; }

// ---------- 試合のあと ----------
// 勝敗が決まったら呼ぶ。もらえる枚数をためておく（パックを開ける前に閉じても消えない）
export function earnPack({ win, correct }) {
  const n = Col.packSize({ win, correct });
  col.pending.push(n);
  saveCol();
  return n;
}
export const pendingCount = () => col.pending.length;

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
function packShow(s) {
  const sub = SUBJECTS[s];
  $('s-pack').innerHTML = `<div class="pk-stage" id="pk-stage">
    <button class="pk-pack" id="pk-pack" style="--c:${sub.color};--cl:${sub.light}">
      <span class="pk-top"></span><span class="pk-mouth"></span>
      ${orbHTML(s, 'pk-orb')}<span class="pk-ttl">マナビデュエル</span><span class="pk-sub">${sub.name}のパック</span><span class="pk-n">${col.pending[0]}枚入り</span></button>
    <p class="pk-tap" id="pk-tap">タップして開ける</p></div><div class="pk-flash" id="pk-flash" style="--c:${sub.light}"></div>`;
  const pack = $('pk-pack');
  pack.onclick = () => {
    if (pack.classList.contains('shake')) return;
    // ぶるぶる → 上がやぶれて光がもれる → 中からカードがせり出す → パックが下がって、カードが並ぶ
    pack.classList.add('shake'); $('pk-tap').textContent = '';
    [0, 180, 360, 540].forEach((t) => setTimeout(sfx.flip, t));
    setTimeout(() => { pack.classList.add('tear'); $('pk-flash').classList.add('on'); sfx.tear(); }, 800);
    setTimeout(() => packOpen(s), 1100);
  };
}
function packOpen(s) {
  const n = col.pending.shift();
  const got = Col.openPack(col, s, n);
  saveCol();
  const w = n >= 5 ? 160 : 176, h = w * 1.4;
  // 並んだあとの画面を、パックのうしろに作っておく（カードはパックの中にかくれた所から動かす）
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
  $('s-pack').prepend(fin);
  const pack = $('pk-pack');
  const cards = [...fin.querySelectorAll('.pk-card')];
  // 画面は縮んでいることがあるので、ずれは 1024px 基準になおして計算
  const scale = $('stage').getBoundingClientRect().width / 1024 || 1;
  const pr = pack.getBoundingClientRect();
  const pcx = (pr.left + pr.width / 2) / scale, pcy = (pr.top + pr.height / 2) / scale, ptop = pr.top / scale;
  const mid = (n - 1) / 2;
  const off = cards.map((el) => {
    const r = el.getBoundingClientRect();
    return { dx: pcx - (r.left + r.width / 2) / scale, cy: (r.top + r.height / 2) / scale };
  });
  // 1) パックの中（前の面のうしろ）に重ねておく
  cards.forEach((el, i) => { el.style.transition = 'none'; el.style.transform = `translate(${off[i].dx}px, ${pcy + 60 - off[i].cy}px)`; });
  void fin.offsetWidth;
  // 2) やぶれた口から1枚ずつせり出す
  cards.forEach((el, i) => setTimeout(() => {
    el.style.transition = 'transform .5s cubic-bezier(.2,.8,.3,1.15)';
    const y = ptop - h * 0.3 - (cards.length - 1 - i) * 6;
    el.style.transform = `translate(${off[i].dx + (i - mid) * 30}px, ${y - off[i].cy}px) rotate(${(i - mid) * 7}deg)`;
    sfx.flip();
  }, 120 + i * 160));
  const risen = 120 + n * 160 + 550;
  // 3) パックが下に消えて、カードが広がって並ぶ
  setTimeout(() => {
    pack.classList.add('away'); sfx.burst();
    cards.forEach((el, i) => setTimeout(() => {
      el.style.transition = 'transform .6s cubic-bezier(.2,.9,.3,1.1)';
      el.style.transform = '';
    }, i * 70));
  }, risen);
  // 4) 文字とボタンを出して、めくれるようにする
  setTimeout(() => {
    $('pk-stage')?.remove(); $('pk-flash')?.remove();
    fin.classList.add('show');
    cards.forEach((el) => { el.style.transition = ''; });
    ready();
  }, risen + 650 + n * 70);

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
  const list = CARDS.filter((c) => c.s === zk.s);
  const can = col.kakera >= Col.KAKERA_COST;
  const per = CARDS.filter((c) => c.s === zk.s).length;
  $('s-zukan').innerHTML = `<div class="dk-top">
      <h2>ずかん</h2>
      <div class="dk-subj">${Object.entries(SUBJECTS).map(([k, s]) => `<button class="pill zk-s ${zk.s === k ? 'on' : ''}" data-s="${k}" style="--c:${s.color}">${s.name} ${CARDS.filter((c) => c.s === k && Col.owned(col, c.id) > 0).length}/${per}</button>`).join('')}</div>
      <div class="dk-count"><small>あつめた数</small> <b>${Col.kinds(col)}</b>/${CARDS.length}</div>
      <div class="zk-kk ${can ? 'can' : ''}">かけら <b>${col.kakera}</b>/${Col.KAKERA_COST}</div>
      ${col.pending.length ? `<button class="btn gold" id="zk-pack">🎁 パック ×${col.pending.length}</button>` : ''}
      <button class="btn ghost" id="zk-back">もどる</button></div>
    <div class="dk-info">${can ? '<b class="zk-hint">かけらが10こ！ ほしいカードをタップして交換</b>' : 'かけら10こで好きなカード1枚と交換（ウルトラレアは30こ）'}</div>
    <div class="dk-grid zk">${list.map((c) => {
    const own = Col.owned(col, c.id), r = Col.rarity(c.id);
    const face = own ? D.cardHTML(c.id, { w: 120, mini: true })
      : `<div class="card mini locked" style="--w:120px;--c:${SUBJECTS[c.s].color}"><div class="in"></div><div class="cost">${c.cost}</div><div class="lk">？</div></div>`;
    return `<button class="dk-c zk-c ${own ? '' : 'no'} ${Col.canExchange(col, c.id) ? 'swap' : ''}" data-id="${c.id}">${face}
      <span class="pk-rar ${r}">${Col.RARITY_NAME[r]}</span><span class="dk-own">${own ? `${own}枚` : 'まだ'}</span></button>`;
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
  const id = c.dataset.id, own = Col.owned(col, id);
  if (Col.canExchange(col, id) && confirm(`かけら${Col.kakeraCost(id)}こで「${own ? CARD[id].name : 'このカード'}」を1枚もらいますか？`)) {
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
