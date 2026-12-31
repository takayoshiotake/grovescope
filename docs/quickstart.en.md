# Grovescope quick start

Grovescope is a local-first graph editor. Start with a note, turn it into a plan when needed, and connect each decision to the options and constraints that shaped it. If the circumstances change, link a new decision to the earlier one so others can see what changed. Your work stays in a JSON Canvas file.

[Open Grovescope](https://takayoshiotake.github.io/grovescope/) and select **リリース点検を試す** (try the release checklist). The interface is currently in Japanese. This sample does not publish anything.

1. In WBG, check task 03. Task 04 still needs task 02. Dependency arrows point from a task to its prerequisite.
2. Select 02 and open **実施結果を記録** (record a result). Choose NG, add a note and select **結果を追加**. The task is now in progress.
3. In **ビュー** (view), choose **要確認** (needs attention). Filter by **前回NG** (last result failed) or **依存待ち** (waiting for prerequisites). Select a task name to return to the graph.
4. Record OK for 02. The two checks are complete, and 04 is ready. **対象外** (not applicable) also counts as complete. Only explicit results create history entries.
5. Select **保存** (save) to keep the JSON Canvas file. To repeat the procedure, choose **実施用コピー** (new run) and download a separate file. Open it with **開く**. The copy retains the text, links and tags, including any notes in the document body. It clears recorded results, progress, actual dates and hours.

The [sample file](../public/release-check.canvas) works offline with the built HTML app. Keep attachments at their original relative paths. Back up your file before editing it in another application, which may discard Grovescope metadata.

## Review schedule conflicts

Set a prerequisite's planned finish (**予定終了**) later than its successor's planned start (**予定開始**). In **要確認**, choose **予定の重複** and expand **後続への影響を確認** to inspect downstream tasks. Same-day handoffs are allowed. Dates stay unchanged.

## Plan in the Gantt chart

Select **ガントを試す** to open the [example schedule](../public/gantt-plan.canvas). Choose **結合試験** (integration test). Its start precedes the end of a prerequisite by one day. Use the date adjustment button, then **予定を反映** (apply). The release stays on January 14.

Drag an empty row to schedule work. Drag a bar to move it or its ends to resize it. Drag the circle to a successor row to add a dependency. Use the task name to edit dates and prerequisites with the keyboard. Gantt arrows run from prerequisite to successor. The underlying Canvas keeps its original dependency direction and node positions.
