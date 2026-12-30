# 変更の確かめ方

## ビューと履歴

[UI 評価基準](ui.md) に沿い、グラフで移動後に表示履歴を戻して編集内容が残ることを確認する。旧ブックマーク、WBS の検索あり・なしを保存して再読込し、検索なしの記録に検索語が含まれないことも JSON で確認する。

初期グラフでヘッダー・操作バー・作成バーの表示ボタンを調べ、表示数の削減だけで合格にしない。ファイル操作をキーボードで開き、Tab で新規へ移動し Esc で起点に戻る。復旧データがある状態でも、通知が編集領域や保存ボタンを覆わないか確認する。

## 自動検査

Node.js 24 で `npm ci` を実行する。GitHub Actions と同じ順序で確認する。

```sh
npm run lint
npm test
npm run build
npx playwright install chromium --only-shell
npm run e2e
```

`lint` はコアの依存境界、`build` はアプリ全体の型と配布物を確認する。E2E は生成した dist/index.html を開くので、ソースを変更したら先にビルドする。

| 変更 | 最小の確認例 |
|---|---|
| 読み書き | `node --test tests/compatibility.test.ts`。他アプリの属性を含む文書の親を付け替え、意図した線だけが変わることを確認する |
| 依存・チェック | 二つの前提の一方だけを完了、両方を完了、一方を解除。合流先の着手可否が戻ることを確認する |
| ドラッグ・吸着 | `node --test tests/snap.test.ts`。ズーム、境界の内外、修飾キー解除後を確認する |
| 保存・復元 | 保存完了の表示を待って実ファイルを読み直す。キャンセルと未保存の変更がある場合も確認する |
| 外部取得 | `npx playwright test e2e/github.spec.ts`。通信を模した確認と実サービスでの確認を分けて報告する |
| 知識マップ | `node --test tests/knowledge.test.ts` で編集後の検索・参照方向・循環を確認する。ビルド後に `npx playwright test e2e/brain.spec.ts` で原本を開き、保存した内容を比較する |
| 公開データ | `npx playwright test e2e/history.spec.ts`。原本と配布物の一致、単体版の埋め込み、一覧と復元を確認する |

## 過去の失敗を繰り返さない

- [範囲選択](https://github.com/takayoshiotake/grovescope/issues/49) は初期レイアウトが落ち着いてから座標を取る。[直接保存](https://github.com/takayoshiotake/grovescope/issues/51) は書き込みの完了を待つ。固定時間の待機や再実行だけで解決扱いにしない。
- [開発マップの更新](https://github.com/takayoshiotake/grovescope/pull/69) のように件数が育つデータは原本から期待値を求める。循環の禁止や選択対象など、操作の正しさを示す条件は別に確認する。
- 失敗したら GitHub Actions の最初に失敗したステップと入力を記録する。修正前後で同じ条件を再現し、テストの削除や期待値の緩和で通さない。

単体版のテストでは他のエディタでの再保存や Pages 公開後の操作までは確認できない。該当する変更では確認した環境を明記する。
