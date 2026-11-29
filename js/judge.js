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

export function isCorrect(input, q) {
  const got = normalizeAnswer(input);
  if (!got) return false;
  return [q.a].concat(q.alt || []).some((a) => normalizeAnswer(a) === got);
}

// 漢字に変換してしまったか（答えはひらがなか数字）
export function hasKanji(text) {
  return /[々㐀-䶿一-鿿豈-﫿]/.test(String(text || ''));
}
