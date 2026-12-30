# GitHub ワークスペース

## 公開リポジトリ

「ワークスペース」→「GitHubから開く」でユーザー名か組織名を入力し、「公開リポジトリを探す」を押す。リポジトリを選ぶと既定ブランチを開く。ブランチの候補は先頭100件と既定ブランチ。フォルダを選んで「このフォルダを開く」を押す。従来の URL 入力も使える。

公開フォルダの履歴とお気に入りはブラウザごとに各12件。星で登録・解除できる。フォルダの履歴から開く場合は名前順になる。

## プロジェクトへの導入

[このリポジトリの設定](../.grovescope/workspace.json)を参考に、ルートの `.grovescope/workspace.json` に version（1）、name（表示名）、defaultCanvas（ルートからの相対パス）を書く。リポジトリまたはブランチを選ぶと設定を検出し、指定ファイルと同じフォルダの Canvas をまとめて開く。設定は任意。ローカルフォルダ選択は従来どおり直下を読む。

## GitHub App でログインするローカル版

個人の信頼できる端末で使う。GitHub Pages とダウンロードした HTML 単体ではログインできない。

1. GitHub の Developer settings で GitHub App を作成する。Homepage はプロジェクトの URL、Callback URL は `http://127.0.0.1:4174/callback`。Webhook は無効にし、Repository permissions は Contents の Read-only と必須の Metadata のみにする。
2. 対象の個人・組織に App をインストールし、読み取りを許可するリポジトリを選択する。組織によっては管理者の承認が必要になる。
3. Node.js 24 で `npm ci`、`npm run build` を実行する。実行時の環境変数 GITHUB_CLIENT_ID と GITHUB_CLIENT_SECRET に App の Client ID と Client secret を設定して `npm run github` を起動する。秘密情報は Git、Vite 設定、ブラウザに保存しない。
4. http://127.0.0.1:4174/ で「ワークスペース」→「GitHubから開く」→「GitHubでログイン（別タブ）」を選ぶ。認可後、App と自分の両方に権限があるインストール先のリポジトリを選ぶ。再訪時は「連携済みの個人・組織リポジトリ」を使う。
5. 保存はダウンロードのみ。ログアウトでこのサーバーのセッションを終了する。最長8時間、サーバー停止でも失効する。GitHub 側で認可を解除する場合は Settings の Applications を使う。

認証経由の場所は公開履歴に追加しない。開いた内容は通常の編集と同様にブラウザの復旧データや手動保存履歴に残り得る。ログアウトしても消えないため共有端末では使わない。ローカルサーバーを外部に公開しない。
