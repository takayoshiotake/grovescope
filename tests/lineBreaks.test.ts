import { test } from 'node:test'
import assert from 'node:assert/strict'
import { restoreLineBreaks, textareaValue } from '../src/lineBreaks.ts'

test('keep Markdown separators outside an edit without losing blank lines', () => {
  for (const sep of ['\n', '\r\n', '\r']) {
    assert.equal(restoreLineBreaks('a'+sep+'b', 'a\nb\nc'), ['a','b','c'].join(sep))
  }
  const source = 'a\r\nb\nc\r\nd'
  assert.equal(restoreLineBreaks(source, 'a\nb!\nc\nd'), 'a\r\nb!\nc\r\nd')
  assert.equal(restoreLineBreaks(source, 'a\nb\nx\nc\nd'), 'a\r\nb\nx\nc\r\nd')
  assert.equal(restoreLineBreaks(source, 'a\nc\nd'), 'a\r\nc\r\nd')
  assert.equal(textareaValue(restoreLineBreaks('a\rb\nc', 'a\n\nc')), 'a\n\nc')
})

test('emptying a line only repairs the colliding CR and LF', () => {
  const source = '前\r\n甲\r乙\n丙\r\n後'
  assert.equal(restoreLineBreaks(source, '前\n甲\n\n丙\n後'), '前\r\n甲\r\r丙\r\n後')
  assert.equal(restoreLineBreaks(source, '前\n甲\n\n\n乙\n丙\n後'), '前\r\n甲\r\r\r乙\n丙\r\n後')
})
