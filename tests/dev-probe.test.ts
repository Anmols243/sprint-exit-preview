import { describe, expect, it } from 'vitest'
import { collectDevReads } from '../src/frontend/dev-probe/collect'

const fields = '?fields=project,status,issuetype,parent,sprint'
const mobile = '/rest/agile/1.0/board/3'
const broad = '/rest/agile/1.0/board/2'
const mobileIssues = '/rest/software/1.0/board/3/sprint/1/issue' + fields
const wideIssues = '/rest/software/1.0/sprint/1/issue' + fields
const columns = { columns: ['10003', '3', '10004'].map(id => ({ statuses: [{ id }] })) }

function issuePage(ids: string[], isLast = true, nextPageToken?: string) {
  return {
    issues: ids.map(id => ({
      id,
      fields: { project: { id: '10001' }, status: { id: '10003' }, issuetype: { subtask: false } },
    })),
    isLast,
    nextPageToken,
  }
}

function sprintPage(ids: number[], startAt = 0, total = ids.length, isLast = true) {
  return {
    values: ids.map(id => ({ id, state: id === 1 ? 'active' : 'future', originBoardId: id === 4 ? 3 : 2 })),
    startAt,
    total,
    isLast,
  }
}

const bodies = new Map<string, unknown>([
  [mobile, { id: 3, type: 'scrum' }],
  [broad, { id: '2', type: 'scrum' }],
  [mobile + '/configuration', { id: 3, type: 'scrum', filter: { id: '10002' }, columnConfig: columns }],
  [broad + '/configuration', { id: 2, type: 'scrum', filter: { id: 10001 }, columnConfig: columns }],
  [mobile + '/project/full', [{ id: 10001 }]],
  [broad + '/project/full', { values: [{ id: '10001' }], startAt: 0, isLast: true }],
  [mobile + '/sprint?state=active,future', sprintPage([1, 2, 4])],
  [broad + '/sprint?state=active,future', sprintPage([1, 2, 3])],
  [mobileIssues, issuePage(['10000', '10002'])],
  ['/rest/software/1.0/board/2/sprint/1/issue' + fields, issuePage(['10000', '10001', '10002'])],
  [wideIssues, issuePage(['10000', '10001', '10002'])],
])

function probe(overrides: Record<string, { body?: unknown; status?: number }> = {}) {
  return collectDevReads(async path => {
    const status = overrides[path]?.status ?? 200
    if (!bodies.has(path) && !(path in overrides)) throw new Error('Unexpected request')
    return { status, ok: status === 200, json: async () => overrides[path]?.body ?? bodies.get(path) }
  })
}

describe('Site A development caller probe', () => {
  it('retains the denial status and checks the other routes', async () => {
    const report = await probe({ [mobile]: { status: 404 } })
    expect(report.status).toBe('Incomplete')
    expect(report.results).toHaveLength(11)
    expect(report.results[0]).toEqual({ route: 'Mobile metadata', outcome: 'denied', httpStatus: 404, reason: 'HTTP_404' })
    expect(report.results.at(-1)?.outcome).toBe('succeeded')
  })

  it('reports filtered HTTP 200 issue results without exposing records', async () => {
    const report = await probe({ [mobileIssues]: { body: issuePage(['10000']) } })
    expect(report.status).toBe('Incomplete')
    expect(report.results[4]).toEqual({
      route: 'Mobile sprint intersection', outcome: 'filtered', httpStatus: 200, reason: 'MISSING_EXPECTED_FIXTURE_RECORDS',
    })
    expect(JSON.stringify(report)).not.toContain('10000')
  })

  it('rejects HTTP 200 missing board metadata', async () => {
    const report = await probe({ [mobile]: { body: {} } })
    expect(report.status).toBe('Incomplete')
    expect(report.results[0]).toMatchObject({ outcome: 'incomplete', httpStatus: 200, reason: 'MISSING_OR_INVALID_BOARD_METADATA' })
  })

  it('rejects HTTP 200 missing column mappings', async () => {
    const report = await probe({ [mobile + '/configuration']: { body: { id: 3, type: 'scrum', filter: { id: '10002' } } } })
    expect(report.status).toBe('Incomplete')
    expect(report.results[1]).toMatchObject({ outcome: 'incomplete', httpStatus: 200, reason: 'MISSING_OR_INVALID_COLUMN_MAPPINGS' })
  })

  it('collects only when every required route and the expected fixture pass', async () => {
    const sprintPath = broad + '/sprint?state=active,future'
    const report = await probe({
      [sprintPath]: { body: sprintPage([1], 0, 3, false) },
      [sprintPath + '&startAt=1']: { body: sprintPage([2, 3], 1, 3) },
      [wideIssues]: { body: issuePage(['10000'], false, 'page/+2') },
      [wideIssues + '&nextPageToken=page%2F%2B2']: { body: issuePage(['10001', '10002']) },
    })
    expect(report.status).toBe('Collected for fixture validation')
    expect(report.results).toHaveLength(11)
    expect(report.results.every(row => row.outcome === 'succeeded' && row.httpStatus === 200 && row.reason === 'OK')).toBe(true)
  })
})
