# 開発知識マップ

[Grovescope で開く](https://takayoshiotake.github.io/grovescope/?github=https%3A%2F%2Fgithub.com%2Ftakayoshiotake%2Fgrovescope%2Ftree%2Fmain%2Fbrain) ・ [Canvas 原本](brain.canvas) ・ [開発方針](../AGENTS.md)

判断の要旨・適用条件・関係は **brain.canvas** にまとめる。人と AI が同じファイルを編集する。実装の確認にはコードとテストを使い、採用が決まった方針は AGENTS.md に反映する。

## 読む

「GitHubから開く」は公開済みの内容を取得する。手元の変更を見るには「ワークスペース」から `brain/` を開く。全体を俯瞰した後、必要なカードの本文と線のラベルを読む。

| 入口の ID | 問い |
|---|---|
| `機能別` | 各機能で何を確かめたいか。「参考」の線で資料へ進む |
| `context` | 立場や前提が変わると、同じ案はどう見えるか |
| `choice` | 利用者が別の環境に移っても作業を続けられるか |
| `github` | GitHub のどこまでを連携対象にするか |
| `nested` | 保存形式を拡張するときに何を壊しやすいか |
| `verify` | 同じ失敗を繰り返さないために何を検査するか |

Node.js 24 と `npm ci` の実行後、リポジトリのルートから読み取れる。

```sh
npm run --silent brain
npm run --silent brain -- github
npm run --silent brain -- 互換性
npm run --silent brain -- lesson
```

引数なしで ID・タイトル・タグの一覧を返す。完全一致する ID があれば優先し、それ以外は本文やタグを部分一致で探す。結果の `matches` は該当ノード、`context` は線を一本たどった隣接ノード、`edges` は関係の向きとラベルを含む。検索は読み取り専用で、外部リンクを取得しない。

## 図をまたいで根拠を調べる

リポジトリのルートで `npm run --silent brain -- --workspace layout-reading-order` を実行する。設定フォルダ直下の Canvas が対象。ID 完全一致を優先し、該当 ID がなければ文字列の部分一致で検索する。各結果にファイル名、隣接ノード、線、直接の参照元と参照先（references）が含まれる。参照先の状態は resolved、missing-node、unloaded-canvas で区別する。Markdown 本文や外部サイトは自動取得しない。

[読解手順](../.agents/skills/grovescope-read/SKILL.md) ・ [設問と反例](../docs/testing.md#canvas-reading)

## 育てる

1. [reflect](../.agents/skills/grovescope-reflect/SKILL.md) で一つの判断を一つのノードにまとめる。タイトル、理由、次の行動、根拠を Markdown で書く。既存の記録は ID を保って編集する。
2. 原則には `principle`、決定には `decision`、教訓には `lesson`、制約には `constraint`、候補には `idea` を付ける。分野タグも併用できる。
3. [meditate](../.agents/skills/grovescope-meditate/SKILL.md) で関係を確認し、原則から適用例、事例から対策へ参照線を引く。主題が近いだけなら関連線を使う。配置や矢印から作業順を推定しない。
4. 読み書きモードで保存するか、ダウンロードしたファイルを原本に反映する。Git の差分を確認し、他の環境で使うにはコミットを共有する。未保存の編集は AI から見えない。

## 機能別の参考資料

「機能別」で検索し、例えば `feature-publish` から `ref-publish`（Quarkdown）へ進む。「参考」は採用や依存を意味しない。新しい事例は検討中の問いと比較点があるときだけ結び、同じ資料は再利用する。資料数やスター数を評価点にしない。同じ一次情報の転載は独立した裏付けに数えず、適用条件や反例を確かめられる資料を優先する。実装への採用は[安全確認](../docs/architecture.md#security-review)を別に行う。

機能を見直すときと月初の最初の開発時に、問いが現役か、資料の内容とリンク先が今も妥当かを確認する。不採用でも比較に使える資料は残す。役目を終えたら「参考」の線だけを外す。他の参照元や重要な判断の根拠が残る資料は消さない。孤立した資料は不要なら整理する。確認だけの履歴は増やさない。

## 判断時点の資料

- [公開フォルダと認証](decisions/github.md)
- [未知属性の保持](lessons/canvas.md)
- [テストの完了条件と期待値](lessons/verification.md)

重要な判断の経緯は残す。役目を終えた記録は [forget](../.agents/skills/grovescope-forget/SKILL.md) で整理する。今後の更新は Canvas に集約し、詳細が必要な場合だけ資料を追加する。手順は [Brainmaxxing](https://github.com/poteto/brainmaxxing) を参考にした。会話の自動収集や起動フックは使わない。
