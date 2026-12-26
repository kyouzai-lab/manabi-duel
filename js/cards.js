// カード200種類（4教科 × クリーチャー34・呪文16）＋ゆうごう体10種類。名前・絵はすべてオリジナル。
// c29〜c34・s13〜s16 と ゆうごう体は 第3弾（2026-12-25 追加、docs/12-new-cards3.md）
// c15〜c21・s7〜s9 はパックからだけ出るカード（2026-11-29 追加、docs/09-new-cards.md）
//
// クリーチャーは 攻撃力(atk) と 守備力(def) をもつ。攻撃するときは攻撃力、攻撃されたときは守備力で受ける。
// 攻撃力が守備力より大きければ、守った側はこわれて、こえた分だけ相手のライフも減る。
// 守備力のほうが大きければ、攻撃した側はこわれずに、差の分だけ自分のライフが減る。
// 特技 ab
//   pick4     … 攻撃するとき、問題を4つから選べる
//   heal      … 出たとき、自分のライフ +500
//   draw1     … 出たとき、カードを1枚引く
//   drawOnWin … 相手のクリーチャーをたおしたら、カードを1枚引く
//   rush      … 出たターンから攻撃できる（すばやい）
//   guard     … 相手は、このクリーチャーから先に攻撃しないといけない（まもり）
//   twice     … 1ターンに2回攻撃できる（れんげき）
//   grow      … 攻撃して相手がまちがえるたびに、攻撃力 +300（せいちょう）
//   entry     … 出たとき、相手のライフ −400（でばな）
//   leap      … 相手のまもりを無視して攻撃できる（とびこえ）
//   reflect   … 攻撃されたとき、自分が正解するとその攻撃は 0（はねかえし）
//   revive    … たおされたら1回だけ手札にもどる（ふっかつ）
//   cheer     … 場にいるあいだ、ほかの味方の攻撃力 +300（おうえん）
//   master    … 攻撃の問題を5つから選べる。自分がまちがえても攻撃力は 3/4（ちしきの王）
//   seed      … ゆうごうの材料になると、ゆうごう体の攻守 +500（ゆうごうのたね）
//   evo       … 同じ教科の自分のクリーチャーに重ねて出す。出たターンから攻撃できる（しんか）
//   evo2      … しんか＋下のクリーチャーの攻守の半分をもらう（大しんか）
//   untrap    … 出たとき、相手のわなを1まいこわす（わなやぶり）
//   sneak     … 相手にクリーチャーがいても直接攻撃できる（すりぬけ）
//   slayer    … 攻撃で自分が正解すると、相手のほうが強くても相打ち（あいうち）
//   kiwami    … ゆうごう体（同じ教科）。問題を5つから選べる・まもりを無視（きわみ）
//   duo       … ゆうごう体（ちがう教科）。2つの教科から2問ずつ選べる・たおされたら材料の強いほうがもどる（ふたつの力）
//
// 呪文 fx と ask（だれが答えるか）
//   ask:'opp'  … 相手に問題を出す。相手が正解すると効果は半分
//   ask:'self' … 自分が答える。正解なら全部、まちがえると半分
//   ask:'none' … 問題なし（問題えらびに効く）
// 第3弾の呪文
//   fuse       … 自分のクリーチャー2体を合体して ゆうごう体に（攻守は2体の合計。正解ならさらに +v）
//   trapPit    … わな。ふせておいて、相手が攻撃してきたとき ひらく（問題は その攻撃の問題）
//   trapMirror … わな。相手の攻撃で自分のライフが減るとき ひらく
//   field      … フィールド。場に1まいだけ。おいた人の その教科のクリーチャー全部の攻撃力 +v

import { ART_IDS } from './art-list.js';

export const SUBJECTS = {
  国: { name: '国語', color: '#e0457b', light: '#f5a3c0' },
  算: { name: '算数', color: '#4a8cff', light: '#9cc3ff' },
  社: { name: '社会', color: '#e08a2e', light: '#f6c48a' },
  理: { name: '理科', color: '#2fbf71', light: '#9be6bd' },
};

// 教科の紋章の絵（assets/emblem/〇〇.jpg）。4つそろったら、〇の文字のかわりに絵を出す（?emblem でできた分だけ試せる）
export const EMBLEM = { 国: 'ko', 算: 'sa', 社: 'sh', 理: 'ri' };
const EM_ALL = Object.keys(SUBJECTS).every((k) => EMBLEM[k]);
const EM_TRY = typeof location !== 'undefined' && location.search.includes('emblem');
export function orbHTML(k, cls = 'orb') {
  return (EM_ALL || EM_TRY) && EMBLEM[k]
    ? `<span class="${cls} em" style="background-image:url(assets/emblem/${EMBLEM[k]}.jpg)"></span>`
    : `<span class="${cls}">${k}</span>`;
}

// どの教科も同じ「型」（コスト・攻撃力・守備力・特技）で、名前と絵だけちがう
const FRAME = [
  { cost: 1, atk: 600, def: 400, ab: null, tribe: '妖精族' },
  { cost: 1, atk: 300, def: 600, ab: 'guard', tribe: 'スライム族' },
  { cost: 2, atk: 1000, def: 600, ab: null, tribe: 'けもの族' },
  { cost: 2, atk: 900, def: 500, ab: 'rush', tribe: 'けもの族' },
  { cost: 2, atk: 400, def: 1100, ab: 'guard', tribe: 'まもり族' },
  { cost: 3, atk: 1400, def: 800, ab: 'pick4', tribe: '騎士族' },
  { cost: 3, atk: 1100, def: 900, ab: 'draw1', tribe: '鳥族' },
  { cost: 3, atk: 600, def: 1500, ab: 'guard', tribe: 'ゴーレム族' },
  { cost: 4, atk: 1600, def: 1400, ab: 'heal', tribe: 'ゴーレム族' },
  { cost: 4, atk: 1900, def: 900, ab: 'rush', tribe: 'けもの族' },
  { cost: 5, atk: 2600, def: 1500, ab: 'drawOnWin', tribe: 'まじゅう族' },
  { cost: 5, atk: 2000, def: 2300, ab: 'guard', tribe: 'きょじゅう族' },
  { cost: 6, atk: 3100, def: 1900, ab: 'twice', tribe: 'ドラゴン族' },
  { cost: 7, atk: 3500, def: 2400, ab: 'twice', tribe: 'でんせつ族' },
  // c11〜c21（レア以上）は 2026-12-02 に攻守+10%（基本デッキが全部そろいに51%勝っていた→36%）
  // ここからパック用（c15〜c21）
  { cost: 1, atk: 600, def: 600, ab: 'grow', tribe: 'ちびっこ族', pack: true },
  { cost: 2, atk: 900, def: 800, ab: 'entry', tribe: 'けもの族', pack: true },
  { cost: 3, atk: 1300, def: 1100, ab: 'leap', tribe: 'けもの族', pack: true },
  { cost: 3, atk: 800, def: 1800, ab: 'reflect', tribe: 'まもり族', pack: true },
  { cost: 4, atk: 1700, def: 1400, ab: 'revive', tribe: 'ふしぎ族', pack: true },
  { cost: 5, atk: 2200, def: 2000, ab: 'cheer', tribe: 'おうえん族', pack: true },
  { cost: 7, atk: 3700, def: 2900, ab: 'master', tribe: 'でんせつ族', pack: true },
  // ここからパック用・第2弾（c22〜c28、2026-12-02。仕様 docs/10-new-cards2.md）
  { cost: 2, atk: 800, def: 700, ab: 'kake', tribe: 'ふしぎ族', pack: true },
  { cost: 3, atk: 1100, def: 1000, ab: 'call', tribe: 'なかま族', pack: true },
  { cost: 3, atk: 1200, def: 1100, ab: 'freeze', tribe: 'こおり族', pack: true },
  { cost: 3, atk: 900, def: 1500, ab: 'study', tribe: 'まなび族', pack: true },
  { cost: 4, atk: 1700, def: 1300, ab: 'boom', tribe: 'ばくはつ族', pack: true },
  { cost: 5, atk: 2200, def: 1800, ab: 'split', tribe: 'ぶんしん族', pack: true },
  { cost: 6, atk: 2600, def: 2300, ab: 'comeback', tribe: 'でんせつ族', pack: true },
  // ここからパック用・第3弾（c29〜c34、2026-12-25。仕様 docs/12-new-cards3.md）
  { cost: 1, atk: 600, def: 600, ab: 'seed', tribe: 'たね族', pack: true },
  { cost: 2, atk: 1500, def: 1200, ab: 'evo', tribe: 'しんか族', pack: true },
  { cost: 2, atk: 1000, def: 800, ab: 'untrap', tribe: 'みやぶり族', pack: true },
  { cost: 3, atk: 800, def: 1000, ab: 'sneak', tribe: 'かげ族', pack: true },
  { cost: 3, atk: 1200, def: 1000, ab: 'slayer', tribe: 'しょうぶ族', pack: true },
  { cost: 4, atk: 1600, def: 1300, ab: 'evo2', tribe: 'しんか族', pack: true },
];

const NAMES = {
  算: [['テンテン・ピクシー', '✨'], ['カズノ・スライム', '🫧'], ['ブンスウ・リザード', '🦎'], ['ケイサン・ラビット', '🐇'], ['ジョウギ・ガード', '📏'],
    ['ヒレイ・ナイト', '🛡️'], ['タンイ・アウル', '🦉'], ['ズケイ・トータス', '🔷'], ['エンシュウ・ゴーレム', '⭕'], ['ハンピレイ・ウルフ', '🐺'],
    ['カクド・ドラゴン', '🐉'], ['タイセキ・マンモス', '🧊'], ['ムゲン・フェニックス', '🔥'], ['カズノオウ・レオ', '🦁'],
    ['プラス・ヒヨコ', '🐤'], ['ワリザン・ハチ', '🐝'], ['グラフ・カンガルー', '🦘'], ['タイショウ・クリスタル', '💎'], ['ゼロ・ファントム', '👻'],
    ['シキ・ドルフィン', '🐬'], ['タメンタイ・オメガドラゴン', '🐲'],
    ['カクリツ・ダイス', '🎲'], ['バイスウ・アント', '🐜'], ['ヒキザン・ペンギン', '🐧'], ['ソロバン・ハムスター', '🐹'], ['アマリ・ボム', '💣'],
    ['ゴウドウ・ジェミニ', '👯'], ['ギャクスウ・ドラゴン', '🌀'],
    ['ヤクスウ・エッグ', '🥚'], ['タイブンスウ・リザード', '🦎'], ['ケンザン・フェレット', '🔎'], ['ショウスウテン・ホタル', '✨'], ['イコール・スコーピオン', '🦂'], ['オクチョウ・レックス', '🦖']],
  社: [['ハニワ・ぼうや', '🗿'], ['ドキ・スライム', '🏺'], ['コフン・モグラ', '⛰️'], ['ハシリ・アシガル', '🏃'], ['ドグウ・ガード', '🪆'],
    ['ミヤコ・サムライ', '⚔️'], ['チズ・ハト', '🗺️'], ['イシガキ・ゴーレム', '🧱'], ['ジョウカク・ゴーレム', '🏯'], ['イクサ・ホース', '🐎'],
    ['ショウグン・タイガー', '🐯'], ['カイヅカ・マンモス', '🐚'], ['テンカ・ドラゴン', '🐲'], ['ミンシュ・フェニックス', '🦅'],
    ['マキモノ・こぞう', '📜'], ['ホラガイ・ガエル', '🐸'], ['ニンジャ・ムササビ', '🥷'], ['ドウタク・ガード', '🔔'], ['ダルマ・ゴーレム', '🎎'],
    ['マツリ・シシ', '🏮'], ['レキシ・キュウビ', '🦊'],
    ['センゴク・ダイス', '🎲'], ['ムラオサ・ヤヨイ', '🌾'], ['ユキグニ・オオカミ', '🐺'], ['テラコヤ・シカ', '🦌'], ['ハナビ・ダマ', '🎆'],
    ['カゲムシャ', '🎭'], ['ゲコクジョウ・オロチ', '🐍'],
    ['カイコ・マユ', '🥚'], ['アシガル・タイショウ', '🚩'], ['オンミツ・イタチ', '🔎'], ['ヒキャク・ハヤブサ', '🦅'], ['リョウセイバイ・カマキリ', '⚖️'], ['ブンメイ・スチームドラゴン', '🚂']],
  理: [['タネツブ・スプラウト', '🌱'], ['ミジンコ・スライム', '🦠'], ['ジシャク・ビートル', '🪲'], ['カイロ・リス', '🐿️'], ['カセキ・シェル', '🐌'],
    ['デンキ・ウルフ', '⚡'], ['ケンビキョウ・アウル', '🔬'], ['ガンセキ・ゴーレム', '🪨'], ['フラスコ・ゴーレム', '⚗️'], ['イナズマ・チーター', '🐆'],
    ['セイザ・グリフォン', '🌌'], ['チソウ・トータス', '🐢'], ['タイヨウ・ドラゴン', '☀️'], ['ギンガ・フェニックス', '🌠'],
    ['オタマ・ジャクシー', '🐸'], ['ハチドリ・スパーク', '🐦'], ['バッタ・ジャンパー', '🦗'], ['ミラー・ビートル', '🪞'], ['サナギ・バタフライ', '🦋'],
    ['ミツバチ・クイーン', '👑'], ['コスモ・クジラ', '🐋'],
    ['フリコ・コウモリ', '🦇'], ['メダカ・スクール', '🐟'], ['ヒョウテン・シロクマ', '🐻‍❄️'], ['カンサツ・カメレオン', '🦎'], ['ホウセンカ・ボム', '🌺'],
    ['プラナリア・ツイン', '🪱'], ['ニッショク・ドラゴン', '🌑'],
    ['ジュセイ・エッグ', '🥚'], ['セイチュウ・カブト', '🪲'], ['リトマス・ヤモリ', '🔎'], ['スイジョウキ・ゴースト', '💨'], ['チュウワ・コブラ', '🐍'], ['シソチョウ・ウイング', '🪶']],
  国: [['コトダマ', '💬'], ['ヒラガナ・スライム', '🫠'], ['フデ・フォックス', '🦊'], ['ハヤクチ・ツバメ', '🐦'], ['スズリ・ガード', '⬛'],
    ['カンジ・ナイト', '🈴'], ['ジショ・アウル', '📖'], ['ブシュ・ゴーレム', '🧩'], ['スミ・ゴーレム', '🖌️'], ['ハイク・クレイン', '🕊️'],
    ['モノガタリ・グリフォン', '📚'], ['コトワザ・タヌキ', '🦝'], ['ショドウ・ドラゴン', '🐉'], ['コトノハ・フェニックス', '🍁'],
    ['ショモツ・ムシ', '🐛'], ['オノマトペ・ゴリラ', '🦍'], ['カルタ・ウサギ', '🐰'], ['ハンタイゴ・ミラー', '🪞'], ['ツクモ・チョウチン', '🏮'],
    ['ラクゴ・ネコ', '🐱'], ['ゴジュウオン・オウ', '🐉'],
    ['カケコトバ・ダイス', '🎲'], ['ジュクゴ・コアラ', '🐨'], ['ユキオンナ', '❄️'], ['ドクショ・ヒツジ', '🐑'], ['カンシャク・ダマ', '💥'],
    ['ヤマビコ', '🏔️'], ['ドンデン・ドラゴン', '🐲'],
    ['ヘン・コゾウ', '🥚'], ['カンジ・スライム', '🈴'], ['スイコウ・キツツキ', '🔎'], ['ギョウカン・ネズミ', '🐭'], ['ムジュン・ヤマアラシ', '🦔'], ['ヤマトコトバ・オオカミ', '🐺']],
};

// 第3弾の数字（sim で決めた。docs/12-new-cards3.md）
export const FUSE_BONUS = 500; // ゆうごうで正解したときの 攻守＋
export const SEED_BONUS = 500; // 【ゆうごうのたね】1体につき 攻守＋
export const FIELD_ATK = 300;  // フィールドの 攻撃力＋（まちがえたら半分）

// 呪文 [名前, fx, ask, v, cost, target, 絵, おまけ]
const SPELLS = {
  算: [['コンパスのねらい', 'aim', 'none', 5, 1, null, '🎯'], ['分度器の矢', 'strike', 'opp', 1600, 3, 'oppCreature', '🏹'],
    ['れんぞく計算', 'rendan', 'opp', 700, 3, null, '🔢', { count: 2 }], ['わり算バリア', 'barrier', 'self', 1, 2, null, '➗'],
    ['かけ算パワー', 'boost', 'self', 1000, 1, 'myCreature', '✖️'], ['公式ひらめき', 'draw', 'self', 2, 2, null, '💡'],
    ['図形の大爆発', 'allWeak', 'opp', 800, 4, null, '💥'], ['九九の早わざ', 'mana', 'self', 2, 1, null, '🧮'], ['線対称の鏡', 'swap', 'self', 300, 1, 'myCreature', '🪞'],
    ['みんなでたし算', 'teamUp', 'self', 600, 2, null, '➕'], ['合同コピー', 'copy', 'opp', 0, 3, 'oppCreature', '📋'], ['0のふういん', 'allSeal', 'opp', 1, 3, null, '0️⃣'],
    ['合体のたし算', 'fuse', 'self', FUSE_BONUS, 2, 'fuse', '➕'], ['ひっかけ問題', 'trapPit', 'none', 0, 2, null, '🕳️', { trap: true }], ['点対称のはね返し', 'trapMirror', 'none', 0, 2, null, '🔁', { trap: true }], ['方眼の世界', 'field', 'self', FIELD_ATK, 2, null, '🌐']],
  社: [['しろの守り', 'barrier', 'self', 1, 2, null, '🏰'], ['ふういんの巻物', 'seal', 'opp', 1, 2, 'oppCreature', '📜'],
    ['年表のちから', 'heal', 'self', 1000, 2, null, '📅'], ['いっせいの矢', 'zap', 'opp', 1200, 3, null, '🎌'],
    ['法律の盾', 'defUp', 'self', 1000, 1, 'myCreature', '⚖️'], ['れきし早問題', 'rendan', 'opp', 700, 3, null, '⏳', { count: 2 }],
    ['楽市楽座', 'mana', 'self', 2, 1, null, '🪙'], ['関所の通せんぼ', 'bounce', 'opp', 600, 3, 'oppCreature', '⛩️'], ['年貢のとりたて', 'steal', 'opp', 800, 4, null, '🌾'],
    ['一揆のちから', 'teamUp', 'self', 600, 2, null, '✊'], ['遣唐使のまなび', 'copy', 'opp', 0, 3, 'oppCreature', '⛵'], ['鎖国の門', 'allSeal', 'opp', 1, 3, null, '🚪'],
    ['同盟のちかい', 'fuse', 'self', FUSE_BONUS, 2, 'fuse', '🤝'], ['空ぼりのわな', 'trapPit', 'none', 0, 2, null, '🕳️', { trap: true }], ['かえし矢のじん', 'trapMirror', 'none', 0, 2, null, '🔁', { trap: true }], ['にぎわう城下町', 'field', 'self', FIELD_ATK, 2, null, '🏘️']],
  理: [['ひらめき電球', 'draw', 'self', 2, 2, null, '💡'], ['光合成パワー', 'boost', 'self', 1000, 1, 'myCreature', '🍃'],
    ['いなずまの実験', 'zap', 'opp', 1200, 3, null, '🌩️'], ['てこのバリア', 'barrier', 'self', 1, 2, null, '⚙️'],
    ['冷やして固める', 'seal', 'opp', 1, 2, 'oppCreature', '❄️'], ['化石のよろい', 'defUp', 'self', 1000, 1, 'myCreature', '🦴'],
    ['火山の大噴火', 'allWeak', 'opp', 800, 4, null, '🌋'], ['電磁石スイッチ', 'swap', 'self', 300, 1, 'myCreature', '🧲'], ['食物連鎖', 'steal', 'opp', 800, 4, null, '🔄'],
    ['電池の直列', 'teamUp', 'self', 600, 2, null, '🔋'], ['虫めがねの写し', 'copy', 'opp', 0, 3, 'oppCreature', '🔍'], ['冬眠のまほう', 'allSeal', 'opp', 1, 3, null, '🐻'],
    ['まぜあわせ実験', 'fuse', 'self', FUSE_BONUS, 2, 'fuse', '⚗️'], ['食虫植物のわな', 'trapPit', 'none', 0, 2, null, '🕳️', { trap: true }], ['反射のかがみ', 'trapMirror', 'none', 0, 2, null, '🔁', { trap: true }], ['ひみつの理科室', 'field', 'self', FIELD_ATK, 2, null, '🧪']],
  国: [['ことだまの盾', 'barrier', 'self', 1, 2, null, '🔰'], ['早口ことば', 'rendan', 'opp', 700, 3, null, '🗣️', { count: 2 }],
    ['筆の一撃', 'strike', 'opp', 1600, 3, 'oppCreature', '🖋️'], ['四字熟語の力', 'boost', 'self', 1000, 1, 'myCreature', '🀄'],
    ['句読点ふういん', 'seal', 'opp', 1, 2, 'oppCreature', '⭕'], ['音読ひらめき', 'draw', 'self', 2, 2, null, '📣'],
    ['起承転結', 'mana', 'self', 2, 1, null, '🎬'], ['主語と述語のくさり', 'bounce', 'opp', 600, 3, 'oppCreature', '⛓️'], ['名文のちから', 'steal', 'opp', 800, 4, null, '📃'],
    ['大合唱', 'teamUp', 'self', 600, 2, null, '🎶'], ['ものまね言葉', 'copy', 'opp', 0, 3, 'oppCreature', '🦜'], ['子守歌', 'allSeal', 'opp', 1, 3, null, '💤'],
    ['へんとつくり', 'fuse', 'self', FUSE_BONUS, 2, 'fuse', '🈴'], ['なぞかけのわな', 'trapPit', 'none', 0, 2, null, '🕳️', { trap: true }], ['おうむ返し', 'trapMirror', 'none', 0, 2, null, '🔁', { trap: true }], ['ことばの図書館', 'field', 'self', FIELD_ATK, 2, null, '📚']],
};

// 絵ができているカード（assets/art/{id}.jpg）。ないカードは絵文字の仮の絵
const ART = new Set(ART_IDS);

const PREFIX = { 算: 'sa', 社: 'sh', 理: 'ri', 国: 'ko' };
export const isEvo = (c) => c.ab === 'evo' || c.ab === 'evo2';
export const CARDS = [];
for (const s of Object.keys(SUBJECTS)) {
  const art = (id) => (ART.has(id) ? `assets/art/${id}.jpg` : null);
  NAMES[s].forEach(([name, emoji], i) => {
    const id = `${PREFIX[s]}c${i + 1}`;
    CARDS.push({ id, s, type: 'creature', name, emoji, art: art(id), ...FRAME[i], ...(isEvo(FRAME[i]) ? { target: 'evoBase' } : {}) });
  });
  SPELLS[s].forEach(([name, fx, ask, v, cost, target, emoji, extra], i) => {
    const id = `${PREFIX[s]}s${i + 1}`;
    CARDS.push({ id, s, type: 'spell', name, fx, ask, v, cost, target, emoji, art: art(id), ...(i >= 6 ? { pack: true } : {}), ...(extra || {}) });
  });
}

// ゆうごう体（デッキには入らない。「ゆうごう」の呪文で2体を合体させると出てくる）。攻守は材料2体の合計
//   同じ教科どうし → その教科の ゆうごう体【きわみ】／ちがう教科 → 組み合わせの ゆうごう体【ふたつの力】
const FUSION_SAME = { 国: ['カイイ・ヒュドラ', '🐉'], 算: ['エンセキ・ウロボロス', '⭕'], 社: ['サッチョウ・ソウリュウ', '🐲'], 理: ['カゴウ・ケルベロス', '🧪'] };
const FUSION_CROSS = [['国', '算', 'ブンショウダイ・スフィンクス', '🦁'], ['国', '社', 'コジキ・ヤタガラス', '🐦‍⬛'], ['国', '理', 'ズカン・キマイラ', '📗'],
  ['算', '社', 'シュクシャク・ペガサス', '🗺️'], ['算', '理', 'テコ・タイタン', '⚖️'], ['社', '理', 'キコウ・リヴァイアサン', '🌀']];
export const FUSIONS = [];
{
  const art = (id) => (ART.has(id) ? `assets/art/${id}.jpg` : null);
  const base = { type: 'creature', fusion: true, cost: 0, atk: 0, def: 0, tribe: 'ゆうごう族' };
  for (const [s, [name, emoji]] of Object.entries(FUSION_SAME)) { const id = `${PREFIX[s]}f1`; FUSIONS.push({ id, s, name, emoji, art: art(id), ab: 'kiwami', ...base }); }
  for (const [s, s2, name, emoji] of FUSION_CROSS) { const id = `f${PREFIX[s]}${PREFIX[s2]}`; FUSIONS.push({ id, s, s2, name, emoji, art: art(id), ab: 'duo', ...base }); }
}
export const CARD = Object.fromEntries([...CARDS, ...FUSIONS].map((c) => [c.id, c]));
// そのカードの教科（ちがう教科の ゆうごう体は2つ）
export const subjectsOf = (c) => (c.s2 ? [c.s, c.s2] : [c.s]);
// 材料2体（カード）からできる ゆうごう体の id。教科は それぞれの1つ目の教科で見る
const ORDER = ['国', '算', '社', '理'];
export function fusionId(a, b) {
  if (a.s === b.s) return `${PREFIX[a.s]}f1`;
  const [x, y] = [a.s, b.s].sort((p, q) => ORDER.indexOf(p) - ORDER.indexOf(q));
  return `f${PREFIX[x]}${PREFIX[y]}`;
}

// デッキ30枚：1教科15枚。マナ1〜2のクリーチャー5種は必ず入れて、のこり15種から10種をランダムに
export function buildDeck(subjects, rand) {
  const ids = [];
  for (const s of subjects) {
    const all = CARDS.filter((x) => x.s === s && !x.pack); // パック用のカードは入れない
    const cheap = all.filter((c) => c.type === 'creature' && c.cost <= 2);
    const rest = all.filter((c) => !cheap.includes(c));
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    ids.push(...cheap.map((c) => c.id), ...rest.slice(0, 10).map((c) => c.id));
  }
  return ids;
}

// 手札でも分かる短い印
export const AB_SHORT = { pick4: '4問から', heal: 'ライフ＋', draw1: '出たら引く', drawOnWin: 'たおすと引く', rush: 'すばやい', guard: 'まもり', twice: 'れんげき',
  grow: 'せいちょう', entry: 'でばな', leap: 'とびこえ', reflect: 'はねかえし', revive: 'ふっかつ', cheer: 'おうえん', master: 'ちしきの王',
  kake: 'いちかばちか', call: 'なかまよび', freeze: 'こおらせ', study: 'まなび', boom: 'ばくはつ', split: 'ぶんしん', comeback: 'ぎゃくてん',
  seed: 'ゆうごうのたね', evo: 'しんか', evo2: '大しんか', untrap: 'わなやぶり', sneak: 'すりぬけ', slayer: 'あいうち', kiwami: 'きわみ', duo: 'ふたつの力' };
const AB_TEXT = {
  pick4: '【4問から】攻撃するとき、問題を4つから選べる。',
  heal: '【ライフ＋】出たとき、自分のライフ＋500。',
  draw1: '【出たら引く】出たとき、カードを1枚引く。',
  drawOnWin: '【たおすと引く】相手のクリーチャーをたおしたら、カードを1枚引く。',
  rush: '【すばやい】出たターンから攻撃できる。',
  guard: '【まもり】相手は、このクリーチャーから先に攻撃しないといけない。',
  twice: '【れんげき】1ターンに2回攻撃できる。',
  grow: '【せいちょう】攻撃して相手がまちがえるたびに、攻撃力＋300。ずっと続く。',
  entry: '【でばな】出たとき、相手のライフ−400。',
  leap: '【とびこえ】相手の【まもり】を無視して、好きな相手を攻撃できる。',
  reflect: '【はねかえし】攻撃されたとき、自分が正解すると その攻撃は0になる。',
  revive: '【ふっかつ】たおされたら、1回だけ手札にもどる。',
  cheer: '【おうえん】場にいるあいだ、ほかの味方の攻撃力＋300。',
  master: '【ちしきの王】攻撃の問題を5つから選べる。自分がまちがえても、攻撃力は3/4までしか減らない。',
  kake: '【いちかばちか】攻撃で自分が正解すると攻撃力2倍。まちがえると0。',
  call: '【なかまよび】出たとき、山札からマナ1のクリーチャーを1体 場に出す。',
  freeze: '【こおらせ】攻撃して相手がまちがえたら、相手のいちばん強いクリーチャーは次のターン攻撃できない。',
  study: '【まなび】守りで正解するたびに、攻撃力と守備力＋200。ずっと続く。',
  boom: '【ばくはつ】たおされたとき、相手のクリーチャー全部の守備力−500。',
  split: '【ぶんしん】出たとき、攻撃力と守備力が半分の分身をもう1体出す。',
  comeback: '【ぎゃくてん】自分のライフが相手より少ないと、攻撃力2倍。',
  seed: `【ゆうごうのたね】ゆうごうの材料になると、ゆうごう体の攻撃力と守備力＋${SEED_BONUS}。`,
  evo: '【しんか】同じ教科の自分のクリーチャーに重ねて出す。出たターンから攻撃できる。',
  evo2: '【大しんか】同じ教科の自分のクリーチャーに重ねて出す。出たターンから攻撃できる。下のクリーチャーの攻撃力と守備力の半分をもらう。',
  untrap: '【わなやぶり】出たとき、相手のわなを1まい こわす。',
  sneak: '【すりぬけ】相手にクリーチャーがいても、直接攻撃できる。',
  slayer: '【あいうち】攻撃で自分が正解すると、相手のほうが強くても相打ちになる。',
  kiwami: 'ゆうごう体。攻撃力と守備力は材料2体の合計。【きわみ】攻撃の問題を5つから選べる。相手の【まもり】を無視できる。',
  duo: 'ゆうごう体。攻撃力と守備力は材料2体の合計。【ふたつの力】攻撃の問題を2つの教科から2つずつ選べる。たおされたら、材料の強いほうが場にもどる。',
};
export function spellShort(c) {
  switch (c.fx) {
    case 'aim': return '5問から選べる';
    case 'strike': return `守備 −${c.v}`;
    case 'rendan': return `${c.count}問×${c.v}`;
    case 'zap': return `1問 ${c.v}`;
    case 'seal': return 'ふういん';
    case 'barrier': return 'ダメージ0';
    case 'heal': return `ライフ＋${c.v}`;
    case 'draw': return `${c.v}枚引く`;
    case 'boost': return `攻撃＋${c.v}`;
    case 'defUp': return `守備＋${c.v}`;
    case 'allWeak': return `全体 守備−${c.v}`;
    case 'bounce': return '手札にもどす';
    case 'swap': return '攻守入れかえ';
    case 'mana': return `マナ＋${c.v}`;
    case 'steal': return 'ライフうばう';
    case 'teamUp': return `全員 攻撃＋${c.v}`;
    case 'copy': return 'コピーする';
    case 'allSeal': return '全体ふういん';
    case 'fuse': return 'ゆうごう';
    case 'trapPit': case 'trapMirror': return 'わな';
    case 'field': return `フィールド ＋${c.v}`;
  }
  return '';
}
export const cardShort = (c) => (c.type === 'creature' ? AB_SHORT[c.ab] || '' : spellShort(c));

// カードの効果の文
export function cardText(c) {
  if (c.type === 'creature') return c.ab ? AB_TEXT[c.ab] : '特技なし。攻撃するとき、この教科の問題をぶつける。';
  const half = (n) => Math.round(n / 2);
  switch (c.fx) {
    case 'aim': return 'このターンの次の攻撃は、問題を5つから選べる。';
    case 'strike': return `相手のクリーチャー1体に1問。その守備力を−${c.v}（正解されたら−${half(c.v)}）。0以下でこわれる。`;
    case 'rendan': return `相手に${c.count}問つづけて出す。1問ごとに${c.v}のダメージ（正解されたら${half(c.v)}）。`;
    case 'zap': return `相手に1問。${c.v}のダメージ（正解されたら${half(c.v)}）。`;
    case 'seal': return '相手のクリーチャー1体に1問。まちがえたら次のターン攻撃できない（正解されたら攻撃力半分）。';
    case 'barrier': return '自分が1問答える。正解なら、次に受けるダメージを0に（まちがえたら半分に）。';
    case 'heal': return `自分が1問答える。ライフ＋${c.v}（まちがえたら＋${half(c.v)}）。`;
    case 'draw': return `自分が1問答える。正解なら${c.v}枚引く（まちがえたら${half(c.v)}枚）。`;
    case 'boost': return `自分のクリーチャー1体。自分が1問答えて、このターン攻撃力＋${c.v}（まちがえたら＋${half(c.v)}）。`;
    case 'defUp': return `自分のクリーチャー1体。自分が1問答えて、守備力＋${c.v}（まちがえたら＋${half(c.v)}）。ずっと続く。`;
    case 'allWeak': return `相手に1問。相手のクリーチャー全部の守備力を−${c.v}（正解されたら−${half(c.v)}）。0以下でこわれる。`;
    case 'bounce': return `相手のクリーチャー1体に1問。まちがえたら手札にもどす（正解されたら守備力−${c.v}）。`;
    case 'swap': return `自分のクリーチャー1体。自分が1問答える。攻撃力と守備力を入れかえる（正解なら、さらに攻撃力＋${c.v}）。`;
    case 'mana': return `自分が1問答える。正解なら次のターンのマナ＋${c.v}（まちがえたら＋${half(c.v)}）。`;
    case 'steal': return `相手に1問。相手のライフを${c.v}うばって、自分のライフにする（正解されたら${half(c.v)}）。`;
    case 'teamUp': return `自分が1問答える。このターン、自分のクリーチャー全部の攻撃力＋${c.v}（まちがえたら＋${half(c.v)}）。`;
    case 'copy': return '相手のクリーチャー1体に1問。まちがえたら、そのコピーを自分の場に出す（正解されたら攻撃力と守備力が半分のコピー）。';
    case 'allSeal': return '相手に1問。まちがえたら、相手のクリーチャー全部 次のターン攻撃できない（正解されたら攻撃力半分）。';
    case 'fuse': return `自分のクリーチャー2体を合体して、ゆうごう体にする。自分が1問答える。攻撃力と守備力は2体の合計（正解なら、さらに＋${c.v}）。`;
    case 'trapPit': return '【わな】ふせておく。相手が攻撃してきたとき ひらく。自分が正解すると攻撃は0になって、そのクリーチャーは手札にもどる（まちがえたら攻撃力半分）。';
    case 'trapMirror': return '【わな】ふせておく。相手の攻撃で自分のライフが減るとき ひらく。自分が正解するとダメージを全部はね返す（まちがえたら半分だけ）。';
    case 'field': return `【フィールド】自分が1問答えて、場におく。おいてあるあいだ、自分の${SUBJECTS[c.s].name}のクリーチャー全部の攻撃力＋${c.v}（まちがえたら＋${half(c.v)}）。新しいフィールドが出ると消える。`;
  }
  return '';
}
