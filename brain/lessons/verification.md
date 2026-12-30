# 何を待ち、何を比較するか

2026-12-30 · [#49](https://github.com/takayoshiotake/grovescope/issues/49)、[#51](https://github.com/takayoshiotake/grovescope/issues/51)、[#69](https://github.com/takayoshiotake/grovescope/pull/69)

範囲選択では初期配置の終了、直接保存では書き込みの終了より先にテストが結果を読んでいた。一方、開発マップ更新後の失敗は、原本が152件に増えても期待値が130件に固定されていたために起きた。

前者では観測する時点、後者では期待値の根拠を直す。原本の取り込み件数は原本から求める。特定の操作で何件が選ばれるべきかは、入力例に基づいて独立に決める。どちらも画面の実測値をそのまま正解にすると誤動作を見逃す。

確認コマンドと再現の要点は [検証手順](../../docs/testing.md) にまとめている。
