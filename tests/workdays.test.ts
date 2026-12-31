import { test } from 'node:test'
import assert from 'node:assert/strict'
import { day, workdays } from '../src/ganttModel.ts'

test('working exceptions override both weekend and holiday, inclusive UTC dates', () => {
  const start = day('2027-01-09'), end = day('2027-01-13')
  const off = ['2027-01-11','2027-01-11','2027-01-10']
  assert.equal(workdays(start,end,off,[]),2)
  assert.equal(workdays(start,end,off,['2027-01-09','2027-01-09','2027-01-11']),4)
  assert.equal(workdays(start,start,[],[]),0)
  assert.equal(workdays(day('2024-02-29'),day('2024-02-29'),[],[]),1)
  assert.equal(workdays(-7,6,[],[]),10)
})
