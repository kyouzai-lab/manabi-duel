// ためし用：ブラウザのコンソールで import('/scripts/test-bot.js') すると、自分の番を自動で進める
// （2つのタブで両方動かすと、オンライン対戦を最後まで通せる。アプリ本体からは読みこまない）
import { cpuNext } from '../js/cpu.js';

window.__fast = true;
const md = window.__md;
clearInterval(window.__bot);
window.__bot = setInterval(() => {
  try {
    const g = md.g, ME = md.ME;
    if (!g || g.phase === 'over') return;
    const d = g.duel;
    if (d) {
      if (d.step === 'pick' && d.by === ME && document.querySelector('.qcard') && !md.net.sending) {
        document.querySelectorAll('.qcard')[0].click();
        document.getElementById('d-go').click();
      } else if (d.step === 'answer' && (d.kind === 'attack' ? !d.ans[ME] : d.answerer === ME) && document.getElementById('d-in') && !document.getElementById('d-in').disabled && !md.net.sending) {
        document.getElementById('d-in').value = Math.random() < 0.5 ? d.q.a : 'ちがう';
        document.querySelector('#d-form button[type=submit]').click();
      }
      return;
    }
    if (g.active === ME && !md.net.sending) {
      const a = cpuNext(g, ME);
      if (a.type === 'play') md.doAction(ME, a.target2 != null ? { k: 'play', u: a.uid, t: a.target, x: String(a.target2) } : { k: 'play', u: a.uid, t: a.target });
      else if (a.type === 'attack') md.doAction(ME, a.helpers?.length ? { k: 'atk', u: a.uid, t: a.target, x: a.helpers.join(',') } : { k: 'atk', u: a.uid, t: a.target });
      else md.doAction(ME, { k: 'end' });
    }
  } catch (e) { window.__botErr = String(e); }
}, 150);
