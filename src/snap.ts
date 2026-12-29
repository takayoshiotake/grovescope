export type Axis = 'x' | 'y'
export type Guide = { axis: Axis; position: number; locked?: boolean }
type Box = { x: number; y: number; width: number; height: number }
type Options = { snap?: boolean; grid?: number; align: boolean; spacing: boolean; magnet: boolean }
export function alignBox(
  box: Box,
  others: Box[],
  guides: Guide[],
  zoom: number,
  options: Options,
  resize?: Partial<Record<Axis, 1 | -1>>,
) {
  const result = { ...box },
    lines: Guide[] = []
  for (const axis of ['x', 'y'] as const) {
    const dir = resize?.[axis]
    if (resize && !dir) continue
    const size = axis === 'x' ? 'width' : 'height',
      cross = axis === 'x' ? 'y' : 'x',
      span = axis === 'x' ? 'height' : 'width'
    const start = box[axis],
      length = box[size],
      end = start + length
    if (options.snap) {
      const unit = options.grid ?? 20
      const point = dir === 1 ? end : start
      let target = Math.round(point / unit) * unit
      const min = axis === 'x' ? 76 : 48
      if (dir === 1) target = Math.max(target, Math.ceil((start + min) / unit) * unit)
      if (dir === -1) target = Math.min(target, Math.floor((end - min) / unit) * unit)
      if (dir) result[size] += dir * (target - point)
      if (dir !== 1) result[axis] = target
      lines.push({ axis, position: target })
      continue
    }
    let best = 6 / zoom,
      delta = 0,
      marks: number[] = []
    function offer(diff: number, ...positions: number[]) {
      if (
        Math.abs(diff) > best ||
        !Number.isInteger(diff) ||
        (marks.length && Math.abs(diff) === best)
      )
        return
      if (dir && length + dir * diff < (axis === 'x' ? 76 : 48)) return
      best = Math.abs(diff)
      delta = diff
      marks = positions
    }
    const anchors = dir ? [dir === 1 ? end : start] : [start, end, start + length / 2]
    function match(point: number) {
      for (const v of anchors) offer(point - v, point)
    }
    if (options.magnet) for (const g of guides) if (g.axis === axis) match(g.position)
    if (options.align)
      for (const other of others) {
        const a = other[axis],
          b = a + other[size]
        if (dir) {
          const diff = (other[size] - length) * dir
          offer(diff, anchors[0] + diff)
        }
        match(a)
        match(b)
        match((a + b) / 2)
      }
    if (!resize && options.spacing) {
      const row = others
        .filter((o) => o[cross] < box[cross] + box[span] && o[cross] + o[span] > box[cross])
        .sort((a, b) => a[axis] - b[axis])
      for (let i = 1; i < row.length; i++) {
        const a = row[i - 1],
          b = row[i],
          left = a[axis] + a[size],
          right = b[axis],
          gap = right - left
        if (gap < 0) continue
        function space(x: number) {
          if (
            Math.abs(x - start) <= best &&
            !row.some((o) => o[axis] < x + length && o[axis] + o[size] > x)
          )
            offer(x - start, left, right, x, x + length)
        }
        if (gap >= length) space(Math.round((left + right - length) / 2))
        space(right + b[size] + gap)
        space(a[axis] - gap - length)
      }
    }
    if (dir) result[size] += delta * dir
    if (dir !== 1) result[axis] += delta
    for (const position of marks) lines.push({ axis, position })
  }
  return { result, lines }
}
