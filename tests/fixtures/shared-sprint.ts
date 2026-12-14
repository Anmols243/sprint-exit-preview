import type { TrustedEvidence } from '../../src/jira/capture'
import type { JiraGet } from '../../src/jira/transport'
import type { Capture, Prediction } from '../../src/preview/types'

export const selection = { activeSprintId: '107', boardIds: ['21', '22'], destinationSprintId: '108' } as const

export const fixtureCapture: Capture = {
  selection,
  capturedAt: '2026-11-27T00:00:00.000Z',
  issues: [
    { id: '10001', key: 'TEAM-10001', statusId: '1', statusName: 'Status 1', kind: 'standard', hasRelevantSubtasks: false },
    { id: '10002', key: 'TEAM-10002', statusId: '1', statusName: 'Status 1', kind: 'standard', hasRelevantSubtasks: false },
    { id: '10003', key: 'TEAM-10003', statusId: '3', statusName: 'Status 3', kind: 'standard', hasRelevantSubtasks: false },
  ],
  boards: [
    { id: '21', label: 'Mobile', filterId: '41', columns: [['1', '2'], ['3']], memberIds: ['10001', '10003'] },
    { id: '22', label: 'All Engineering', filterId: '42', columns: [['1', '2'], ['3']], memberIds: ['10001', '10002', '10003'] },
  ],
}

// Immutable pre-SXQ snapshot for testing history independently of today's predictor.
export const legacyPrediction: Prediction = {
  changedIds: ['10002'], unresolvedIds: [],
  rows: [
    { issue: fixtureCapture.issues[0], decisions: [
      { boardId: '21', member: true, outcome: 'destination', reason: 'member-earlier-column' },
      { boardId: '22', member: true, outcome: 'destination', reason: 'member-earlier-column' },
    ] },
    { issue: fixtureCapture.issues[1], decisions: [
      { boardId: '21', member: false, outcome: 'backlog', reason: 'off-board-unfinished' },
      { boardId: '22', member: true, outcome: 'destination', reason: 'member-earlier-column' },
    ] },
    { issue: fixtureCapture.issues[2], decisions: [
      { boardId: '21', member: true, outcome: 'complete', reason: 'member-final-column' },
      { boardId: '22', member: true, outcome: 'complete', reason: 'member-final-column' },
    ] },
  ],
}

export const fullCapture: Capture = {
  ...fixtureCapture,
  boards: [{ ...fixtureCapture.boards[0], memberIds: fixtureCapture.boards[1].memberIds }, fixtureCapture.boards[1]],
}

const agile = '/rest/agile/1.0'
const software = '/rest/software/1.0'
const active = { id: 107, name: 'Shared Sprint', state: 'active', originBoardId: 22 }
const future = { id: 108, name: 'Next Sprint', state: 'future', originBoardId: 22 }
const other = { ...future, id: 109 }
const boards = [{ id: 21, name: 'Mobile', type: 'scrum' }, { id: 22, name: 'All Engineering', type: 'scrum' }]
const projects = [
  { id: '30', projectTypeKey: 'software', style: 'CLASSIC', simplified: false },
  { id: '31', projectTypeKey: 'software', style: 'classic', simplified: true },
]
const filters = [{ id: '41', jql: 'project = 30' }, { id: '42', jql: 'project in (30,31)' }]

function issue(id: number, statusId = '1', projectId = '30', issueTypeId = '50') {
  return {
    id: String(id),
    key: 'TEAM-' + id,
    fields: {
      project: { id: projectId },
      status: { id: statusId, name: 'Status ' + statusId },
      issuetype: { id: issueTypeId, subtask: false },
      subtasks: [],
      sprint: active,
    },
  }
}

const offsetPage = (values: unknown[], startAt = 0, total = values.length) =>
  ({ values, startAt, total, isLast: startAt + values.length === total })
const tokenPage = (values: unknown[], nextPageToken?: string) =>
  ({ issues: values, isLast: nextPageToken === undefined, nextPageToken })

export function trustedEvidence(scenario = 'default'): TrustedEvidence {
  return {
    destinationEligible: ({ activeSprint, destinationSprint, boards }) =>
      activeSprint.id === '107' && destinationSprint.id === '108' &&
      boards.map(({ id }) => id).join(',') === '21,22',
    emptyMembershipVerified: ({ activeSprint, board }) =>
      scenario === 'verified-empty-board' && board.id === '21' && activeSprint.id === '107',
  }
}

export function jira(scenario = 'default', calls: Array<[string, Readonly<Record<string, string>>?]> = []): JiraGet {
  const hierarchy = scenario === 'issue-type-hierarchy'
  const outsideIssue = issue(10004, '1', '32')
  const issues = [
    issue(10001), issue(10002, '1', scenario === 'all-members' ? '30' : '31', hierarchy ? '51' : '50'),
    issue(10003, '3', '30', hierarchy ? '52' : '50'),
  ]
  let filterReads = 0
  let sprintReads = 0
  return async (path, query) => {
    calls.push([path, query])
    const ok = (body: unknown) => ({ status: 200, body })
    const offset = Number(query?.startAt ?? 0)

    if (path === agile + '/board') {
      return ok(offsetPage(boards.slice(offset, offset + 1), offset, boards.length))
    }
    for (const [index, board] of boards.entries()) {
      const boardPath = agile + '/board/' + board.id
      if (path === boardPath) {
        if (scenario === 'denied-board' && index === 1) return { status: 404, body: { issue: 'TEAM-10001' } }
        return ok(board)
      }
      if (path === boardPath + '/configuration') {
        let statuses = [['2', '1'], ['3']]
        if (index === 1) statuses = [['1', '2'], ['3']]
        if (index === 1 && scenario === 'different-ordered-status-maps') statuses.reverse()
        if (scenario === 'duplicate-mapping') statuses = [['1', '2'], ['2', '3']]
        return ok({
          id: board.id,
          filter: { id: filters[index].id },
          columnConfig: { columns: statuses.map((ids) => ({ statuses: ids.map((id) => ({ id })) })) },
        })
      }
      if (path === boardPath + '/project/full') {
        if (scenario === 'team-managed' && index === 1) {
          return ok([projects[0], { ...projects[1], simplified: true, style: 'NEXT_GEN' }])
        }
        if (scenario === 'missing-project-style' && index === 1) {
          return ok([projects[0], { ...projects[1], simplified: false, style: undefined }])
        }
        return ok(projects.slice(0, index + 1))
      }
      if (path === boardPath + '/sprint') {
        const destinations = index === 1 && scenario === 'one-board-offers-same-name-different-id' ? [other] : [other, future]
        const values = [active, ...destinations]
        return ok(offsetPage(values.slice(offset, offset + 1), offset, values.length))
      }
    }

    if (path === '/rest/api/3/issuetype/50') {
      if (scenario === 'issue-type-metadata-denied') return { status: 403, body: { issue: 'TEAM-10001' } }
      return ok({ id: '50', hierarchyLevel: 0, subtask: false })
    }
    if (path === '/rest/api/3/issuetype/51') return ok({ id: '51', hierarchyLevel: 1, subtask: false })
    if (path === '/rest/api/3/issuetype/52') return ok({ id: '52', name: 'Task', subtask: false })
    if (path === '/rest/api/3/filter/41') {
      filterReads += 1
      return ok(scenario === 'board-filter-changed-during-capture' && filterReads > 1
        ? { ...filters[0], jql: 'project = 31' }
        : filters[0])
    }
    if (path === '/rest/api/3/filter/42') return ok(filters[1])
    if (path === agile + '/sprint/107') {
      sprintReads += 1
      return ok(scenario === 'sprint-closed-during-capture' && sprintReads > 1
        ? { ...active, state: 'closed' }
        : active)
    }
    if (path === agile + '/sprint/108') return ok(future)

    if (path === software + '/sprint/107/issue') {
      if (scenario === '201-visible-issues' || scenario === '200-visible-issues') {
        const count = scenario === '201-visible-issues' ? 201 : 200
        const start = Number(query?.nextPageToken ?? 0)
        const end = Math.min(start + 50, count)
        const values = Array.from({ length: end - start }, (_, index) =>
          issues[start + index] ?? issue(10001 + start + index))
        return ok(tokenPage(values, end < count ? String(end) : undefined))
      }
      if (scenario === 'throws') throw new Error('Do not return TEAM-10001')
      if (!query?.nextPageToken) return ok(tokenPage([issues[1], issues[0]], 'opaque token+/='))
      if (scenario === 'page-two-403' || scenario === 'page-two-500') {
        return { status: scenario === 'page-two-403' ? 403 : 500, body: { issue: 'TEAM-10001' } }
      }
      if (scenario === 'outside-both-boards' || scenario === 'board-project-conflicts-with-filter') {
        return ok(tokenPage([issues[2], outsideIssue]))
      }
      return ok(tokenPage([issues[2]], scenario === 'repeated-page-token' ? 'opaque token+/=' : undefined))
    }
    if (path === software + '/board/21/sprint/107/issue') {
      if (scenario === 'all-members') return ok(tokenPage(issues))
      if (scenario === 'ambiguous-empty-board' || scenario === 'verified-empty-board') return ok(tokenPage([]))
      if (scenario === 'board-status-conflicts-with-sprint-read') return ok(tokenPage([issue(10001, '3'), issues[2]]))
      if (scenario === 'board-project-conflicts-with-filter') return ok(tokenPage([issues[0], issues[2], outsideIssue]))
      if (scenario === 'missing-sprint-wide-issue') return ok(tokenPage([issue(10004)]))
      if (scenario === 'wrong-sprint-id') {
        return ok(tokenPage([{ ...issues[0], fields: { ...issues[0].fields, sprint: { ...active, id: 110 } } }]))
      }
      return ok(tokenPage([issues[2], issues[0]]))
    }
    if (path === software + '/board/22/sprint/107/issue') return ok(tokenPage(issues))
    throw new Error('Unexpected Jira path ' + path)
  }
}
