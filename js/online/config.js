// オンライン対戦の設定
//
// Firebase の設定。Firebase コンソールの「プロジェクトの設定 → マイアプリ」に出る firebaseConfig をここに貼る。
// null のあいだは「テストモード」（同じパソコンの別のタブどうしだけで対戦できる）。
// URL に ?local をつけても、テストモードになる。
// ※ この値はパスワードではなく、公開して使うもの。安全は database.rules.json のルールで守る。
// 漢字すごろくと同じ Firebase プロジェクト（kanji-sugoroku）を使う。このゲームの記録は duel/ の下だけ。
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCnaSPbMPaflYHbwEyNSKv_fvtQcqNjGJQ',
  authDomain: 'kanji-sugoroku.firebaseapp.com',
  databaseURL: 'https://kanji-sugoroku-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'kanji-sugoroku',
  storageBucket: 'kanji-sugoroku.firebasestorage.app',
  messagingSenderId: '131814897211',
  appId: '1:131814897211:web:a0982564975a5d61480e1e',
};

export const ONLINE = {
  root: 'duel/rooms',
  nameMaxLength: 8,
  offlineMs: 60000,     // 相手の通信が切れたまま、これだけたったら のこった人の勝ち
  stallMs: 8000,        // 相手が時間ぎれのあと、これだけたっても答えが来なければ、こちらから「時間ぎれ」を書く
  roomExpireHours: 6,   // これより古い部屋は、同じ番号で作りなおせる
};
