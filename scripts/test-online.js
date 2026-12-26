// ためし用：2つのタブのオンライン対戦を、コンソールから1手ずつ動かす（アプリ本体からは読みこまない）
//   どちらのタブでも  await import('/scripts/test-online.js')  → window.__t が使える
//   __t.info()            今のようす（手札・場・対決）を短く返す
//   __t.play('sas13', 対象の uid, 2体目の uid)   手札のカードを id で出す
//   __t.atk(攻撃する uid, 相手の uid か 'life')・__t.pick(0)・__t.ans(true か false)・__t.end()
//   __t.hash()            試合の状態の指紋（2つのタブで同じなら、同じ試合になっている）
import { CARD } from '../js/cards.js';

window.__fast = true;
const md = window.__md;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 送った行動が反映されるまで待つ（番号が進むか、2秒たつまで）
async function send(a) {
  const n = md.net.applied;
  if (md.net.sending) return 'sending';
  md.doAction(md.ME, a);
  for (let i = 0; i < 40 && md.net.applied === n; i++) await wait(50);
  await wait(60);
  return md.net.applied > n ? 'ok' : 'NG（反映されない）';
}

const cr = (c) => `${c.uid}:${c.id}(${c.atk}/${c.def})`;

window.__t = {
  info() {
    const g = md.g, ME = md.ME;
    if (!g) return '試合なし';
    const d = g.duel;
    return {
      me: ME, active: g.active, turn: g.turn, phase: g.phase, n: md.net.applied,
      life: g.players.map((p) => p.life), mana: g.players.map((p) => `${p.mana}/${p.manaMax}`),
      hand: g.players[ME].hand.map((h) => `${h.uid}:${h.id}`).join(' '),
      board: g.players.map((p) => p.field.map(cr).join(' ')),
      trap: g.players.map((p) => (p.trap ? p.trap.id : '-')), field: g.field ? `${g.field.id}@${g.field.by}` : '-',
      duel: d ? `${d.kind}/${d.step} by${d.by ?? ''} ans${d.answerer ?? ''} ${d.q ? 'q' : ''}` : '-',
    };
  },
  play(id, t = null, x = null) {
    const g = md.g, h = g.players[md.ME].hand.find((c) => c.id === id || c.uid === id);
    if (!h) return '手札にない';
    const r = md.G.canPlay(g, md.ME, h.uid);
    if (!r.ok) return `出せない：${r.why}`;
    const a = { k: 'play', u: h.uid };
    if (t != null) a.t = t;
    if (x != null) a.x = String(x);
    return send(a);
  },
  atk: (u, t) => send({ k: 'atk', u, t }),
  pick: (i = 0) => send({ k: 'pick', i }),
  ans(correct = true) { const q = md.g.duel?.q; return q ? send({ k: 'ans', x: correct ? String(q.a) : 'ちがう' }) : '問題なし'; },
  end: () => send({ k: 'end' }),
  name: (id) => CARD[id]?.name,
  // 状態の指紋。2つのタブで同じなら、同じ試合になっている
  hash() {
    const s = JSON.stringify(md.g, (k, v) => (typeof v === 'function' ? undefined : v));
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return `${md.net.applied}:${s.length}:${h >>> 0}`;
  },
  log: (n = 6) => (md.g.log || []).slice(-n),
};
