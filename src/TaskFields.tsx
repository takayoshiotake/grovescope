import { statuses, type Task } from './work'
export function TaskFields({ task, change }: { task: Task; change: (v: Task) => void }) {
  return (
    <div className="ends">
      <label>
        状態
        <select
          value={task.status ?? 'todo'}
          onChange={(e) => change({ status: e.target.value as Task['status'] })}
        >
          {Object.entries(statuses).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {(
        [
          ['assignee', '担当者'],
          ['priority', '優先度'],
          ['milestone', 'マイルストーン'],
          ['start', '予定開始', 'date'],
          ['end', '予定終了', 'date'],
          ['actualStart', '実績開始', 'date'],
          ['actualEnd', '実績終了', 'date'],
          ['estimatedHours', '見積 (h)', 'number'],
          ['actualHours', '実績 (h)', 'number'],
          ['progress', '進捗 (%)', 'number'],
        ] as const
      ).map(([k, label, type]) => (
        <label key={k}>
          {label}
          <input
            type={type ?? 'text'}
            min={type === 'number' ? 0 : undefined}
            step="any"
            max={k === 'progress' ? 100 : undefined}
            value={task[k] ?? ''}
            onChange={(e) =>
              change({
                [k]: !e.target.value
                  ? undefined
                  : type === 'number'
                    ? Number(e.target.value)
                    : e.target.value,
              })
            }
          />
        </label>
      ))}
    </div>
  )
}
