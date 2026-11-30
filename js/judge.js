// 答えの判定（早押しクイズ hayaoshi/js/judge.js と同じルール）
// 入力と正解の両方を同じルールで直してから比べる。
export function normalizeAnswer(text) {
  let s = String(text || '');
  s = s.normalize('NFKC').toLowerCase(); // 全角数字・全角英字 → 半角
  s = s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)); // カタカナ → ひらがな
  s = s.replace(/(\d)[。.．](?=\d)/g, '$1.'); // 「3。14」も小数点に
  s = s.replace(/t(?=ち)/g, 'っ'); // ローマ字の「itchi」→「いっち」
  s = s.replace(/[\s　]/g, '');
  s = s.replace(/[ー\-－・、。,]/g, '');
  return s;
}

// 「「快晴」。この漢字の読み方は？」のような読みの問題か（問題の字を写しただけでは正解にしない）
function isReadingQ(q) {
  return /読み/.test(q.q);
}

// 正解として受けつける答え（ひらがな・漢字の両方）。読みの問題は、問題に出ている漢字をはずす
function answers(q) {
  const all = [q.a].concat(q.alt || []);
  if (!isReadingQ(q)) return all;
  return all.filter((a) => !(hasKanji(a) && q.q.includes(a)));
}

export function isCorrect(input, q) {
  const got = normalizeAnswer(input);
  if (!got) return false;
  return answers(q).some((a) => normalizeAnswer(a) === got);
}

// 画面に出す答え：漢字があれば漢字（読みの問題・数字の答えはそのまま）
export function showAnswer(q) {
  if (isReadingQ(q) || /^\d/.test(q.a) || hasKanji(q.a)) return q.a;
  return (q.alt || []).find((a) => hasKanji(a)) || q.a;
}

// 入力欄のヒント：読みの問題だけ「ひらがなで」
export function answerHint(q) {
  return isReadingQ(q) ? 'ここをタップして、ひらがなで' : 'ここをタップして、漢字かひらがなで';
}

// 漢字がふくまれているか
export function hasKanji(text) {
  return /[々㐀-䶿一-鿿豈-﫿]/.test(String(text || ''));
}
