# マナビデュエル

小6向けのカード対戦 × クイズ。クリーチャーで攻撃するとき、相手に問題をぶつける。相手が正解すると攻撃力が半分になる。

## 動かし方

ビルドはいらない（素のJS）。どこかのフォルダでサーバーを立てて開く。

```
python scripts/devserver.py 8840
```

→ http://localhost:8840 を開く（iPadの横画面 1024×768 を基準に、画面の大きさに合わせて縮む）

## ためし

- ルールのためし（CPUどうしで何試合も）：`npm run sim` または `node scripts/sim.js 500`
- ブラウザのコンソールで `window.__fast = true` にすると、CPUの待ち時間がみじかくなる

## ファイル

| ファイル | 中身 |
|---|---|
| `js/game.js` | 対戦のルール（画面と切りはなしてある） |
| `js/cards.js` | カード80種類と効果の文 |
| `js/cpu.js` | 練習モードのCPU |
| `js/judge.js` | 答えの判定（早押しクイズと同じ） |
| `js/main.js` | 画面（練習とオンラインで共通） |
| `js/online/` | オンライン対戦（net.js＝部屋と行動の記録、config.js＝Firebase の設定、localDb.js＝テストモード） |
| `database.rules.json` | Firebase のルール（`duel/` の下） |
| `data/questions.js` | 問題（早押しクイズ6年生用の5・6年。hayaoshi/data/questions から作った） |
| `docs/` | 仕様書（00〜06） |
| `wireframes/` | ワイヤーフレームとカード絵くらべ |
