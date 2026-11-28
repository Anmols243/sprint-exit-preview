import { expect, it } from 'vitest'
import { predict } from '../src/preview/predict'
import { fixtureCapture } from './fixtures/shared-sprint'

it('predicts each demo issue on both close paths', () => {
  const result = predict(fixtureCapture)
  const outcomes = result.rows.map(row => [row.issue.id, ...row.decisions.map(decision => decision.outcome)])

  expect(outcomes).toEqual([
    ['10001', 'destination', 'destination'],
    ['10002', 'backlog', 'destination'],
    ['10003', 'complete', 'complete'],
  ])
  expect(result.changedIds).toEqual(['10002'])
  expect(result.unresolvedIds).toEqual([])
  expect(result.rows[1].decisions.map(decision => decision.reason))
    .toEqual(['off-board-unfinished', 'member-earlier-column'])
})

it('leaves off-board final-column and unsupported work unresolved', () => {
  const issues = fixtureCapture.issues.map(issue => issue.id === '10002'
    ? { ...issue, statusId: '3' } : { ...issue, hasRelevantSubtasks: true })
  const result = predict({ ...fixtureCapture, issues })

  expect(result.unresolvedIds).toEqual(['10001', '10002', '10003'])
  expect(result.changedIds).toEqual([])
  expect(result.rows[1].decisions).toEqual([
    { boardId: '21', member: false, outcome: 'unresolved', reason: 'off-board-final-column' },
    { boardId: '22', member: true, outcome: 'complete', reason: 'member-final-column' },
  ])
})

it('leaves an unmapped status unresolved for members and nonmembers', () => {
  const issue = { ...fixtureCapture.issues[1], statusId: '999' }
  const result = predict({ ...fixtureCapture, issues: [issue] })

  expect(result.rows[0].decisions).toEqual([
    { boardId: '21', member: false, outcome: 'unresolved', reason: 'unmapped-status' },
    { boardId: '22', member: true, outcome: 'unresolved', reason: 'unmapped-status' },
  ])
  expect(result.unresolvedIds).toEqual(['10002'])
  expect(result.changedIds).toEqual([])
})

it.each([
  { kind: 'unsupported', hasRelevantSubtasks: false },
  { kind: 'standard', hasRelevantSubtasks: true },
  { kind: 'standard', hasRelevantSubtasks: 'unknown' },
] as const)('checks issue support before status mapping for $kind with subtask evidence $hasRelevantSubtasks', evidence => {
  const issue = { ...fixtureCapture.issues[0], statusId: '999', ...evidence }
  const result = predict({ ...fixtureCapture, issues: [issue] })

  expect(result.rows[0].decisions.map(decision => [decision.outcome, decision.reason]))
    .toEqual([['unresolved', 'unsupported-issue'], ['unresolved', 'unsupported-issue']])
  expect(result.unresolvedIds).toEqual(['10001'])
})

it('preserves the requested board order and sorts a copy of the issues by ID', () => {
  const [mobile, engineering] = fixtureCapture.boards
  const issues = [...fixtureCapture.issues].reverse()
  const result = predict({
    ...fixtureCapture,
    selection: { ...fixtureCapture.selection, boardIds: ['9007199254740993', '9007199254740992'] },
    boards: [{ ...engineering, id: '9007199254740993' }, { ...mobile, id: '9007199254740992' }],
    issues,
  })

  expect(result.rows.map(row => row.issue.id)).toEqual(['10001', '10002', '10003'])
  expect(issues.map(issue => issue.id)).toEqual(['10003', '10002', '10001'])
  expect(result.rows[1].decisions).toEqual([
    { boardId: '9007199254740993', member: true, outcome: 'destination', reason: 'member-earlier-column' },
    { boardId: '9007199254740992', member: false, outcome: 'backlog', reason: 'off-board-unfinished' },
  ])
  expect(result.changedIds).toEqual(['10002'])
})
