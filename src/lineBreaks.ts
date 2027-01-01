// HTML textarea values and selection offsets use LF, including on Windows.
export function textareaValue(source: string) {
  return source.replace(/\r\n?/g, '\n')
}

export function restoreLineBreaks(source: string, value: string) {
  if (!source.includes('\r')) return value
  const separator = source.includes('\r\n') ? '\r\n' : '\r'
  if (!/[\r\n]/.test(source.replaceAll(separator, '')))
    return value.replaceAll('\n', separator)

  // Preserve separators by position for edits within lines. If the line
  // count changes, keep the common prefix and suffix and use LF inside.
  const breaks = source.match(/\r\n?|\n/g)!
  const delta = (value.match(/\n/g)?.length ?? 0) - breaks.length
  const old = textareaValue(source)
  let start = 0, end = value.length
  if (delta) {
    while (start < Math.min(old.length, end) && old[start] === value[start]) start++
    const shift = old.length - end
    while (end > start && end + shift > start && old[end + shift - 1] === value[end - 1]) end--
  }
  let index = 0
  const result = value.replace(/\n/g, (_, offset) => {
    const i = index++
    if (!delta || offset < start) return breaks[i]
    return offset >= end ? breaks[i - delta] : '\n'
  })
  // Adjacent CR and LF can accidentally collapse two blank lines into one.
  return textareaValue(result) === value ? result : value
}
