# Grovescope

[English quick start](docs/quickstart.en.md)

**Grow trees. Connect forests.**  
木を育て、森をつなぐ。

Grovescope は、考えや作業、その背景をつないでいくローカルファーストのグラフエディタです。データは JSON Canvas 形式で手元に保存できます。

一行のメモから始めて、必要になったら作業に分けたり、判断の理由や見送った案をつないだりできます。同じノードをグラフ、カンバン、ガントで見ながら、何をするのか、なぜそう決めたのかをたどれます。

[Grovescope の考え方と、GitHub 連携で選んだこと](docs/concept.md)

[2.17.0 の使い方・集計ルール・復旧・CLI](docs/v1.md)

[変更履歴](CHANGELOG.md)

## 試す

「ガントを試す」で[開発計画](examples/gantt-plan.canvas)を開き、「結合試験」を選択。前提の終了に合わせて開始日を調整し、後続の公開日を確認できます。

「リリース点検を試す」で [WBG チェックフロー](examples/release-check.canvas) を開く。02・03 の両方を完了すると 04 が着手可になる。

「要確認」で依存待ちを選び、前提作業に移動できます。「実施結果を記録」から判定の履歴を残せます。再実施には「実施用コピー」を使います。

対応環境では「ワークスペース」→「読み書きで開く」で直接保存できます。「フォルダを開く」は従来のダウンロード方式です。

[このプロジェクトを Grovescope で開く](https://takayoshiotake.github.io/grovescope/?github=https%3A%2F%2Fgithub.com%2Ftakayoshiotake%2Fgrovescope%2Ftree%2Fmain)。最初に開発マップが表示されます。「ワークスペース」→「編集するファイル」で `docs/library.canvas` に切り替えると、各ファイルノードから Markdown 原本を読めます。知識マップは `brain/brain.canvas` です。

「ワークスペース」からフォルダ直下の複数の Canvas を開き、編集対象を切り替えたり重ねて比較したりできます。

[GitHub Pages](https://takayoshiotake.github.io/grovescope/) の初期画面の「開発マップを開く」で、実装済みの機能と[開発ロードマップ](docs/roadmap.md)、未確定の構想を確認できます。[Canvas をダウンロード](https://takayoshiotake.github.io/grovescope/grovescope-history.canvas)して「開く」からも利用できます。実装済みは緑、計画済みは青、構想中は紫。作業情報は付けていません。

- 余白をダブルクリックしてテキストを追加します。タッチ操作では上部のボタンから追加できます。
- ノードを選び、編集パネルでMarkdownや色を変更します。四辺の点をドラッグすると接続できます。
- Shift + クリックで複数選択し、Ctrl / Cmd + C、V で接続ごと複製できます。コピー先はアプリ内です。
- 保存ボタンまたは Ctrl / Cmd + S で .canvas ファイルをダウンロードします。元ファイルは上書きしません。
- 「開く」またはドラッグ＆ドロップで読み込みます。編集中のデータはサーバーに送信しません。

現段階では標準の text にMarkdownを保存します。外部ファイルやグループ背景はパスを保持し、画像やリンク先は自動取得しません。復旧用コピーをブラウザに1件保存します。重要な作業はファイルに保存してください。

「WBG」で作業を選ぶと、前提と影響先をたどれます。「着手可のみ」で今すぐ始められる作業を表示します。「表示設定」ではテーマやスナップなどを変更できます。

## 開発

Node.js 24 と npm を使用します。

```sh
npm ci
npm run lint
npm test
npm run build
npx playwright install chromium
npm run e2e
npm run dev
```

`npm run build` で型検査後、単体で開ける `dist/index.html` を生成します。
GitHub Actions は main と feat/** へのプッシュ時、および main 向けの PR でテストとビルドを行います。Pages は main へのプッシュで検証が成功したときだけ更新します。

## GitHubから開く

[利用例をまとめて開く](https://takayoshiotake.github.io/grovescope/?github=https%3A%2F%2Fgithub.com%2Ftakayoshiotake%2Fgrovescope%2Ftree%2Fmain%2Fexamples) ・ [開発マップを開く](https://takayoshiotake.github.io/grovescope/?github=https%3A%2F%2Fgithub.com%2Ftakayoshiotake%2Fgrovescope%2Ftree%2Fmain%2Fdocs)

「ワークスペース」→「GitHubから開く」に公開フォルダの URL を貼り付けると、設定がある場合は指定先の Canvas と Markdown、ない場合は直下の `.canvas` を読み込めます。編集結果はダウンロードで保存します。GitHub への書き込みは行いません。

## 開発知識マップ

[Grovescope で判断と教訓をたどる](https://takayoshiotake.github.io/grovescope/?github=https%3A%2F%2Fgithub.com%2Ftakayoshiotake%2Fgrovescope%2Ftree%2Fmain%2Fbrain) ・ [読み方と更新方法](brain/index.md)

`brain/brain.canvas` を開くと、開発原則から採用例や失敗の対策までを参照線でたどれます。手元で保存した内容は `npm run --silent brain -- github` などで確認できます。

## 開発用ワークスペース

「ワークスペース」でリポジトリのルートを開くと、[設定](.grovescope/workspace.json) に従って docs と brain を読み込みます。examples は独立したデモです。[開発マップ](docs/grovescope-history.canvas)を編集できます。変更を Git に含めるには「読み書きで開く」で直接保存するか、ダウンロードしたファイルで原本を更新してください。

- [ロードマップ](docs/roadmap.md)に計画と検証条件、[アイディア](docs/ideas.md)に採用前の検討内容を記録します。
- 開発マップはビルド時に単体版へ埋め込み、同じ内容を `dist/grovescope-history.canvas` に出力します。
- `examples/` にはガントとリリース点検の利用例を置きます。ビルド時に単体版へ埋め込み、各ファイルを `dist/` 直下にも出力します。

## ドキュメント

- [開発方針](AGENTS.md) ・ [実装の境界](docs/architecture.md) ・ [検証手順](docs/testing.md)
- [基本方針](docs/concept.md) — 森のコンセプト、WBG、設計原則
- [設計案](docs/design.md) — データモデル、着手判定、AI連携、JSON Canvas、UI
- [機能一覧とロードマップ](docs/roadmap.md) — 優先度、開発計画、検証シナリオ
- [エディターの操作と仕様](docs/editor.md)
