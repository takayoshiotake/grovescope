// HTML textarea values and selection offsets use LF, including on Windows.
export function textareaValue(source: string) {
  return source.replace(/\r\n?/g, '\n')
}

export function restoreLineBreaks(source: string, value: string) {
  if (!source.includes('\r')) return value
  const separator = source.includes('\r\n') ? '\r\n' : '\r'
  // Mixed input has no single convention. Keep untouched text byte-for-byte.
  if (/[\r\n]/.test(source.replaceAll(separator, '')))
    return value === textareaValue(source) ? source : value
  return value.replaceAll('\n', separator)
}
