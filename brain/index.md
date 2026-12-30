# Grovescope の判断と教訓

作業の内容に合わせて下の記録を選ぶ。現在の方針は [AGENTS.md](../AGENTS.md)、候補や予定は [ロードマップ](../docs/roadmap.md) を参照する。

| 迷ったとき | 記録 |
|---|---|
| 外部連携にアカウントやサーバーが要るか | [公開フォルダの取り込みと認証の境界](decisions/github.md) |
| 保存形式に新しい項目を加えるとき | [編集対象以外の値を保つ](lessons/canvas.md) |
| データの追加や実行速度でテストが落ちるとき | [何を待ち、何を比較するか](lessons/verification.md) |

## 横断して分かったこと（2026-12-30）

**利用者が後から選び直せるかを確かめる。** [GitHub から取得した作業](decisions/github.md)は接続を切った後も手元で続けられる。[別のツールで作った Canvas](lessons/canvas.md) は Grovescope で編集した後も、元のツールで使う情報を保つ。どちらも取り込み後の一往復まで試すと、入口の動作だけでは分からない損失を見つけられる。

この原則は、壊れた接続線や不正な既知の値まで受け入れる理由にはならない。読み込めない場合は原因を示し、編集途中のデータを保つ。[変更レビュー](../.agents/skills/grovescope-review/SKILL.md) にこの確認を加えた。

## 更新方法

[reflect](../.agents/skills/grovescope-reflect/SKILL.md) で個別の判断を記録し、[meditate](../.agents/skills/grovescope-meditate/SKILL.md) で関連する判断と反例を照合する。手順は [Brainmaxxing](https://github.com/poteto/brainmaxxing) の考え方を参考に、このプロジェクト向けに作成した。会話履歴の自動収集や起動時のフックは使わない。
