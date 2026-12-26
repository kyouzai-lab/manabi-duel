// 画面。練習モード（CPU）とオンライン（ともだち）で同じ机・対決の画面を使う。
// ちがうのは「行動の届け方」だけ：練習はその場で反映、オンラインは記録（log）に書いて2台で同じ順に反映する。
import { CARD, SUBJECTS, cardText, cardShort, orbHTML, EMBLEM, subjectsOf } from './cards.js';
import * as G from './game.js';
import { cpuNext, cpuPick, cpuAnswer, CPU_LEVELS, setCpuLevel } from './cpu.js';
import { showAnswer, answerHint } from './judge.js';
import * as Net from './online/net.js';
import { ONLINE } from './online/config.js';
import { sfx, unlock, soundOn, setSound } from './sound.js';
import * as CU from './collect-ui.js';
import { rarity, goodAnswers } from './collection.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let g = null;
let ME = 0, OPP = 1;               // オンラインでは自分が 0 にも 1 にもなる
let mode = 'cpu';                  // 'cpu' | 'online'
let mySubjects = [];
let ui = { mode: null };           // mode: {kind:'attack'|'spell', uid}
let duelKey = '';
let resultShown = false;
const T = { cpu: null, tick: null, stall: null, offline: null, resend: null };
// オンラインの状態
const net = { db: null, code: null, room: null, gameAt: null, applied: 0, sending: false, unRoom: null, unLog: null };

// ---------- 画面の大きさ（1024×768 をそのまま縮める） ----------
const stage = $('stage');
function fit() {
  const a = document.activeElement;
  if (fit.done && a && a.tagName === 'INPUT') return; // キーボードが出ている間は動かさない
  const s = Math.min(innerWidth / 1024, innerHeight / 768);
  stage.style.transform = `translate(${(innerWidth - 1024 * s) / 2}px, ${(innerHeight - 768 * s) / 2}px) scale(${s})`;
  fit.done = true;
}
addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 300));
fit();

// ---------- 宇宙の背景とタイトルの魔法陣（見た目だけなので Math.random でよい） ----------
(function buildSky() {
  const stars = Array.from({ length: 90 }, () => {
    const z = (1 + Math.random() * 2.4).toFixed(1);
    return `<i class="star" style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;width:${z}px;height:${z}px;animation-delay:${(Math.random() * -3.2).toFixed(2)}s"></i>`;
  }).join('');
  const line = (pts) => `<polyline points="${pts.map((q) => q.join(',')).join(' ')}"/>${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6"/>`).join('')}`;
  $('sky').innerHTML = stars + `<svg viewBox="0 0 1024 768" preserveAspectRatio="none">${line([[70, 300], [130, 262], [176, 318], [240, 292], [226, 372]])}${line([[800, 120], [858, 86], [922, 132], [890, 196], [960, 220]])}${line([[760, 650], [820, 612], [880, 660]])}</svg>`;
  const g = '#d9b660', P = Math.PI / 180, s = ['<svg viewBox="-300 -300 600 600">'];
  for (const [r, w, o] of [[290, 1.5, .8], [270, .8, .5], [205, 1.2, .7], [190, .6, .4], [120, 1, .5]]) s.push(`<circle r="${r}" fill="none" stroke="${g}" stroke-width="${w}" opacity="${o}"/>`);
  for (let i = 0; i < 72; i++) { const a = i * 5 * P, r2 = i % 6 ? 282 : 292; s.push(`<line x1="${(270 * Math.cos(a)).toFixed(1)}" y1="${(270 * Math.sin(a)).toFixed(1)}" x2="${(r2 * Math.cos(a)).toFixed(1)}" y2="${(r2 * Math.sin(a)).toFixed(1)}" stroke="${g}" opacity=".6"/>`); }
  const pt = (i) => [205 * Math.cos((i * 72 - 90) * P), 205 * Math.sin((i * 72 - 90) * P)];
  s.push(`<polyline fill="none" stroke="${g}" opacity=".45" points="${[0, 2, 4, 1, 3, 0].map((k) => pt(k).map((v) => v.toFixed(1)).join(',')).join(' ')}"/>`);
  for (let i = 0; i < 24; i++) { const a = i * 15 * P; s.push(`<circle cx="${(238 * Math.cos(a)).toFixed(1)}" cy="${(238 * Math.sin(a)).toFixed(1)}" r="${i % 2 ? 2.5 : 4}" fill="${g}" opacity=".7"/>`); }
  s.push('</svg>');
  const em = [['ko', 205], ['sa', -25], ['sh', 155], ['ri', 25]].map(([e, d]) => [e, 50 + 48.3 * Math.cos(d * P), 50 + 48.3 * Math.sin(d * P)]).map(([e, x, y], i) => `<i class="em" style="left:${x}%;top:${y}%;animation-delay:${i * -1.2}s;background-image:url(assets/emblem/${e}.jpg)"></i>`).join('');
  $('t-circle').innerHTML = s.join('') + em;
})();

const SCREENS = ['s-title', 's-subject', 's-online', 's-room', 's-game', 's-result', 's-review', 's-pack', 's-deck', 's-zukan'];
function show(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  if (id !== 's-game') { $('s-duel').hidden = true; duelKey = ''; clearInterval(T.tick); }
}

// ---------- 保存（使えなくても動く） ----------
const store = {
  get(k) { try { return localStorage.getItem('manabiDuel.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('manabiDuel.' + k, v); } catch { /* なし */ } },
};
const myName = () => (store.get('name') || '').trim().slice(0, ONLINE.nameMaxLength) || 'あなた';
const oppName = () => (g ? g.players[OPP].name : '相手');

// ---------- カード ----------
function cardHTML(id, o = {}) {
  const c = CARD[id], s = SUBJECTS[c.s], s2 = c.s2 ? SUBJECTS[c.s2] : null;
  const style = `--c:${s.color};--cl:${s.light};${s2 ? `--c2:${s2.color};` : ''}${o.w ? `--w:${o.w}px;` : ''}${o.style || ''}`;
  const sp = c.trap ? 'わな' : c.fx === 'field' ? 'フィールド' : '呪文';
  let st;
  if (c.fusion && !o.fc) {
    st = '<div class="st spell"><span><i>攻守</i>材料2体の合計</span></div>'; // ゆうごう体：場に出るまで数字は決まらない
  } else if (c.type === 'creature') {
    const a = o.fc ? G.atkOf(o.fc) : c.atk, d = o.fc ? G.defOf(o.fc) : c.def;
    const cl = (v, base) => (c.fusion ? '' : v > base ? 'up' : v < base ? 'down' : '');
    st = `<div class="st"><span class="${cl(a, c.atk)}"><i>攻</i>${a}</span><span class="${cl(d, c.def)}"><i>守</i>${d}</span></div>`;
  } else {
    st = `<div class="st spell"><span><i>${sp}</i>${c.trap ? 'ふせておく' : c.ask === 'opp' ? '相手が答える' : c.ask === 'self' ? '自分が答える' : '問題なし'}</span></div>`;
  }
  const short = cardShort(c);
  // 絵がまだないカードは、教科の紋章を出しておく
  const art = c.art ? `<img src="${c.art}" alt="">` : `<span class="noart">${subjectsOf(c).map((k) => `<i style="background-image:url(assets/emblem/${EMBLEM[k]}.jpg)"></i>`).join('')}</span>`;
  const kind = c.type === 'creature' ? `クリーチャー／${c.tribe}` : `${sp}／${s.name}`;
  const rar = rarity(id);
  return `<div class="card ${o.mini ? 'mini' : ''} ${c.type} ${rar === 'SR' ? 'kira' : rar === 'UR' ? 'kira ur' : rar === 'F' ? 'kira fusion' : ''} ${o.cls || ''}" ${o.uid ? `data-uid="${o.uid}"` : ''} style="${style}">
    <div class="in"></div><div class="orb ${s2 ? 'two' : ''}">${c.s}${c.s2 || ''}</div><div class="nm${c.name.length > 11 ? ' long' : ''}" style="--nl:${c.name.length}">${c.name}</div><div class="cost">${c.fusion ? '合' : c.cost}</div>
    <div class="art">${art}</div><div class="kind">${kind}</div>${short ? `<div class="ab">${short}</div>` : ''}<div class="txt">${cardText(c)}</div>
    ${o.tag ? `<div class="tag">${o.tag}</div>` : ''}${st}</div>`;
}

// ---------- タイトル ----------
$('title-cards').innerHTML = [['shc6', -8, 14], ['sac11', -3, 0], ['ric11', 3, 0], ['koc13', 8, 14]]
  .map(([id, r, y]) => cardHTML(id, { w: 128, mini: true, style: `--r:${r}deg;--y:${y}px` })).join('');
$('in-name').value = store.get('name') || '';
$('in-name').maxLength = ONLINE.nameMaxLength;
const saveName = () => store.set('name', $('in-name').value.trim());
$('btn-cpu').onclick = () => { saveName(); mode = 'cpu'; renderSubjects($('subj-grid')); show('s-subject'); };
$('btn-online').onclick = () => { saveName(); openOnline(); };
$('btn-howto').onclick = () => { $('rules').hidden = false; };
$('btn-deck').onclick = () => { saveName(); CU.openDeck(goHome); };
$('btn-zukan').onclick = () => { saveName(); CU.openZukan(goHome); };
// タイトルへ（パックがのこっていたら、ずかんに印）
function goHome() {
  const n = CU.pendingCount();
  $('title-pack').hidden = !n;
  $('title-pack').textContent = n ? `パック${n}` : '';
  show('s-title');
}
CU.setupCollect({
  cardHTML, show,
  getSubjects: () => { loadSubjects(); return mySubjects.slice(); },
  setSubjects: (a) => { mySubjects = a.slice(); store.set('subjects', a.join('')); },
});
CU.bindCollect();
goHome();
$('btn-howto-close').onclick = () => { $('howto').hidden = true; };
// かんたんルール：はじめて開いたときに1回だけ自分から出る
$('btn-rules-close').onclick = () => { $('rules').hidden = true; store.set('rules', 'seen'); };
$('btn-rules-more').onclick = () => { $('rules').hidden = true; store.set('rules', 'seen'); $('howto').hidden = false; };
if (store.get('rules') !== 'seen') $('rules').hidden = false;

// ---------- 教科えらび（練習と待合室で使う） ----------
function loadSubjects() {
  const saved = (store.get('subjects') || '').split('').filter((s) => SUBJECTS[s]);
  if (!mySubjects.length && saved.length === 2) mySubjects = saved;
}
function renderSubjects(el, small = false) {
  loadSubjects();
  el.innerHTML = Object.entries(SUBJECTS).map(([k, s]) =>
    `<button class="subj ${small ? 'small' : ''} ${mySubjects.includes(k) ? 'on' : ''}" data-s="${k}" style="--c:${s.color};--cl:${s.light}">
      ${orbHTML(k)}<b>${s.name}</b></button>`).join('');
  $('btn-subj-go').disabled = mySubjects.length !== 2;
  deckNote();
}
// 教科えらびの下：どのデッキで戦うか
function deckNote() {
  const t = mySubjects.length !== 2 ? '' : CU.hasSavedDeck(mySubjects) ? '自分のデッキ' : 'おまかせデッキ';
  $('subj-deck').innerHTML = t ? `<b>${t}</b><button class="btn ghost sm" data-deck>デッキをくむ</button>` : '';
  $('rm-deck').innerHTML = t ? `<b>${t}</b>` : '';
}
function toggleSubject(e, el, small) {
  const b = e.target.closest('.subj'); if (!b) return false;
  const k = b.dataset.s;
  if (mySubjects.includes(k)) mySubjects = mySubjects.filter((x) => x !== k);
  else { mySubjects.push(k); if (mySubjects.length > 2) mySubjects.shift(); }
  if (mySubjects.length === 2) store.set('subjects', mySubjects.join(''));
  renderSubjects(el, small);
  return true;
}
$('subj-grid').onclick = (e) => toggleSubject(e, $('subj-grid'));
$('btn-subj-back').onclick = () => goHome();
$('subj-deck').addEventListener('click', (e) => { if (e.target.closest('[data-deck]')) CU.openDeck(() => { renderSubjects($('subj-grid')); show('s-subject'); }); });
$('btn-subj-go').onclick = () => { store.set('subjects', mySubjects.join('')); startCpuGame(); };
// CPUの強さ（やさしい・ふつう・つよい）。えらんだものは覚えておく
const cpuLv = () => (CPU_LEVELS[store.get('cpuLevel')] ? store.get('cpuLevel') : 'normal');
function renderCpuLv() {
  $('cpu-lv').innerHTML = '<span>CPUのつよさ</span>' + Object.entries(CPU_LEVELS)
    .map(([k, v], i) => `<button class="lv ${k === cpuLv() ? 'on' : ''}" data-lv="${k}"><i>${'★'.repeat(i + 1)}</i>${v.name}</button>`).join('');
}
renderCpuLv();
// 試合の長さ（20ターン・10ターン）。CPU対戦と、ともだち対戦の部屋をつくった人がえらぶ
const turnsPick = () => (store.get('turns') === String(G.TURN_SHORT) ? G.TURN_SHORT : G.TURN_LIMIT);
function renderTurns() {
  const h = '<span>試合の長さ</span>' + [[G.TURN_LIMIT, 'ふつう'], [G.TURN_SHORT, 'みじかい']]
    .map(([n, t]) => `<button class="lv ${n === turnsPick() ? 'on' : ''}" data-turns="${n}">${t}<i>${n}ターン</i></button>`).join('');
  for (const id of ['subj-turns', 'rm-turns']) $(id).innerHTML = h;
}
renderTurns();
for (const id of ['subj-turns', 'rm-turns']) $(id).onclick = (e) => { const b = e.target.closest('[data-turns]'); if (!b) return; store.set('turns', b.dataset.turns); renderTurns(); };
$('cpu-lv').onclick = (e) => { const b = e.target.closest('[data-lv]'); if (!b) return; store.set('cpuLevel', b.dataset.lv); renderCpuLv(); };

function startCpuGame() {
  mode = 'cpu'; ME = 0; OPP = 1;
  const cpuSub = Object.keys(SUBJECTS).sort(() => Math.random() - 0.5).slice(0, 2);
  const decks = [CU.myDeck(mySubjects), CU.cpuDeck(cpuSub)]; // CPU はあなたの集めたぐあいに合わせる
  setCpuLevel(cpuLv());
  g = G.newGame({ turns: turnsPick(), seed: (Math.random() * 2 ** 32) >>> 0, names: [myName(), `CPU（${CPU_LEVELS[cpuLv()].name}）`], subjects: [mySubjects.slice(), cpuSub], first: Math.random() < 0.5 ? 0 : 1, decks });
  beginGame();
}
function beginGame() {
  ui = { mode: null }; duelKey = ''; resultShown = false;
  clearTimeout(T.cpu); clearTimeout(T.stall); clearTimeout(T.offline);
  show('s-game');
  update();
}

// ---------- ともだちと対戦：部屋 ----------
async function openOnline() {
  mode = 'online';
  show('s-online');
  $('on-msg').textContent = '';
  $('on-code').value = '';
  $('on-test').hidden = !Net.isTestMode();
  $('on-name').textContent = myName();
  try {
    net.db = await Net.getDb();
  } catch (err) {
    $('on-msg').textContent = 'つながりませんでした。インターネットをたしかめてね';
    console.error(err);
  }
}
$('on-back').onclick = () => show('s-title');
$('on-create').onclick = async () => {
  if (!net.db) return;
  loadSubjects();
  $('on-msg').textContent = 'つないでいます…';
  try {
    const code = await Net.createRoom(net.db, { name: myName(), subjects: mySubjects.join('') });
    enterRoom(code);
  } catch (err) { $('on-msg').textContent = err.message || '部屋を作れませんでした'; }
};
$('on-join-form').onsubmit = async (e) => {
  e.preventDefault();
  if (!net.db) return;
  const code = $('on-code').value.replace(/\D/g, '');
  if (code.length !== 4) { $('on-msg').textContent = '4けたの番号を入れてね'; return; }
  loadSubjects();
  $('on-msg').textContent = 'つないでいます…';
  const r = await Net.joinRoom(net.db, code, { name: myName(), subjects: mySubjects.join('') }).catch(() => ({ ok: false, why: 'つながりませんでした' }));
  if (!r.ok) { $('on-msg').textContent = r.why; return; }
  enterRoom(code);
};

function enterRoom(code) {
  net.code = code; net.room = null; net.gameAt = null;
  net.unRoom?.();
  net.unRoom = Net.watchRoom(net.db, code, onRoom);
  $('rm-code').textContent = code;
  renderSubjects($('rm-subj'), true);
  show('s-room');
}
function members(room) {
  return Object.entries(room?.members || {}).filter(([, m]) => !m.left).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
}
function onRoom(room) {
  net.room = room;
  if (!room) return;
  // 試合が始まった・新しくなった
  if (room.game && room.game.at !== net.gameAt && (!$('s-room').hidden || !g)) { net.gameAt = room.game.at; startOnlineGame(room); return; }
  if (!$('s-room').hidden) renderRoom(room);
  if (!$('s-game').hidden || !$('s-result').hidden) watchOpponent(room);
}
function renderRoom(room, canStart = true) {
  const list = members(room);
  const me = room.members?.[net.db.uid];
  $('rm-members').innerHTML = [0, 1].map((i) => {
    const m = list[i];
    if (!m) return '<div class="rm-m wait">相手を まっています<span class="dots"></span><small>この番号を相手に伝えよう</small></div>';
    const [uid, v] = m;
    const subj = (v.subjects || '').split('').map((s) => `<span class="pill" style="--c:${SUBJECTS[s]?.color}">${SUBJECTS[s]?.name || ''}</span>`).join('');
    return `<div class="rm-m ${v.ready ? 'ready' : ''}"><b>${esc(v.name)}</b>${uid === net.db.uid ? '<span class="you">あなた</span>' : ''}${subj || '<span class="muted">教科をえらび中</span>'}
      <span class="st">${v.ready ? 'じゅんびOK' : v.online === false ? '通信が切れている' : 'じゅんび中'}</span></div>`;
  }).join('');
  $('rm-turns').hidden = room.meta?.host !== net.db.uid; // 試合の長さは部屋をつくった人がえらぶ
  const btn = $('rm-ready');
  btn.disabled = mySubjects.length !== 2 || list.length < 2;
  btn.textContent = me?.ready ? 'じゅんびOK をやめる' : 'じゅんびOK';
  btn.classList.toggle('gold', !me?.ready);
  $('rm-note').textContent = list.length < 2 ? '' : list.every(([, m]) => m.ready) ? '始まるよ！' : '2人とも「じゅんびOK」で始まる';
  // ホストが試合を始める
  if (canStart && room.meta?.host === net.db.uid && room.meta?.status === 'lobby' && list.length === 2 && list.every(([, m]) => m.ready && (m.subjects || '').length === 2) && !room.game) {
    Net.startGame(net.db, net.code, room, turnsPick() === G.TURN_SHORT).catch((err) => console.error(err));
  }
}
$('rm-subj').onclick = (e) => {
  if (!toggleSubject(e, $('rm-subj'), true)) return;
  Net.setMe(net.db, net.code, { subjects: mySubjects.join(''), ready: false });
};
$('rm-ready').onclick = () => {
  const me = net.room?.members?.[net.db.uid];
  if (!me) return;
  const patch = { ready: !me.ready, subjects: mySubjects.join('') };
  // Firebase のルールにデッキの欄がまだないと書けないので、そのときはデッキなし（教科からランダム）で
  Net.setMe(net.db, net.code, { ...patch, deck: CU.myDeck(mySubjects).join(',') }).catch(() => Net.setMe(net.db, net.code, patch));
};
$('rm-leave').onclick = () => leaveOnline();
async function leaveOnline() {
  net.unRoom?.(); net.unLog?.(); net.unRoom = net.unLog = null;
  clearTimeout(T.offline); clearTimeout(T.stall);
  if (net.db && net.code) await Net.leaveRoom(net.db, net.code);
  net.code = null; g = null;
  show('s-title');
}

function startOnlineGame(room) {
  const order = room.game.order;
  ME = order.indexOf(net.db.uid); OPP = 1 - ME;
  if (ME < 0) { leaveOnline(); return; }
  const m = order.map((uid) => room.members[uid]);
  g = G.newGame({ seed: room.game.seed, names: m.map((x) => x.name), subjects: m.map((x) => x.subjects.split('')), first: room.game.first, decks: m.map(memberDeck), turns: room.game.seed % 2 ? G.TURN_SHORT : G.TURN_LIMIT });
  net.applied = 0; net.sending = false;
  net.unLog?.();
  net.unLog = Net.listenLog(net.db, net.code, onLog);
  beginGame();
}

// 相手のデッキ（部屋に書いたもの）。おかしいときは null（教科からランダム。2台で同じになる）
function memberDeck(m) {
  const ids = String(m.deck || '').split(',').filter(Boolean);
  const subj = String(m.subjects || '').split('');
  return ids.length === 30 && ids.every((id) => CARD[id] && !CARD[id].fusion && subj.includes(CARD[id].s)) ? ids : null;
}

// 記録に書かれた行動を、番号順に反映する（自分の行動もここで反映）
function onLog(n, a) {
  if (!g || n !== net.applied) return;
  net.applied = n + 1;
  net.sending = false;
  const before = snap();
  applyAction(a.p, a);
  update();
  pops(before);
}

// 相手がぬけた・通信が切れたまま
function watchOpponent(room) {
  if (!g || g.phase === 'over') return;
  const opp = room.members?.[room.game?.order?.[OPP]];
  if (!opp) return;
  if (opp.left) { endByLeave(); return; }
  if (opp.online === false) {
    if (!T.offline) T.offline = setTimeout(endByLeave, ONLINE.offlineMs);
  } else { clearTimeout(T.offline); T.offline = null; }
}
function endByLeave() {
  if (!g || g.phase === 'over') return;
  g.duel = null; g.phase = 'over'; g.winner = ME; g.endReason = 'left';
  update();
}

// ---------- 行動 ----------
// a = { k:'play'|'atk'|'pick'|'ans'|'end', p:だれ, u, t, i, x }
function applyAction(p, a) {
  if (g.duel && g.duel.step === 'result') G.resolve(g); // 結果を見せている間に次の行動が来たら、先に反映
  const card = a.k === 'play' ? CARD[g.players[p].hand.find((h) => h.uid === a.u)?.id] : null;
  let ok = false;
  switch (a.k) {
    case 'play': ok = G.playCard(g, p, a.u, a.t ?? null, card?.target === 'fuse' && a.x != null ? Number(a.x) : null); break; // x＝ゆうごうの2体目
    case 'atk': ok = G.attack(g, p, a.u, a.t, a.x ? String(a.x).split(',').map(Number) : []); break; // x＝いっしょに攻撃のなかま（「3,5」の形。Firebase のきまりを変えずに送るため）
    case 'pick': ok = G.pickQuestion(g, p, a.i); break;
    case 'ans': ok = G.answer(g, p, a.x == null ? null : a.x); break;
    case 'end': ok = G.endTurn(g, p); break;
  }
  if (ok) actionSound(a, card);
  return ok;
}
// 行動ごとの効果音（2台とも同じ行動で鳴る）
function actionSound(a, card) {
  if (a.k === 'play') (card?.type === 'spell' ? sfx.spell : sfx.summon)();
  else if (a.k === 'atk') sfx.attack();
  else if (a.k === 'pick') sfx.pick();
  else if (a.k === 'ans' && g.duel) ((g.duel.kind === 'attack' ? g.duel.ans[a.p]?.correct : g.duel.correct) ? sfx.ok : sfx.ng)();
  else if (a.k === 'end' && g.active === ME && g.phase === 'main') sfx.myturn();
}
// 自分（または練習のCPU）の行動を出す
function doAction(p, a) {
  a.p = p;
  if (mode === 'cpu') {
    const before = snap();
    applyAction(p, a);
    update();
    pops(before);
    return;
  }
  if (net.sending) return;
  net.sending = true;
  Net.sendAction(net.db, net.code, net.applied, a).then((ok) => { if (!ok) net.sending = false; }).catch(() => { net.sending = false; });
}

// ---------- 机 ----------
function mana(p) {
  return `<div class="mana">${Array.from({ length: Math.max(p.manaMax, p.mana, 1) }, (_, i) => `<b class="${i < p.mana ? 'on' : ''}"></b>`).join('')}<span class="mn">${p.mana}/${p.manaMax}</span></div>`;
}
// 名前と、その人の2教科の紋章
function whoHTML(p, name) {
  return `<span class="who"><span class="ems">${(p.subjects || []).map((s) => `<i style="background-image:url(assets/emblem/${EMBLEM[s]}.jpg)"></i>`).join('')}</span>${name}</span>`;
}
function lifebox(p, id, target) {
  const pct = Math.max(0, Math.min(100, p.life / (g.lifeMax || G.LIFE) * 100));
  return `<div class="lifebox ${target ? 'target' : ''}" id="${id}"><span class="lb">ライフ</span><div class="bar"><i style="--p:${pct}%"></i></div><span class="num">${p.life}</span>
    ${p.barrier ? `<span class="shield">🛡${p.barrier >= 1 ? '0に' : '半分'}</span>` : ''}</div>`;
}
// わな・フィールドのしるし（自分のわな と フィールドは、タップで中身が見られる。相手のわなは中身が見えない）
function trapTag(pi) {
  const t = g.players[pi].trap;
  if (!t) return '';
  return pi === ME ? `<button class="traptag mine" data-see="${t.id}"><i></i>わな</button>` : '<span class="traptag"><i></i>わな</span>';
}
function fieldTag(pi) {
  const f = g.field;
  if (!f || f.by !== pi) return '';
  return `<button class="fieldtag" data-see="${f.id}" style="--c:${SUBJECTS[f.s].color}"><i></i>${SUBJECTS[f.s].name}のフィールド ＋${f.n}</button>`;
}
// いま えらんでいる手札のカード（ねらいを えらんでいる間）
const modeCard = () => (ui.mode?.kind === 'spell' ? CARD[g.players[ME].hand.find((x) => x.uid === ui.mode.uid)?.id] : null);
function fieldHTML(pi) {
  const p = g.players[pi];
  const targets = targetSet();
  const cells = p.field.map((c) => {
    const cls = [];
    if (targets.has(c.uid)) cls.push('target');
    if (pi === ME && !ui.mode && G.canAttack(g, ME, c.uid)) cls.push('can');
    if (pi === ME && canJoin(c.uid) && !ui.mode.with.includes(c.uid)) cls.push('can'); // いっしょに攻撃にさそえる
    if (c.tired) cls.push('tired');
    if (ui.mode && (ui.mode.uid === c.uid || ui.mode.with?.includes(c.uid) || ui.mode.first === c.uid)) cls.push('sel');
    const tag = c.seal === 'stop' ? '封印' : c.seal === 'half' ? '半分' : (c.restTurn && g.turn <= c.restTurn && !(c.restTurn - 2 === g.turn && !c.tired)) ? 'やすみ' : (c.bornTurn === g.turn && pi === g.active && CARD[c.id].ab !== 'rush') ? 'ねむり' : '';
    return cardHTML(c.id, { mini: true, uid: c.uid, fc: c, cls: cls.join(' '), tag });
  });
  while (cells.length < G.FIELD_MAX) cells.push('<div class="slot"></div>');
  return cells.join('');
}
function targetSet() {
  if (!ui.mode || !g) return new Set();
  if (ui.mode.kind === 'attack') {
    // いっしょに攻撃：クリーチャーだけ（直接攻撃・とびこえ はなし）
    if (ui.mode.with.length) return new Set(G.attackTargets(g, ME).filter((t) => t !== 'life'));
    return new Set(G.attackTargets(g, ME, ui.mode.uid));
  }
  const h = g.players[ME].hand.find((x) => x.uid === ui.mode.uid);
  return new Set(h ? G.validTargets(g, ME, CARD[h.id]) || [] : []);
}
// 攻撃のあいてをえらんでいる間、いっしょに攻撃にさそえるなかまか
function canJoin(uid) {
  return ui.mode?.kind === 'attack' && uid !== ui.mode.uid && g.players[OPP].field.length > 0 && G.canAttack(g, ME, uid)
    && (ui.mode.with.includes(uid) || ui.mode.with.length < G.JOINT_MAX - 1);
}
function anythingToDo() {
  const p = g.players[ME];
  return p.hand.some((h) => G.canPlay(g, ME, h.uid).ok) || p.field.some((c) => G.canAttack(g, ME, c.uid));
}

function renderTable() {
  const me = g.players[ME], op = g.players[OPP];
  const targets = targetSet();
  const myTurn = g.active === ME && g.phase === 'main';
  $('opp-bar').innerHTML = `${whoHTML(op, esc(op.name))}${lifebox(op, 'opp-life', targets.has('life'))}${mana(op)}
    <span class="cnt">手札 ${op.hand.length}　山札 ${op.deck.length}</span>${trapTag(OPP)}${fieldTag(OPP)}`;
  $('opp-field').innerHTML = fieldHTML(OPP);
  for (const [el, pi] of [[$('opp-field'), OPP], [$('my-field'), ME]]) {
    const on = !!g.field && g.field.by === pi;
    el.classList.toggle('fld', on);
    if (on) el.style.setProperty('--fc', SUBJECTS[g.field.s].color);
  }
  $('band').innerHTML = `<button class="quit" id="btn-quit" title="やめる">✕</button>${soundBtn()}<span class="turn ${myTurn ? 'me' : ''}">${g.phase === 'over' ? 'しゅうりょう' : myTurn ? 'あなたの番' : `${esc(op.name)}の番`}</span>
    <div class="medal"><b>${g.turn}</b><small>/ ${g.turnLimit}</small></div>
    ${myTurn && !ui.mode && guideOn() ? `<span class="log guide">${guideText()}</span>` : `<span class="log">${esc(g.log[g.log.length - 1] || '')}</span>`}
    <button class="btn ${myTurn && !ui.mode && !anythingToDo() ? 'gold glow' : 'ghost'}" id="btn-end" ${myTurn && !g.duel && !ui.mode ? '' : 'disabled'}>ターン終わり</button>`;
  $('my-field').innerHTML = fieldHTML(ME);
  $('my-bar').innerHTML = `${whoHTML(me, esc(me.name))}${fieldTag(ME)}${trapTag(ME)}${me.aim ? `<span class="aimtag">次の攻撃は${me.aim}問から</span>` : ''}${lifebox(me, 'my-life', false)}${mana(me)}<span class="cnt">山札 ${me.deck.length}</span>`;
  const n = me.hand.length;
  const w = Math.min(124, Math.floor((1000 - (n - 1) * 8) / Math.max(n, 1))); // 手札が多いときは小さくして重ねない
  $('hand').innerHTML = me.hand.map((h, i) => {
    const ok = myTurn && G.canPlay(g, ME, h.uid).ok;
    const r = (i - (n - 1) / 2) * 1.5, y = Math.abs(i - (n - 1) / 2) * 3;
    return cardHTML(h.id, { w, mini: true, uid: h.uid, cls: (myTurn && !ok ? 'dim' : '') + (ui.mode && ui.mode.uid === h.uid ? ' up sel' : ''), style: `--r:${r}deg;--y:${y}px` });
  }).join('');
  const hint = $('hint');
  if (ui.mode) {
    hint.hidden = false;
    let text = 'ねらうクリーチャーをタップ';
    if (ui.mode.kind === 'attack') {
      const team = [ui.mode.uid, ...ui.mode.with].map((u) => G.findCreature(g, u).c);
      const more = g.players[ME].field.some((c) => canJoin(c.uid) && !ui.mode.with.includes(c.uid));
      if (team.length > 1) text = `${team.length}体でいっしょに攻撃！ 攻撃力の合計 ${team.reduce((n, c) => n + G.atkOf(c), 0)}　→　あいてをタップ<small>正解したときだけ成功・次のターンは休み</small>`;
      else text = '攻撃するあいてをタップ' + (more ? '<small>なかまをタップすると いっしょに攻撃（攻撃力を合わせる）</small>' : '');
    } else if (modeCard()?.target === 'evoBase') {
      text = `重ねる${SUBJECTS[modeCard().s].name}のクリーチャーをタップ`;
    } else if (modeCard()?.target === 'fuse') {
      text = ui.mode.first == null ? 'ゆうごうする1体目をタップ' : 'ゆうごうする2体目をタップ<small>攻撃力と守備力は 2体の合計になる</small>';
    }
    hint.innerHTML = `<span class="t">${text}</span><button id="btn-cancel">やめる</button>`;
  } else hint.hidden = true;
}

// 初めての案内：最初のCPU戦だけ、自分の番に つぎにすることを帯（ログの所）に出す
const guideOn = () => mode === 'cpu' && g.phase !== 'over' && store.get('guide') !== 'done';
function guideText() {
  const p = g.players[ME];
  if (p.hand.some((h) => G.canPlay(g, ME, h.uid).ok)) return '手札をタップして「出す」';
  if (p.field.some((c) => G.canAttack(g, ME, c.uid))) return 'クリーチャーをタップして「攻撃する」';
  return 'おわったら「ターン終わり」';
}

// 机のタップ
$('s-game').addEventListener('click', (e) => {
  if (!g) return;
  if (e.target.id === 'btn-end') { closeSheet(); ui.mode = null; doAction(ME, { k: 'end' }); return; }
  if (e.target.id === 'btn-cancel') { ui.mode = null; renderTable(); return; }
  if (e.target.id === 'btn-quit') { quitGame(); return; }
  if (e.target.closest('#sheet')) return;
  const see = e.target.closest('[data-see]');
  if (see && !ui.mode) { seeCard(see.dataset.see); return; }
  const life = e.target.closest('#opp-life');
  if (life && ui.mode?.kind === 'attack' && targetSet().has('life')) { doAttack(ui.mode.uid, 'life'); return; }
  const el = e.target.closest('.card[data-uid]');
  if (!el) return;
  const uid = Number(el.dataset.uid);
  const where = el.parentElement.id;
  if (ui.mode) {
    if (where === 'my-field' && canJoin(uid)) {
      // なかまをタップ：いっしょに攻撃に入れる／はずす
      const w = ui.mode.with;
      ui.mode.with = w.includes(uid) ? w.filter((u) => u !== uid) : [...w, uid];
      renderTable();
      return;
    }
    if (targetSet().has(uid)) {
      if (ui.mode.kind === 'attack') doAttack(ui.mode.uid, uid, ui.mode.with);
      else if (modeCard()?.target === 'fuse') {
        // ゆうごう：2体えらぶ（1体目をもう一度タップで えらびなおし）
        if (ui.mode.first == null) { ui.mode.first = uid; renderTable(); }
        else if (ui.mode.first === uid) { ui.mode.first = null; renderTable(); }
        else doPlay(ui.mode.uid, ui.mode.first, uid);
      } else doPlay(ui.mode.uid, uid);
    }
    return;
  }
  openSheet(uid, where);
});

function openSheet(uid, where) {
  let id, fc = null, btn = '', why = '';
  if (where === 'hand') {
    const h = g.players[ME].hand.find((x) => x.uid === uid); id = h.id;
    const chk = G.canPlay(g, ME, uid);
    if (g.active !== ME) why = 'あなたの番になったら出せる';
    else if (!chk.ok) why = chk.why;
    else btn = `<button class="btn gold big" data-do="play">${CARD[id].trap ? 'ふせる' : CARD[id].target === 'fuse' ? '出す（2体をえらぶ）' : CARD[id].target === 'evoBase' ? '出す（重ねる相手をえらぶ）' : CARD[id].target ? '出す（ねらいをえらぶ）' : '出す'}</button>`;
  } else {
    const f = G.findCreature(g, uid); id = f.c.id; fc = f.c;
    if (where === 'my-field') {
      if (G.canAttack(g, ME, uid)) btn = '<button class="btn gold big" data-do="attack">攻撃する</button>';
      else if (g.active === ME) why = f.c.seal === 'stop' ? '封印されていて、このターンは攻撃できない' : f.c.restTurn === g.turn ? 'いっしょに攻撃したので、このターンは休み' : f.c.tired ? 'このターンはもう攻撃した' : f.c.bornTurn === g.turn ? '出したターンは攻撃できない' : '';
    }
  }
  const c = CARD[id];
  const sheet = $('sheet');
  sheet.hidden = false;
  const stat = statLine(c, fc);
  sheet.innerHTML = `${cardHTML(id, { fc })}
    <div class="side"><h3>${c.name}</h3><p>${stat}</p>
    <p>${cardText(c)}</p>${why ? `<p class="why">${why}</p>` : ''}${btn}<button class="btn ghost" data-do="close">とじる</button></div>`;
  sheet.onclick = (e) => {
    const d = e.target.closest('[data-do]')?.dataset.do;
    if (!d) { if (e.target === sheet) closeSheet(); return; }
    closeSheet();
    if (d === 'play') {
      if (c.target) { ui.mode = { kind: 'spell', uid }; renderTable(); } else doPlay(uid, null);
    } else if (d === 'attack') {
      const ts = G.attackTargets(g, ME, uid);
      if (ts.length === 1 && ts[0] === 'life') doAttack(uid, 'life');
      else { ui.mode = { kind: 'attack', uid, with: [] }; renderTable(); }
    }
  };
}
function closeSheet() { $('sheet').hidden = true; }
function statLine(c, fc) {
  const subj = subjectsOf(c).map((k) => SUBJECTS[k].name).join('・');
  if (c.fusion) return `${subj}の ゆうごう体` + (fc ? `<br>攻撃力 <b>${G.atkOf(fc)}</b>　守備力 <b>${G.defOf(fc)}</b>` : '');
  if (c.type === 'creature') return `${subj}のクリーチャー<br>攻撃力 <b>${fc ? G.atkOf(fc) : c.atk}</b>　守備力 <b>${fc ? G.defOf(fc) : c.def}</b>　マナ ${c.cost}`;
  return `${subj}の${c.trap ? 'わな' : c.fx === 'field' ? 'フィールド' : '呪文'}　マナ ${c.cost}`;
}
// ふせた わな・おいてあるフィールドの中身を見る
function seeCard(id) {
  const c = CARD[id], sheet = $('sheet');
  sheet.hidden = false;
  sheet.innerHTML = `${cardHTML(id)}<div class="side"><h3>${c.name}</h3><p>${statLine(c, null)}</p><p>${cardText(c)}</p><button class="btn ghost" data-do="close">とじる</button></div>`;
  sheet.onclick = (e) => { if (e.target.closest('[data-do]') || e.target === sheet) closeSheet(); };
}

// target2：ゆうごうの2体目（x に入れて送る。Firebase のきまりを変えないため）
function doPlay(uid, target, target2 = null) { ui.mode = null; doAction(ME, target2 != null ? { k: 'play', u: uid, t: target, x: String(target2) } : { k: 'play', u: uid, t: target }); }
function doAttack(uid, target, helpers = []) { ui.mode = null; doAction(ME, helpers.length ? { k: 'atk', u: uid, t: target, x: helpers.join(',') } : { k: 'atk', u: uid, t: target }); }

// ライフ・場のクリーチャーの数（反映の前後をくらべて、数字と音を出す）
const snap = () => ({ life: g.players.map((p) => p.life), field: g.players.map((p) => p.field.length) });
// ライフの増減を数字で出す
function pops(before) {
  const box = $('pops');
  const ds = g.players.map((p, i) => p.life - before.life[i]);
  if (g.players.some((p, i) => p.field.length < before.field[i])) sfx.break();
  if (ds.some((d) => d < 0)) setTimeout(sfx.hit, 120);
  else if (ds.some((d) => d > 0)) sfx.heal();
  g.players.forEach((p, i) => {
    const d = ds[i];
    if (!d) return;
    const el = document.createElement('div');
    el.className = 'pop' + (d > 0 ? ' heal' : '');
    el.textContent = (d > 0 ? '+' : '') + d;
    el.style.left = (i === ME ? 700 : 420) + 'px';
    el.style.top = (i === ME ? 470 : 70) + 'px';
    box.appendChild(el);
    setTimeout(() => el.remove(), 1500);
  });
}

// ---------- 進行のまんなか ----------
// window.__fast = true にすると待ち時間をみじかくする（ためし用）
const speed = () => (window.__fast ? 0.03 : 1);
function schedule(fn, ms) { clearTimeout(T.cpu); T.cpu = setTimeout(fn, ms * speed()); }

function update() {
  if (!g) return;
  for (const id of g.fused?.[ME] || []) CU.noteFused(id); // 自分が作った ゆうごう体は ずかんにのる
  renderTable();
  if (g.duel) { renderDuel(); return; }
  hideDuel();
  if (g.phase === 'over') {
    if (!resultShown) { resultShown = true; clearTimeout(T.cpu); clearTimeout(T.stall); setTimeout(showResult, 1200 * speed()); }
    return;
  }
  if (mode === 'cpu' && g.active === OPP) schedule(cpuStep, 950);
}

function cpuStep() {
  if (!g || mode !== 'cpu' || g.duel || g.active !== OPP || g.phase !== 'main') return;
  const a = cpuNext(g, OPP);
  if (a.type === 'play') doAction(OPP, a.target2 != null ? { k: 'play', u: a.uid, t: a.target, x: String(a.target2) } : { k: 'play', u: a.uid, t: a.target });
  else if (a.type === 'attack') doAction(OPP, a.helpers?.length ? { k: 'atk', u: a.uid, t: a.target, x: a.helpers.join(',') } : { k: 'atk', u: a.uid, t: a.target });
  else doAction(OPP, { k: 'end' });
}

// オンラインで相手の答え・えらびが来ないとき（相手が時間ぎれのまま止まった）、こちらから時間ぎれを書く
function stallGuard(sec, action) {
  clearTimeout(T.stall);
  if (mode !== 'online') return;
  T.stall = setTimeout(() => { if (g && g.duel) doAction(OPP, action); }, sec * 1000 + ONLINE.stallMs);
}

// ---------- 対決 ----------
function hideDuel() { $('s-duel').hidden = true; duelKey = ''; clearInterval(T.tick); clearTimeout(T.stall); clearInterval(T.resend); }

function countdown(sec, onEnd) {
  clearInterval(T.tick);
  const end = Date.now() + sec * 1000;
  let lastSec = sec;
  const tick = () => {
    const left = Math.max(0, end - Date.now());
    const cs = Math.ceil(left / 1000);
    if (cs !== lastSec) { lastSec = cs; if (cs >= 1 && cs <= 3) sfx.tick(); } // のこり3秒からカチカチ
    const s = $('d-sec'), bar = $('d-bar');
    if (s) s.firstChild.nodeValue = String(Math.ceil(left / 1000));
    if (bar) bar.style.transform = `scaleX(${left / (sec * 1000)})`;
    if (left <= 0) { clearInterval(T.tick); onEnd(); }
  };
  T.tick = setInterval(tick, 100);
  tick();
}

function duelHead(d, view) {
  const by = g.players[d.by];
  let left, msg;
  if (d.kind === 'attack') {
    const a = G.findCreature(g, d.attacker).c;
    const team = G.helpersOf(g, d);
    const P = team.reduce((n, c) => n + G.atkOf(c), G.atkOf(a));
    const tc = d.target === 'life' ? null : G.findCreature(g, d.target).c;
    const tgt = tc ? cardHTML(tc.id, { mini: true, fc: tc }) : `<div class="vs">ライフ ${g.players[d.answerer].life}</div>`;
    left = `${cardHTML(a.id, { mini: true, fc: a })}${team.map((c) => cardHTML(c.id, { mini: true, fc: c, cls: 'helper' })).join('')}<div class="vs">→</div>${tgt}`;
    const half = (n) => Math.round(n / 100) * 50;
    if (view === 'answerMe' && d.by === ME) msg = `${team.length ? `${team.length + 1}体でいっしょに攻撃！ 合計` : 'あなたの攻撃！ 攻撃力'} ${P}<small>${team.length ? '正解すれば成功・まちがえると失敗' : `まちがえると ${half(P)} に半分`}</small>`;
    else if (view === 'answerMe') msg = `${team.length ? `${team.length + 1}体がいっしょに` : `「${CARD[a.id].name}」`}攻撃力 ${P} の攻撃が来る！<small>${tc ? `まちがえると守備力 ${G.defOf(tc)} が ${half(G.defOf(tc))} に半分` : '正解すればダメージ半分'}</small>`;
    else msg = `${d.by === ME ? 'あなた' : esc(by.name)}の${team.length ? `いっしょに攻撃（合計 ${P}）` : '攻撃'}<small>${SUBJECTS[d.s].name}の問題</small>`;
  } else {
    const c = CARD[d.card];
    left = cardHTML(c.id, { mini: true });
    // ゆうごう：材料2体 → できる ゆうごう体
    const m1 = c.fx === 'fuse' ? G.findCreature(g, d.target)?.c : null, m2 = c.fx === 'fuse' ? G.findCreature(g, d.target2)?.c : null;
    if (m1 && m2) {
      const f = G.fuseStats(m1, m2);
      left = `${cardHTML(m1.id, { mini: true, fc: m1 })}<div class="vs">＋</div>${cardHTML(m2.id, { mini: true, fc: m2 })}<div class="vs">→</div>${cardHTML(f.id, { mini: true, fc: { atk: f.atk, def: f.def } })}`;
    }
    const n = d.total > 1 ? ` ${d.done + 1}/${d.total}問目` : '';
    msg = `${d.by === ME ? 'あなた' : esc(by.name)}の呪文「${c.name}」${n}<small>${spellHint(c)}</small>`;
  }
  const sec = view === 'pickMe' || view === 'answerMe' ? `<div class="sec" id="d-sec">0<small>秒</small></div>` : '';
  return `<div class="head">${left}<div class="msg">${msg}</div>${sec}</div>`;
}

// 呪文の「正解なら・まちがえたら」を数字で
function spellHint(c) {
  const v = c.v, h = Math.round(c.v / 2);
  switch (c.fx) {
    case 'rendan': case 'zap': return `まちがえると ${v}・正解すれば ${h} のダメージ`;
    case 'strike': return `まちがえると守備力 −${v}・正解すれば −${h}`;
    case 'seal': return 'まちがえると次のターン攻撃できない・正解すれば攻撃力半分';
    case 'barrier': return '正解なら次に受けるダメージ0・まちがえたら半分';
    case 'heal': return `正解ならライフ ＋${v}・まちがえたら ＋${h}`;
    case 'draw': return `正解なら ${v}枚・まちがえたら ${h}枚 引く`;
    case 'boost': return `正解なら攻撃力 ＋${v}・まちがえたら ＋${h}`;
    case 'defUp': return `正解なら守備力 ＋${v}・まちがえたら ＋${h}`;
    case 'allWeak': return `まちがえると全体の守備力 −${v}・正解すれば −${h}`;
    case 'bounce': return `まちがえると手札にもどる・正解すれば守備力 −${v}`;
    case 'swap': return `攻撃力と守備力を入れかえ・正解なら攻撃力 ＋${v}`;
    case 'mana': return `正解なら次のマナ ＋${v}・まちがえたら ＋${h}`;
    case 'steal': return `まちがえると ${v}・正解すれば ${h} うばわれる`;
    case 'teamUp': return `正解なら全員の攻撃力 ＋${v}・まちがえたら ＋${h}`;
    case 'copy': return 'まちがえるとコピーされる・正解すればコピーは半分の強さ';
    case 'allSeal': return 'まちがえると全員 次のターン攻撃できない・正解すれば攻撃力半分';
    case 'fuse': return `正解なら 2体の合計 ＋${v}・まちがえても合体はできる`;
    case 'field': return `正解なら攻撃力 ＋${v}・まちがえたら ＋${h}`;
  }
  return '';
}

function renderDuel() {
  const d = g.duel;
  const key = [g.history.length, d.kind, d.step, d.q?.id, d.done, d.choices?.map((q) => q.id).join(), d.ans?.[ME] ? 1 : 0].join('|');
  if (key === duelKey) return;
  duelKey = key;
  clearInterval(T.tick); clearTimeout(T.stall); clearInterval(T.resend);
  const box = $('s-duel');
  box.hidden = false;
  box.classList.remove('shake');
  box.style.setProperty('--c', SUBJECTS[d.s].color);
  const who = (i) => (i === ME ? 'あなた' : esc(g.players[i].name));

  if (d.step === 'pick') {
    if (d.by === ME) {
      let sel = -1;
      box.innerHTML = `${duelHead(d, 'pickMe')}<div class="timer"><i id="d-bar"></i></div>
        <div class="ttl">${d.kind === 'attack' ? 'どの問題で勝負する？<small>自分はとけて、相手がまちがえそうな問題をタップ</small>' : 'どの問題でとめにいく？<small>相手がまちがえそうな問題をタップ</small>'}</div>
        <div class="choices n${d.choices.length}" style="grid-template-columns:repeat(${d.choices.length},1fr)">
          ${d.choices.map((q, i) => `<button class="qcard" data-i="${i}"><span>${esc(q.q)}</span><span>${d.kind === 'attack' ? '' : `<span class="a">答え：${esc(showAnswer(q))}</span><br>`}<span class="g">${q.g}年</span></span></button>`).join('')}</div>
        <div class="go"><button class="btn gold big" id="d-go" disabled>${d.kind === 'attack' ? 'この問題で勝負' : 'この問題をぶつける'}</button></div>`;
      box.querySelector('.choices').onclick = (e) => {
        const b = e.target.closest('.qcard'); if (!b) return;
        sel = Number(b.dataset.i);
        box.querySelectorAll('.qcard').forEach((x) => x.classList.toggle('on', x === b));
        $('d-go').disabled = false;
      };
      $('d-go').onclick = () => { if (sel >= 0) { clearInterval(T.tick); doAction(ME, { k: 'pick', i: sel }); } };
      countdown(G.PICK_SEC, () => doAction(ME, { k: 'pick', i: sel >= 0 ? sel : Math.floor(Math.random() * d.choices.length) }));
    } else {
      box.innerHTML = `${duelHead(d, 'wait')}<div class="wait" style="top:200px">${who(d.by)}が問題をえらんでいる<span class="dots"></span></div>`;
      if (mode === 'cpu') schedule(() => doAction(OPP, { k: 'pick', i: cpuPick(d.choices) }), 1400 + Math.random() * 1400);
      else stallGuard(G.PICK_SEC, { k: 'pick', i: 0 });
    }
    return;
  }

  if (d.step === 'answer') {
    const both = d.kind === 'attack';
    if (G.needsAnswer(g, ME)) {
      box.innerHTML = `${duelHead(d, 'answerMe')}<div class="timer"><i id="d-bar"></i></div>
        <div class="qbig">${esc(d.q.q)}</div>
        <form class="ansrow" id="d-form" autocomplete="off">
          <input id="d-in" placeholder="${answerHint(d.q)}" enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false">
          <button class="btn gold big" type="submit">こたえる</button><button class="btn ghost" type="button" id="d-skip">わからない</button></form>
        <div class="warn" id="d-warn"></div>`;
      const input = $('d-in');
      let sent = false;
      const send = (text) => {
        if (sent) return; sent = true; clearInterval(T.tick); input.blur(); input.disabled = true;
        const act = () => doAction(ME, { k: 'ans', x: text == null ? null : text.slice(0, 40) });
        act();
        // オンラインで相手と同時に送ると片方が通らないことがあるので、通るまで送りなおす
        clearInterval(T.resend);
        T.resend = setInterval(() => { if (g && G.needsAnswer(g, ME)) act(); else clearInterval(T.resend); }, 400);
      };
      $('d-form').onsubmit = (e) => {
        e.preventDefault();
        const v = input.value.trim();
        if (!v) return;
        send(v);
      };
      $('d-skip').onclick = () => send(null);
      setTimeout(() => input.focus(), 50);
      countdown(G.ANSWER_SEC, () => send(null));
      // 攻撃はCPUも同時に答える
      if (both && mode === 'cpu') schedule(() => { if (g && G.needsAnswer(g, OPP)) doAction(OPP, { k: 'ans', x: cpuAnswer(d.q) }); }, 2500 + Math.random() * 4000);
    } else {
      const self = d.answerer === d.by;
      box.innerHTML = `${duelHead(d, 'wait')}<div class="qbig">${esc(d.q.q)}</div>
        <div class="wait">${self || both ? '' : `<span class="a">答え：${esc(showAnswer(d.q))}</span><br>`}${who(both ? OPP : d.answerer)}が答えている<span class="dots"></span></div>`;
      if (both) { if (mode !== 'cpu') stallGuard(G.ANSWER_SEC, { k: 'ans', x: null }); return; }
      if (mode === 'cpu') schedule(() => doAction(OPP, { k: 'ans', x: cpuAnswer(d.q) }), 2500 + Math.random() * 4000);
      else stallGuard(G.ANSWER_SEC, { k: 'ans', x: null });
    }
    return;
  }

  // 結果
  const o = d.outcome;
  const self = d.answerer === d.by;
  let big;
  if (d.correct) big = `<div class="big ok">せいかい！${self ? '' : ' バリア！'}</div>`;
  else big = `<div class="big ng">${d.input ? 'ざんねん…' : '時間ぎれ・パス'}${self ? '' : '　全力！'}</div>`;
  let inputLine = d.input ? `${who(d.answerer)}の答え：<span class="${d.correct ? '' : 'mine'}">${esc(d.input)}</span>　` : '';
  if (d.kind === 'attack') {
    // 2人とも答えた：自分の○×を大きく、2人の答えをならべる
    const my = d.ans[ME], op = d.ans[OPP];
    big = `<div class="big ${my.correct ? 'ok' : 'ng'}">${my.correct ? 'せいかい！' : my.input ? 'ざんねん…' : '時間ぎれ・パス'}</div>`;
    const one = (i, a) => `${who(i)} ${a.correct ? '○' : '×'}${a.input ? ` <span class="${a.correct ? '' : 'mine'}">${esc(a.input)}</span>` : ''}`;
    inputLine = `${one(ME, my)}　／　${one(OPP, op)}<br>`;
  }
  box.innerHTML = `${duelHead(d, 'wait')}<div class="res">${big}
    <div class="qa">${esc(d.q.q)}<br>${inputLine}答え <b>${esc(showAnswer(d.q))}</b></div>
    <div class="lines">${o.lines.map((l) => `<div>${esc(l)}</div>`).join('')}${newFusion(d, o)}</div></div>`;
  if (d.kind === 'attack' ? !d.ans[ME].correct : (!d.correct && !self && d.answerer === ME)) box.classList.add('shake');
  // 結果を見せたら、それぞれの画面で反映する（反映は入力なしで決まるので2台で同じ）
  const h = g.history.length;
  schedule(() => {
    if (!g || !g.duel || g.duel.step !== 'result' || g.history.length !== h) return;
    const before = snap();
    G.resolve(g);
    update();
    pops(before);
  }, 3200);
}

// はじめて作った ゆうごう体は、ずかんにのるお知らせを出す
function newFusion(d, o) {
  const f = d.by === ME ? o.fx.find((e) => e.t === 'fuse') : null;
  return f && !CU.hasFused(f.id) ? `<div class="newf">「${CARD[f.id].name}」が ずかんにのった！</div>` : '';
}

// ---------- 勝敗・ふりかえり ----------
function myStats() {
  const mine = g.history.filter((h) => h.answerer === ME);
  return {
    answered: mine.length,
    correct: mine.filter((h) => h.correct).length,
    blocked: mine.filter((h) => h.correct && h.kind === 'attack' && h.by !== ME).length,
  };
}
function showResult() {
  show('s-result');
  const st = myStats();
  const win = g.winner === ME, draw = g.winner === -1;
  if (!draw) (win ? sfx.win : sfx.lose)();
  // パック：ひきわけ以外はもらえる（やめたときは、ここに来ない）
  if (mode === 'cpu') store.set('guide', 'done'); // 案内は最初の1試合だけ
  if (!draw && !g.packGiven) { g.packGiven = true; CU.earnPack({ win, correct: st.correct, answered: st.answered }); }
  const nPack = CU.pendingCount();
  const op = esc(oppName());
  const why = g.endReason === 'turns' ? `${g.turnLimit}ターンで決着。ライフ ${g.players[ME].life} 対 ${g.players[OPP].life}`
    : g.endReason === 'left' ? `${op}がぬけたので、あなたの勝ち`
      : (win ? `${op}のライフを0にした！` : 'ライフが0になった');
  const again = mode === 'cpu' ? '<button class="btn ghost" id="r-again">もう1回</button>' : '<button class="btn ghost" id="r-again">もう1回</button>';
  $('s-result').innerHTML = `${win ? '<div class="r-rays"><i></i></div>' : ''}<div class="result-wrap">
    <div class="rbig ${win ? 'win' : 'lose'}">${draw ? 'ひきわけ' : win ? 'かち！' : 'まけ…'}</div>
    <div class="why">${why}</div>
    <div class="stats"><div><b>${st.answered}</b><span>答えた問題</span></div><div><b>${st.correct}</b><span>正解</span></div><div><b>${st.blocked}</b><span>守りで正解</span></div></div>
    ${nPack ? `<div class="r-pack"><button class="btn gold big glow" id="r-pack">🎁 パックを開ける</button><small>カード${CU.col.pending[0]}枚${win ? '・勝って＋1' : ''}${goodAnswers(st) ? '・7割正解で＋1' : ''}</small></div>` : ''}
    <div class="row-btns"><button class="btn ${nPack ? 'ghost' : 'gold'} big" id="r-review">ふりかえり</button>${again}<button class="btn ghost" id="r-title">タイトルへ</button></div></div>`;
  if (nPack) $('r-pack').onclick = () => CU.openPacks(() => {
    show('s-result');
    if (CU.pendingCount()) $('r-pack').textContent = `🎁 パックを開ける ×${CU.pendingCount()}`;
    else $('r-pack').parentElement.remove();
  });
  $('r-review').onclick = showReview;
  $('r-again').onclick = playAgain;
  $('r-title').onclick = goTitle;
}
function playAgain() {
  if (mode === 'cpu') { startCpuGame(); return; }
  // オンライン：待合室へもどる（ホストが前の試合を消す）
  net.unLog?.(); net.unLog = null;
  g = null;
  renderSubjects($('rm-subj'), true);
  show('s-room');
  if (net.room) renderRoom(net.room, false); // ここでは始めない（記録が新しくなってから）
  Net.setMe(net.db, net.code, { ready: false }).then(() => {
    if (net.room?.meta?.host === net.db.uid) return Net.resetGame(net.db, net.code);
  }).catch(() => {});
}
// 試合のとちゅうでやめる
function quitGame() {
  const msg = mode === 'online' ? 'この試合をやめて、部屋から出ますか？（相手の勝ちになります）' : 'この試合をやめて、タイトルにもどりますか？';
  if (!confirm(msg)) return;
  clearTimeout(T.cpu); clearTimeout(T.stall); clearInterval(T.tick);
  if (mode === 'online') leaveOnline();
  else { g = null; show('s-title'); }
}
function goTitle() { if (mode === 'online') leaveOnline(); else goHome(); }

function rvRow(h, label) {
  const s = SUBJECTS[h.q.s];
  return `<div class="rv" style="--c:${s.color}"><div class="s">${h.q.s}</div><div>${esc(h.q.q)}</div>
    <div class="ans">${h.input ? `${label}：<span class="${h.correct ? '' : 'mine'}">${esc(h.input)}</span><br>` : `${label}：答えなかった<br>`}答え <b>${esc(showAnswer(h.q))}</b></div></div>`;
}
function showReview() {
  show('s-review');
  const wrong = g.history.filter((h) => h.answerer === ME && !h.correct);
  const stopped = g.history.filter((h) => h.by === ME && h.answerer !== ME && h.correct);
  const score = Object.keys(SUBJECTS).map((k) => {
    const a = g.history.filter((h) => h.answerer === ME && h.q.s === k);
    return a.length ? `<div style="--c:${SUBJECTS[k].color}">${SUBJECTS[k].name} ${a.filter((h) => h.correct).length}/${a.length}</div>` : '';
  }).join('');
  $('s-review').innerHTML = `<div class="review">
    <h2>ふりかえり</h2>
    <div class="subj-score">${score || '<span class="rv-empty">答えた問題はなかった</span>'}</div>
    <h3>まちがえた問題<small>もう一度読んでおこう</small></h3>
    ${wrong.length ? wrong.map((h) => rvRow(h, 'あなた')).join('') : '<div class="rv-empty">まちがいゼロ！ ぜんぶ正解</div>'}
    <h3>相手にとめられた問題<small>あなたがぶつけて、正解された問題</small></h3>
    ${stopped.length ? stopped.map((h) => rvRow(h, esc(oppName()))).join('') : '<div class="rv-empty">とめられた問題はなかった</div>'}
    <div class="row-btns" style="margin:26px 0 10px"><button class="btn gold big" id="v-again">もう1回</button><button class="btn ghost" id="v-title">タイトルへ</button></div></div>`;
  $('v-again').onclick = playAgain;
  $('v-title').onclick = goTitle;
}

// ---------- 音 ----------
function soundBtn() { return `<button class="quit sound-btn ${soundOn() ? '' : 'off'}" data-sound title="音の入/切">${soundOn() ? '🔊' : '🔇'}</button>`; }
function paintSoundBtns() {
  document.querySelectorAll('[data-sound]').forEach((b) => { b.textContent = soundOn() ? '🔊' : '🔇'; b.classList.toggle('off', !soundOn()); });
}
$('title-sound').outerHTML = soundBtn();
// iPad はタップで音を起こす。ボタンやカードをタップしたら小さな音
stage.addEventListener('pointerdown', unlock, true);
stage.addEventListener('click', (e) => {
  const sb = e.target.closest('[data-sound]');
  if (sb) { setSound(!soundOn()); paintSoundBtns(); if (soundOn()) { unlock(); sfx.tap(); } e.stopPropagation(); return; }
  if (e.target.closest('button:not([disabled]), .card[data-uid], .qcard')) sfx.tap();
}, true);

// ためし用（ブラウザの検証で使う）
window.__md = { get g() { return g; }, G, update, cardHTML, net, doAction, get ME() { return ME; } };
