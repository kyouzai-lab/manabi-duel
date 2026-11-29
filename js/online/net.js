// 部屋と行動の記録（2台が同じ「運のたね」から同じ試合を動かし、行動だけを送り合う）
//
// duel/rooms/{4けた}/
//   meta    { createdAt, host, status: 'lobby' | 'playing' }
//   members { [uid]: { name, subjects, ready, online, joinedAt, left } }
//   game    { seed, first, order: [ホストのuid, あとから来た人のuid] }   … ホストが書く
//   log     { [0,1,2,…]: { k, p, … } }                                 … 早い者勝ちで1つずつ
import { FIREBASE_CONFIG, ONLINE } from './config.js';
import { createLocalDb } from './localDb.js';

let dbPromise = null;
export function getDb() {
  if (!dbPromise) {
    const local = !FIREBASE_CONFIG || new URLSearchParams(location.search).has('local');
    dbPromise = local
      ? Promise.resolve(createLocalDb())
      : import('./firebaseDb.js').then((m) => m.createFirebaseDb(FIREBASE_CONFIG));
  }
  return dbPromise;
}
export const isTestMode = () => !FIREBASE_CONFIG || new URLSearchParams(location.search).has('local');

const R = (code, sub = '') => `${ONLINE.root}/${code}${sub ? '/' + sub : ''}`;

function presence(db, code) {
  const me = R(code, `members/${db.uid}`);
  db.onDisconnectSet(`${me}/online`, false);
  db.onConnected((on) => { if (on) db.set(`${me}/online`, true).catch(() => {}); });
}

export async function createRoom(db, { name, subjects }) {
  const now = db.now();
  for (let tries = 0; tries < 20; tries++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    const meta = await db.get(R(code, 'meta'));
    const old = meta && meta.createdAt < now - ONLINE.roomExpireHours * 3600000;
    if (meta && !old) continue;
    if (old) await db.remove(R(code)).catch(() => {});
    await db.set(R(code), {
      meta: { createdAt: now, host: db.uid, status: 'lobby' },
      members: { [db.uid]: { name, subjects, ready: false, online: true, joinedAt: now, left: false } },
    });
    presence(db, code);
    return code;
  }
  throw new Error('部屋を作れませんでした。もう一度ためしてね');
}

export async function joinRoom(db, code, { name, subjects }) {
  const room = await db.get(R(code));
  if (!room || !room.meta) return { ok: false, why: 'その部屋は見つからないよ。番号をたしかめてね' };
  const members = Object.entries(room.members || {}).filter(([, m]) => !m.left);
  const already = members.some(([uid]) => uid === db.uid);
  if (!already && (members.length >= 2 || room.meta.status !== 'lobby')) return { ok: false, why: 'この部屋はもう対戦中だよ' };
  await db.set(R(code, `members/${db.uid}`), { name, subjects, ready: false, online: true, joinedAt: db.now(), left: false });
  presence(db, code);
  return { ok: true };
}

export const watchRoom = (db, code, cb) => db.listen(R(code), cb);
export const setMe = (db, code, patch) => db.update(R(code, `members/${db.uid}`), patch);

// ホスト：2人ともじゅんびOKになったら試合を始める
export async function startGame(db, code, room, short = false) {
  const order = Object.entries(room.members).filter(([, m]) => !m.left).sort((a, b) => a[1].joinedAt - b[1].joinedAt).map(([uid]) => uid);
  if (order[0] !== db.uid) order.reverse();
  // 試合の長さは seed の奇数・偶数で伝える（奇数＝みじかい10ターン）。Firebase のルールを変えずにすむように
  const game = { seed: Math.floor(Math.random() * 2 ** 31) * 2 + (short ? 1 : 0), first: Math.random() < 0.5 ? 0 : 1, order, at: db.now() };
  await db.remove(R(code, 'log')); // 前の試合の記録が残っていたら消す
  await db.set(R(code, 'game'), game);
  await db.update(R(code, 'meta'), { status: 'playing' });
}

// 行動の記録を番号順に受けとる
export function listenLog(db, code, cb) {
  const got = {};
  let next = 0;
  return db.listenChildAdded(R(code, 'log'), (key, val) => {
    got[key] = val;
    while (got[next] !== undefined) { cb(next, got[next]); next++; }
  });
}
// n 番目の行動を書く（だれかが先に書いていたら false）
export const sendAction = (db, code, n, action) => db.claim(R(code, `log/${n}`), action);

// ホスト：試合のあと待合室へもどる（前の試合を消す）
export async function resetGame(db, code) {
  await db.remove(R(code, 'game'));
  await db.remove(R(code, 'log'));
  await db.update(R(code, 'meta'), { status: 'lobby' });
}

export async function leaveRoom(db, code) {
  db.cancelOnDisconnect();
  await db.update(R(code, `members/${db.uid}`), { left: true, online: false }).catch(() => {});
}
