import { toPreviewView, type ReviewReply } from '../src/frontend/preview-view'
import { NeedsAuthenticationError } from '@forge/api'
import { kvs } from '@forge/kvs'
import { expect, it, vi } from 'vitest'
import { handler } from '../src/index'
import { handler as validationHandler } from '../src/site-b-validation'
import { capturePreview, listChoices } from '../src/jira/capture'
import { jiraGetAsCaller } from '../src/jira/transport'
import { fingerprint, type Snapshot } from '../src/previews/snapshots'
import { jira, selection, trustedEvidence } from './fixtures/shared-sprint'

vi.mock('@forge/kvs', () => ({ kvs: { get: vi.fn(), set: vi.fn() } }))

const requestJira = vi.hoisted(() => vi.fn())
const runtime = vi.hoisted(() => ({ environmentType: 'DEVELOPMENT' }))
vi.mock(import('@forge/api'), async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, getAppContext: () => runtime, default: { ...actual.default, asUser: () => ({ requestJira }) } }
})

it.each([
  ['page-two-403', { state: 'unavailable', reason: 'access' }],
  ['page-two-500', { state: 'incomplete', reasons: ['page-failed'] }],
  ['ambiguous-empty-board', { state: 'incomplete', reasons: ['membership-unverified'] }],
  ['verified-empty-board', { state: 'ready', capture: { boards: [{ memberIds: [] }, {}] } }],
  ['repeated-page-token', { state: 'incomplete', reasons: ['pagination-invalid'] }],
  ['201-visible-issues', { state: 'incomplete', reasons: ['issue-limit'] }],
  ['different-ordered-status-maps', { state: 'incomplete', reasons: ['mapping-mismatch'] }],
  ['one-board-offers-same-name-different-id', { state: 'incomplete', reasons: ['destination-unverified'] }],
  ['board-status-conflicts-with-sprint-read', { state: 'stale', reason: 'inputs-changed' }],
  ['board-filter-changed-during-capture', { state: 'stale', reason: 'inputs-changed' }],
  ['sprint-closed-during-capture', { state: 'stale', reason: 'sprint-closed' }],
  ['board-project-conflicts-with-filter', { state: 'stale', reason: 'inputs-changed' }],
  ['missing-sprint-wide-issue', { state: 'stale', reason: 'inputs-changed' }],
  ['wrong-sprint-id', { state: 'stale', reason: 'inputs-changed' }],
  ['team-managed', { state: 'incomplete', reasons: ['board-project-style-non-classic'] }],
  ['missing-project-style', { state: 'incomplete', reasons: ['board-project-style-missing'] }],
  ['duplicate-mapping', { state: 'incomplete', reasons: ['mapping-invalid'] }],
  ['denied-board', { state: 'incomplete', reasons: ['route-denied'] }],
  ['issue-type-metadata-denied', { state: 'incomplete', reasons: ['route-denied'] }],
  ['throws', { state: 'incomplete', reasons: ['page-failed'] }],
] as const)('handles %s', async (scenario, expected) => {
  const result = await capturePreview(jira(scenario), selection, trustedEvidence(scenario))
  if (expected.state === 'ready') expect(result).toMatchObject(expected)
  else expect(result).toEqual(expected)
})

it('reads the second page by token and joins by issue and sprint ID', async () => {
  const calls: Parameters<typeof jira>[1] = []
  const result = await capturePreview(jira('two-pages-with-duplicate-sprint-names', calls), selection, trustedEvidence())
  expect(result).toMatchObject({ state: 'ready', capture: {
    selection, issues: [{ id: '10001' }, { id: '10002' }, { id: '10003' }],
    boards: [
      { columns: [['1', '2'], ['3']], memberIds: ['10001', '10003'] },
      { columns: [['1', '2'], ['3']], memberIds: ['10001', '10002', '10003'] },
    ],
  } })
  expect(calls).toContainEqual(['/rest/software/1.0/sprint/107/issue', expect.objectContaining({
    nextPageToken: 'opaque token+/=',
    fields: 'project,status,issuetype,parent,sprint,subtasks',
  })])
})

it('allows exactly 200 distinct caller-visible issues across all three reads', async () => {
  const result = await capturePreview(jira('200-visible-issues'), selection, trustedEvidence())
  expect(result.state).toBe('ready')
  if (result.state === 'ready') expect(result.capture.issues).toHaveLength(200)
})

it('does not accept a matching future ID without trusted evidence', async () => {
  expect(await capturePreview(jira(), selection)).toEqual({ state: 'incomplete', reasons: ['destination-unverified'] })
  expect(await listChoices(jira(), selection)).toEqual({ state: 'incomplete', reasons: ['destination-unverified'] })
})

it('pages boards and shared sprints and returns only the evidenced destination ID', async () => {
  const get = jira()
  const boards = [{ id: '21', label: 'Mobile' }, { id: '22', label: 'All Engineering' }]
  expect(await listChoices(get, {})).toEqual({ state: 'ready', boards, activeSprints: [], futureSprints: [] })
  expect(await listChoices(get, { boardIds: selection.boardIds })).toEqual({
    state: 'ready', boards, activeSprints: [{ id: '107', label: 'Shared Sprint' }], futureSprints: [],
  })
  expect(await listChoices(get, selection, trustedEvidence())).toEqual({
    state: 'ready', boards, activeSprints: [{ id: '107', label: 'Shared Sprint' }],
    futureSprints: [{ id: '108', label: 'Next Sprint' }],
  })
})

it('exposes a shared active choice when a board list omits its origin', async () => {
  const get = jira()
  const missingOrigin = '/rest/agile/1.0/board/21/sprint'
  const callerRead: typeof get = async (path, query) => {
    if (path === missingOrigin && query?.startAt === '0') {
      return { status: 200, body: {
        startAt: 0, isLast: true, values: [{ id: 107, name: 'Shared Sprint', state: 'active' }],
      } }
    }
    return get(path, query)
  }
  requestJira.mockImplementation(async ({ value }: { value: string }) => {
    const url = new URL(value, 'https://jira.invalid')
    const { status, body } = await callerRead(url.pathname, Object.fromEntries(url.searchParams))
    return { status, json: async () => body }
  })
  const context = {} as Parameters<typeof handler>[0]['context']
  expect(await handler({ context, call: {
    functionKey: 'listChoices', payload: { boardIds: selection.boardIds },
  } })).toMatchObject({ state: 'ready', activeSprints: [{ id: '107', label: 'Shared Sprint' }] })
})

it('validates untrusted Jira IDs before running requests', async () => {
  const calls: Parameters<typeof jira>[1] = []
  expect(await listChoices(jira('default', calls), { boardIds: ['../21', '22'] })).toEqual({
    state: 'incomplete', reasons: ['invalid-selection'],
  })
  expect(calls).toHaveLength(0)
})
it('bounds a Jira read that never resolves', async () => {
  vi.useFakeTimers()
  try {
    const pending = capturePreview(() => new Promise(() => {}), selection, trustedEvidence())
    await vi.advanceTimersByTimeAsync(22_000)
    expect(await pending).toEqual({ state: 'incomplete', reasons: ['page-failed'] })
  } finally {
    vi.useRealTimers()
  }
})

it('encodes opaque query values and rejects unsupported GET paths in the caller adapter', async () => {
  requestJira.mockResolvedValueOnce({ status: 403, json: () => { throw new Error('Access denied body') } })
  const get = jiraGetAsCaller()
  const result = await get('/rest/software/1.0/board/21/sprint/107/issue', { nextPageToken: 'opaque +/?=&' })
  expect(result).toEqual({ status: 403, body: undefined })
  expect(requestJira).toHaveBeenLastCalledWith(
    expect.objectContaining({ value: '/rest/software/1.0/board/21/sprint/107/issue?nextPageToken=opaque+%2B%2F%3F%3D%26' }),
    { method: 'GET', headers: { Accept: 'application/json' } },
  )
  requestJira.mockClear()
  await expect(get('/rest/agile/1.0/board/../21')).rejects.toThrow('Unsupported Jira read')
  await expect(get('/rest/api/3/issue/10001')).rejects.toThrow('Unsupported Jira read')
  expect(requestJira).not.toHaveBeenCalled()
})

it('exposes only projected choices and ignores caller-supplied eligibility in the resolver', async () => {
  const get = jira()
  requestJira.mockImplementation(async ({ value }: { value: string }) => {
    const url = new URL(value, 'https://jira.invalid')
    const { status, body } = await get(url.pathname, Object.fromEntries(url.searchParams))
    return { status, json: async () => body }
  })
  const context = {} as Parameters<typeof handler>[0]['context']
  expect(await handler({ context, call: { functionKey: 'listChoices' } })).toEqual({
    state: 'ready',
    boards: [{ id: '21', label: 'Mobile' }, { id: '22', label: 'All Engineering' }],
    activeSprints: [],
    futureSprints: [],
  })
  expect(await handler({ context, call: {
    functionKey: 'listChoices',
    payload: { ...selection, destinationEligible: true, evidence: { destinationEligible: true } },
  } })).toEqual({ state: 'incomplete', reasons: ['destination-unverified'] })
})

it('keeps verified sprint-wide issues whose project is outside both boards', async () => {
  expect(await capturePreview(jira('outside-both-boards'), selection, trustedEvidence())).toMatchObject({
    state: 'ready',
    capture: {
      issues: [{ id: '10001' }, { id: '10002' }, { id: '10003' }, { id: '10004', kind: 'standard' }],
      boards: [{ memberIds: ['10001', '10003'] }, { memberIds: ['10001', '10002', '10003'] }],
    },
  })
})

it('uses positive level-zero issue-type metadata and withholds higher and unverified types', async () => {
  const calls: Parameters<typeof jira>[1] = []
  expect(await capturePreview(jira('issue-type-hierarchy', calls), selection, trustedEvidence())).toMatchObject({
    state: 'ready',
    capture: {
      issues: [
        { id: '10001', kind: 'standard' }, { id: '10002', kind: 'unsupported' }, { id: '10003', kind: 'unsupported' },
      ],
    },
  })
  expect(calls.filter(([path]) => path.startsWith('/rest/api/3/issuetype/')).map(([path]) => path)).toEqual([
    '/rest/api/3/issuetype/50', '/rest/api/3/issuetype/51', '/rest/api/3/issuetype/52',
  ])
})

it('preserves the original Forge consent exception through the resolver and capture', async () => {
  const consent = new NeedsAuthenticationError('Authentication Required', 'atlassian-token-service-key')
  requestJira.mockRejectedValueOnce(consent)
  const context = {} as Parameters<typeof handler>[0]['context']
  await expect(handler({ context, call: { functionKey: 'listChoices' } })).rejects.toBe(consent)
  await expect(capturePreview(async () => { throw consent }, selection, trustedEvidence())).rejects.toBe(consent)
})

it('keeps an ordinary 401 and lookalike authentication exception sanitized', async () => {
  const body = { details: 'TEAM-10001' }
  expect(await listChoices(async () => ({ status: 401, body }), {})).toEqual({ state: 'unavailable', reason: 'access' })
  const lookalike = Object.assign(new Error('TEAM-10001'), {
    name: 'NEEDS_AUTHENTICATION_ERR',
    status: 401,
    serviceKey: 'atlassian-token-service-key',
  })
  expect(await listChoices(async () => { throw lookalike }, {})).toEqual({ state: 'incomplete', reasons: ['page-failed'] })
})


it.each([
  ['/rest/agile/1.0/sprint/107', { state: 'closed' }, { state: 'stale', reason: 'sprint-closed' }],
  ['/rest/api/3/filter/41', { jql: 'project = 31' }, { state: 'stale', reason: 'inputs-changed' }],
] as const)('rechecks %s after issue-type metadata is read', async (changedPath, change, expected) => {
  const get = jira()
  let metadataRead = false
  const result = await capturePreview(async (path, query) => {
    if (path.startsWith('/rest/api/3/issuetype/')) metadataRead = true
    const response = await get(path, query)
    return path === changedPath && metadataRead
      ? { ...response, body: { ...(response.body as object), ...change } }
      : response
  }, selection, trustedEvidence())

  expect(result).toEqual(expected)
})

it('rechecks the filter after receiving trusted proof of an empty board', async () => {
  const get = jira('verified-empty-board')
  let emptyMembershipVerified = false
  const evidence = {
    ...trustedEvidence(),
    emptyMembershipVerified: async () => {
      emptyMembershipVerified = true
      return true
    },
  }
  const result = await capturePreview(async (path, query) => {
    const response = await get(path, query)
    return path === '/rest/api/3/filter/41' && emptyMembershipVerified
      ? { ...response, body: { ...(response.body as object), jql: 'project = 31' } }
      : response
  }, selection, evidence)

  expect(result).toEqual({ state: 'stale', reason: 'inputs-changed' })
})

it('keeps a permission-filtered empty board response incomplete without trusted proof', async () => {
  const calls: Parameters<typeof jira>[1] = []
  const result = await capturePreview(jira('ambiguous-empty-board', calls), selection)
  expect(calls.map(([path]) => path)).toContain('/rest/software/1.0/board/21/sprint/107/issue')
  expect(result).toEqual({ state: 'incomplete', reasons: ['membership-unverified'] })
})

it('reports the denied route in the development harness without a Jira payload', async () => {
  const get = jira('denied-board')
  requestJira.mockImplementation(async ({ value }: { value: string }) => {
    const url = new URL(value, 'https://jira.invalid')
    const { status, body } = await get(url.pathname, Object.fromEntries(url.searchParams))
    return { status, json: async () => body }
  })
  const context = {} as Parameters<typeof validationHandler>[0]['context']
  const report = await validationHandler({ context, call: { functionKey: 'runCapture', payload: selection } })
  expect(report).toEqual({
    summary: { state: 'incomplete', reasons: ['route-denied'] },
    diagnostics: [],
    routes: expect.arrayContaining([
      { path: '/rest/agile/1.0/board/22', status: 404, outcome: 'denied' },
    ]),
  })
  expect(JSON.stringify(report)).not.toContain('TEAM-')
})

const siteBInstall = 'ari:cloud:jira::site/cc73337f-72d6-46b8-80ce-3494c96a1429'
// Board filters, project rows, status mappings and listed sprint IDs/origins reflect the SER reads.
// The direct sprint IDs, names, states, origins and HTTP 200 statuses also reflect the SER reads.
// Issue IDs, metadata and response envelopes are modeled.
const serSelection = { boardIds: ['216', '217'], activeSprintId: '5257', destinationSprintId: '5260' } as const
const serBoardPath = '/rest/agile/1.0/board'
const serSprintPath = '/rest/agile/1.0/sprint'
const serIssuePath = '/sprint/5257/issue'
const serActive = { id: 5257, name: 'SER Sprint 1', state: 'active', originBoardId: 216 }
const serFuture = { id: 5260, name: 'SER Sprint 4', state: 'future', originBoardId: 216 }
const serLabel = 'sprint-exit-mobile'
const serBroadFilter = { id: 10238, jql: 'project = SER' }
const serMobileFilter = { id: 10239, jql: 'project = SER AND labels = ' + serLabel }
const serBoardProject = { id: '10214', key: 'SER', projectTypeKey: 'software' }
const serProjectPath = '/rest/api/3/project/' + serBoardProject.id
const serPage = (values: unknown[]) => ({ startAt: 0, isLast: true, values })

function modelSerJira(overrides: Record<string, unknown> = {}, labelSecondIssue = false) {
  const issues = [1, 2, 3, 4].map(number => ({
    id: String(9010 + number),
    key: 'SER-' + number,
    fields: {
      labels: number !== 2 || labelSecondIssue ? [serLabel] : [],
      project: serBoardProject,
      sprint: number === 4 ? { id: 5260, name: serFuture.name, state: 'future', boardId: 216 } : serActive,
      issuetype: { id: '90', subtask: false },
      status: number === 3 ? { id: '10002', name: 'Done' } : { id: '10000', name: 'To Do' },
      subtasks: [],
    },
  }))
  const activeIssues = issues.filter(issue => issue.fields.sprint === serActive)
  const mobileIssues = activeIssues.filter(issue => issue.fields.labels.includes(serLabel))
  const issuePage = (rows: typeof issues) => ({ issues: rows, isLast: true })
  const boards = serSelection.boardIds.map(id => ({ id, name: 'SER board ' + id, type: 'scrum' }))
  const columns = [
    { name: 'To Do', statuses: [{ id: '10000' }] },
    { name: 'In Progress', statuses: [{ id: '3' }] },
    { name: 'Done', statuses: [{ id: '10002' }] },
  ]
  const responses: Record<string, unknown> = {
    [serBoardPath]: serPage(boards),
    [serSprintPath + '/5257']: serActive,
    [serSprintPath + '/5260']: serFuture,
    ['/rest/api/3/filter/10238']: serBroadFilter,
    ['/rest/api/3/filter/10239']: serMobileFilter,
    [serProjectPath]: { ...serBoardProject, style: 'classic', simplified: false },
    ['/rest/api/3/issuetype/90']: { id: '90', hierarchyLevel: 0, subtask: false },
    ['/rest/software/1.0' + serIssuePath]: issuePage(activeIssues),
    ['/rest/software/1.0/sprint/5260/issue']: issuePage(issues.filter(issue => issue.fields.sprint.id === serFuture.id)),
  }
  for (const [index, board] of boards.entries()) {
    const path = serBoardPath + '/' + board.id
    const isMobile = board.id === '217'
    responses[path] = board
    responses[path + '/project/full'] = [serBoardProject]
    responses[path + '/configuration'] = { ...board, filter: { id: 10238 + index }, columnConfig: { columns } }
    responses[path + '/sprint'] = serPage([serActive, serFuture])
    responses['/rest/software/1.0/board/' + board.id + serIssuePath] = issuePage(isMobile ? mobileIssues : activeIssues)
  }
  const reads: string[] = []
  requestJira.mockImplementation(async ({ value }: { value: string }) => {
    const { pathname } = new URL(value, 'https://jira.invalid')
    reads.push(pathname)
    if (!(pathname in responses) && !(pathname in overrides)) throw new Error('Unexpected Jira read: ' + pathname)
    return { status: 200, json: async () => pathname in overrides ? overrides[pathname] : responses[pathname] }
  })
  return reads
}

function callSerResolver(functionKey: string, payload: unknown = serSelection) {
  return handler({ context: {}, call: { functionKey, payload } }, {
    installContext: siteBInstall, principal: { accountId: 'ser-caller' },
  })
}

it('reviews the modeled SER split through the standard resolver and rejects its old hash after an eligible membership edit', async () => {
  const reads = modelSerJira()
  vi.mocked(kvs.set).mockClear()
  expect(await callSerResolver('listChoices')).toMatchObject({
    state: 'ready',
    activeSprints: [{ id: '5257', label: 'SER Sprint 1' }],
    futureSprints: [{ id: '5260', label: 'SER Sprint 4' }],
  })
  expect(reads).toEqual(expect.arrayContaining([serProjectPath, serSprintPath + '/5257', serSprintPath + '/5260']))
  expect(reads).not.toContain('/rest/software/1.0/sprint/5260/issue')
  const reviewed = await callSerResolver('review') as ReviewReply
  expect(reviewed).toMatchObject({
    state: 'incomplete', partial: { changedIds: [], unresolvedIds: ['9012'] },
  })
  expect(toPreviewView(reviewed).allRows.map(row => row.issue.key)).toEqual(['SER-1', 'SER-2', 'SER-3'])
  const prior = await capturePreview(jiraGetAsCaller(), serSelection, { destinationFromCallerReads: true })
  if (prior.state !== 'ready') throw new Error('Expected complete membership reads')

  modelSerJira({}, true)
  const afterEdit = await callSerResolver('review') as ReviewReply
  expect(afterEdit).toMatchObject({ state: 'ready', prediction: { changedIds: [], unresolvedIds: [] } })
  expect(await callSerResolver('lock', { selection: serSelection, reviewedHash: fingerprint(prior.capture) }))
    .toEqual({ state: 'stale', reason: 'inputs-changed' })
  expect(kvs.set).not.toHaveBeenCalled()
})

it.each([
  ['project equality without labels or sorting', 'project = SER', 'project = SER'],
  ['project equality with Rank sorting on both boards', 'project = SER ORDER BY Rank ASC', 'project = SER ORDER BY Rank DESC'],
])('accepts %s through the standard resolver', async (_, broadJql, mobileJql) => {
  // Equal memberships are consistent with both filters including the whole project.
  modelSerJira({
    '/rest/api/3/filter/10238': { id: 10238, jql: broadJql },
    '/rest/api/3/filter/10239': { id: 10239, jql: mobileJql },
  }, true)

  expect(await callSerResolver('listChoices')).toMatchObject({
    state: 'ready', futureSprints: [{ id: '5260', label: 'SER Sprint 4' }],
  })
  const reviewed = await callSerResolver('review') as ReviewReply
  expect(reviewed).toMatchObject({
    state: 'ready', prediction: { changedIds: [], unresolvedIds: [] },
  })
  if (reviewed.state !== 'ready') throw new Error('Expected a complete comparison')
  expect(reviewed.prediction.rows.map(row => row.issue.key)).toEqual(['SER-1', 'SER-2', 'SER-3'])
})

it.each([
  ['a direct project response that also omits style', serProjectPath, serBoardProject],
  ['a project IN clause in one saved filter', '/rest/api/3/filter/10238', {
    ...serBroadFilter, jql: serBroadFilter.jql.replace('project = SER', 'project IN (SER)'),
  }],
  ['the future sprint missing from one board list', serBoardPath + '/216/sprint', serPage([serActive])],
  ['a direct future sprint response with only an issue-style boardId', serSprintPath + '/5260', {
    id: serFuture.id, name: serFuture.name, state: serFuture.state, boardId: 216,
  }],
  ['the direct future sprint origin differing from both board lists', serSprintPath + '/5260', {
    ...serFuture, originBoardId: 217,
  }],
] as const)('returns destination-unverified for modeled SER with %s', async (_, path, body) => {
  const reads = modelSerJira({ [path]: body })
  const expected = { state: 'incomplete', reasons: ['destination-unverified'] }
  expect(await callSerResolver('listChoices')).toEqual(expected)
  const reviewed = await callSerResolver('review') as ReviewReply
  expect(reviewed).toEqual(expected)
  expect(toPreviewView(reviewed)).toEqual({ state: 'incomplete', changedRows: [], allRows: [], canLock: false })
  expect(reads).not.toContain('/rest/software/1.0' + serIssuePath)
})

it.each([
  ['missing from the board list', []],
  ['listed as Kanban', [{ id: '217', name: 'SER board 217', type: 'kanban' }]],
])('rejects selected SER boards when one is %s', async (_, otherRows) => {
  modelSerJira({
    [serBoardPath]: serPage([{ id: '216', name: 'SER board 216', type: 'scrum' }, ...otherRows]),
  })
  expect(await callSerResolver('listChoices', { boardIds: serSelection.boardIds }))
    .toEqual({ state: 'incomplete', reasons: ['board-scope-unverified'] })
})

it('lists all 43 boards and verifies the SER destination within the selected pair read budget', async () => {
  // Model all 43 visible Scrum boards requiring direct project corroboration.
  const extraBoards = Array.from({ length: 41 }, (_, index) => ({
    id: 300 + index, name: 'Extra board ' + index, type: 'scrum',
  }))
  const serBoards = serSelection.boardIds.map(id => ({ id, name: 'SER board ' + id, type: 'scrum' }))
  const overrides = Object.fromEntries(extraBoards.map(board => [
    serBoardPath + '/' + board.id + '/project/full', [serBoardProject],
  ]))
  overrides[serBoardPath] = serPage([...serBoards, ...extraBoards])

  const listedBoards = [...serBoards, ...extraBoards].map(board => ({ id: String(board.id), label: board.name }))
  modelSerJira(overrides)
  expect(await callSerResolver('listChoices', {})).toEqual({
    state: 'ready', boards: listedBoards, activeSprints: [], futureSprints: [],
  })

  modelSerJira(overrides)
  expect(await callSerResolver('listChoices', { boardIds: serSelection.boardIds })).toMatchObject({
    state: 'ready', activeSprints: [{ id: '5257' }],
  })

  const reads = modelSerJira(overrides)
  expect(await callSerResolver('listChoices')).toMatchObject({
    state: 'ready',
    boards: listedBoards.slice(0, 2),
    activeSprints: [{ id: '5257', label: 'SER Sprint 1' }],
    futureSprints: [{ id: '5260', label: 'SER Sprint 4' }],
  })
  expect(reads.length).toBeLessThan(100)
  expect(reads).toEqual(expect.arrayContaining([
    serBoardPath + '/216/project/full', serBoardPath + '/217/project/full', serProjectPath,
    '/rest/api/3/filter/10238', '/rest/api/3/filter/10239', serSprintPath + '/5257', serSprintPath + '/5260',
  ]))
  expect(reads.some(path => extraBoards.some(board => path.startsWith(serBoardPath + '/' + board.id + '/'))))
    .toBe(false)
})

const siteBSelection = { boardIds: ['181', '180'], activeSprintId: '5208', destinationSprintId: '5209' } as const
const siteBProject = { id: 10202, key: 'SXB', name: 'Disposable fixture', projectTypeKey: "ProjectTypeKey{key='software'}" }
const mobilePath = '/rest/agile/1.0/board/181'
const mobileIssuesPath = '/rest/software/1.0/board/181/sprint/5208/issue'
const siteBColumns = [
  { name: 'To Do', statuses: [{ id: '10' }] },
  { name: 'In Progress', statuses: [{ id: '20' }] },
  { name: 'Done', statuses: [{ id: '30' }] },
]

function siteBFixture(overrides: Record<string, { body?: unknown; status?: number }> = {}, selected = siteBSelection as {
  boardIds: readonly [string, string]; activeSprintId: string; destinationSprintId: string
}, { issueProject = {}, originBoardId = 180, doneKeys = ['SXB-3'], allIssuesOnMobile = false, mobileBoardId = '181',
  issueIdentities = [[74011, 'SXB-1'], [74013, 'SXB-2'], [74018, 'SXB-3']],
}: {
  mobileBoardId?: string
  issueIdentities?: readonly (readonly [number, string])[]
  issueProject?: Record<string, string>; originBoardId?: number; doneKeys?: readonly string[]; allIssuesOnMobile?: boolean
} = {}) {
  const activeSprint = { id: Number(selected.activeSprintId), name: 'Shared active', state: 'active', originBoardId }
  const futureSprint = { id: Number(selected.destinationSprintId), name: 'Shared future', state: 'future', originBoardId }
  const issues = issueIdentities.map(([id, key]) => ({
    id, key, fields: {
      sprint: activeSprint, issuetype: { id: '90', subtask: false }, project: { id: '10202', ...issueProject },
      status: doneKeys.includes(key) ? { id: '30', name: 'Done' } : { id: '10', name: 'To Do' }, subtasks: [],
    },
  }))
  const issuePage = (selectedIssues: typeof issues) => ({ issues: selectedIssues, isLast: true })
  const boardPath = '/rest/agile/1.0/board/'
  const agileSprintPath = '/rest/agile/1.0/sprint/'
  const issuePath = '/sprint/' + selected.activeSprintId + '/issue'
  const boardRequests = selected.boardIds.flatMap((id, index) => {
    const path = boardPath + id
    const filterId = index + 51
    return [
      [path, { id: Number(id), name: 'Fixture board ' + id, type: 'scrum' }],
      [path + '/project/full', [siteBProject]],
      [path + '/sprint', { startAt: 0, isLast: true, values: [activeSprint, futureSprint] }],
      [path + '/configuration', {
        id: Number(id), type: 'scrum', filter: { id: filterId },
        columnConfig: { columns: siteBColumns },
      }],
      ['/rest/api/3/filter/' + filterId, {
        id: filterId,
        jql: id === '181'
          ? 'project = SXB AND labels = sprint-exit-mobile ORDER BY Rank ASC'
          : 'project = SXB ORDER BY Rank ASC',
      }],
      ['/rest/software/1.0/board/' + id + issuePath, issuePage(id === mobileBoardId && !allIssuesOnMobile ? [issues[0], issues[2]] : issues)],
    ] as const
  })
  const responses = new Map<string, unknown>([
    ...boardRequests,
    [agileSprintPath + selected.activeSprintId, activeSprint],
    [agileSprintPath + selected.destinationSprintId, futureSprint],
    ['/rest/software/1.0' + issuePath, issuePage(issues)],
    ['/rest/api/3/issuetype/90', { id: '90', hierarchyLevel: 0, subtask: false }],
    ['/rest/api/3/search/jql', { issues: issues.map(({ id, key }) => ({ id, key })), isLast: true }],
  ])
  requestJira.mockImplementation(async ({ value }: { value: string }) => {
    const { pathname } = new URL(value, 'https://jira.invalid')
    if (!(pathname in overrides) && !responses.has(pathname)) throw new Error('Unexpected Jira read')
    return {
      status: overrides[pathname]?.status ?? 200,
      json: async () => overrides[pathname]?.body ?? responses.get(pathname),
    }
  })
}

async function siteBReport(payload: unknown = siteBSelection, installContext = siteBInstall, environmentType = 'DEVELOPMENT') {
  const context = {
    installContext: siteBInstall,
    cloudId: 'cc73337f-72d6-46b8-80ce-3494c96a1429',
    environmentType: 'DEVELOPMENT',
  } as Parameters<typeof validationHandler>[0]['context']
  runtime.environmentType = environmentType
  try {
    return await validationHandler({ context, call: { functionKey: 'runCapture', payload } }, { installContext })
  } finally {
    runtime.environmentType = 'DEVELOPMENT'
  }
}

it.each([
  'eligible', 'eligible but N02 fails reading page two', 'eligible but Jira denies page two',
  'eligible but Jira denies the board configuration after review',
  'missing from one board', 'active on the direct read', 'scoped by an ambiguous filter',
  'listed with contradictory origins', 'listed with a malformed origin', 'in a project denied on corroboration',
  'listed on boards with mismatched status mappings', 'listed on a board with a denied filter',
])(
  'uses caller proof in the standard resolver when the destination is %s', async scenario => {
    const selected = { boardIds: ['201', '202'] as const, activeSprintId: '601', destinationSprintId: '602' }
    const active = { id: 601, name: 'Fresh active', state: 'active' }
    const next = { id: 602, name: 'Fresh next', state: 'future' }
    const board = '/rest/agile/1.0/board'
    const page = (values: unknown[]) => ({ startAt: 0, isLast: true, values })
    siteBFixture({
      [board]: { body: page(selected.boardIds.map(id => ({ id, name: 'Board ' + id, type: 'scrum' }))) },
      [board + '/201/sprint']: { body: page([active, scenario === 'listed with contradictory origins'
        ? { ...next, originBoardId: 201 } : next]) },
      [board + '/202/sprint']: { body: page(scenario === 'missing from one board' ? [active] : [active, {
        ...next,
        originBoardId: scenario === 'listed with a malformed origin' ? 'unknown' : 202,
      }]) },
      ...(scenario === 'listed on boards with mismatched status mappings' ? {
        [board + '/202/configuration']: {
          body: { id: 202, filter: { id: 52 }, columnConfig: { columns: [...siteBColumns].reverse() } },
        },
      } : {}),
      '/rest/agile/1.0/sprint/602': {
        body: { ...next, originBoardId: 202, state: scenario === 'active on the direct read' ? 'active' : 'future' },
      },
      '/rest/api/3/project/10202': {
        status: scenario === 'in a project denied on corroboration' ? 403 : 200,
        body: { ...siteBProject, style: 'classic', projectTypeKey: 'software' },
      },
      '/rest/api/3/filter/51': {
        status: scenario === 'listed on a board with a denied filter' ? 403 : 200,
        body: { id: 51, jql: scenario === 'scoped by an ambiguous filter'
          ? 'project = SXB OR labels = mobile ORDER BY Rank ASC'
          : 'project = SXB AND labels = mobile ORDER BY Rank ASC' },
      },
    }, selected, { originBoardId: 202 })
    const invoke = (functionKey: string, payload: unknown) => handler(
      { context: {}, call: { functionKey, payload } }, { principal: { accountId: 'test-caller' } },
    )
    const choices = await invoke('listChoices', selected)
    const reviewed = await invoke('review', selected) as ReviewReply
    const pageFailed = scenario === 'eligible but N02 fails reading page two'
    const pageDenied = scenario === 'eligible but Jira denies page two'
    const boardDenied = scenario === 'eligible but Jira denies the board configuration after review'
    if (pageFailed || pageDenied || boardDenied) {
      expect(reviewed.state).toBe('ready')
      if (reviewed.state !== 'ready') throw new Error('Failure checks require a previously reviewed hash')
      const baseRequest = requestJira.getMockImplementation()!
      const issuePath = '/rest/software/1.0/sprint/601/issue'
      const reads: (string | null)[] = []
      requestJira.mockImplementation(async (request: { value: string }) => {
        const url = new URL(request.value, 'https://jira.invalid')
        if (boardDenied && url.pathname === board + '/201/configuration') {
          return { status: 403, json: async () => ({ issue: 'SXB-1' }) }
        }
        if (url.pathname !== issuePath) return baseRequest(request)
        const token = url.searchParams.get('nextPageToken')
        reads.push(token)
        if (token === 'n02-page-two') {
          return { status: pageFailed ? 500 : 403, json: async () => ({ issue: 'SXB-1' }) }
        }
        const firstPage = await (await baseRequest(request)).json()
        return {
          status: 200,
          json: async () => ({ issues: firstPage.issues.slice(0, 2), isLast: false, nextPageToken: 'n02-page-two' }),
        }
      })
      const writesBefore = vi.mocked(kvs.set).mock.calls.length
      const expected = pageDenied
        ? { state: 'unavailable', reason: 'access' }
        : { state: 'incomplete', reasons: [boardDenied ? 'route-denied' : 'page-failed'] }
      const failedReview = await invoke('review', selected) as ReviewReply
      expect(failedReview).toEqual(expected)
      expect(toPreviewView(failedReview)).toEqual({
        state: expected.state, changedRows: [], allRows: [], canLock: false,
      })
      expect(await invoke('lock', { selection: selected, reviewedHash: reviewed.reviewedHash })).toEqual(expected)
      expect(reads).toEqual(boardDenied ? [] : [null, 'n02-page-two', null, 'n02-page-two'])
      expect(vi.mocked(kvs.set)).toHaveBeenCalledTimes(writesBefore)
      return
    }
    if (scenario !== 'eligible') {
      const reason = scenario === 'listed on boards with mismatched status mappings' ? 'mapping-mismatch' : 'destination-unverified'
      const expected = { state: 'incomplete', reasons: [reason] }
      expect(choices).toEqual(expected)
      expect(reviewed).toEqual(expected)
      return
    }
    expect(choices).toMatchObject({ state: 'ready', futureSprints: [{ id: '602', label: 'Fresh next' }] })
    expect(reviewed.state).toBe('ready')
    if (reviewed.state !== 'ready') return
    vi.mocked(kvs.set).mockResolvedValueOnce(undefined)
    const locked = await invoke('lock', { selection: selected, reviewedHash: reviewed.reviewedHash })
    expect(locked).toMatchObject({ state: 'locked', id: expect.any(String) })
    const saved = vi.mocked(kvs.set).mock.calls.at(-1)?.[1] as Snapshot
    vi.mocked(kvs.get).mockResolvedValueOnce(saved)
    expect(await invoke('open', { id: saved.id })).toMatchObject({ state: 'fresh', selection: selected })
  },
)

it('SXQ-6: refuses an off-board carryover prediction even with a valid pre-fix review hash', async () => {
  const selected = { boardIds: ['26', '25'], activeSprintId: '30', destinationSprintId: '31' } as const
  // Recorded selection, keys and memberships. Internal issue/project/filter IDs are synthetic.
  const project = { ...siteBProject, key: 'SXQ', style: 'classic', projectTypeKey: 'software' }
  const identities = [[605, 'SXQ-5'], [606, 'SXQ-6'], [607, 'SXQ-7']] as const
  siteBFixture({
    '/rest/agile/1.0/board/26/project/full': { body: [project] },
    '/rest/agile/1.0/board/25/project/full': { body: [project] },
    '/rest/api/3/project/10202': { body: project },
    '/rest/api/3/filter/51': { body: { id: 51, jql: 'project = SXQ AND labels = sprint-exit-mobile ORDER BY Rank ASC' } },
    '/rest/api/3/filter/52': { body: { id: 52, jql: 'project = SXQ ORDER BY Rank ASC' } },
  }, selected, { originBoardId: 25, mobileBoardId: '26', issueIdentities: identities, doneKeys: ['SXQ-7'] })
  const result = await capturePreview(jiraGetAsCaller(), selected, { destinationFromCallerReads: true })
  if (result.state !== 'ready') throw new Error(JSON.stringify(result))
  expect(result.capture.boards.map(board => board.memberIds)).toEqual([['605', '607'], ['605', '606', '607']])
  const invoke = (functionKey: string, payload: unknown) => handler(
    { context: {}, call: { functionKey, payload } }, { principal: { accountId: 'qa-caller' } },
  )
  vi.mocked(kvs.set).mockClear()
  const reply = await invoke('review', selected) as ReviewReply
  const view = toPreviewView(reply)
  const locked = await invoke('lock', { selection: selected, reviewedHash: fingerprint(result.capture) })
  expect.soft(view).toMatchObject({ state: 'incomplete', canLock: false })
  expect.soft(view.allRows[1].decisions.map(d => d.outcome)).toEqual(['unresolved', 'destination'])
  expect.soft(reply).not.toHaveProperty('reviewedHash')
  expect.soft(locked).toEqual({ state: 'incomplete', reasons: ['unresolved-issues'] })
  expect(kvs.set).not.toHaveBeenCalled()
})

it('returns only Jira-read numeric fixture membership after verifying Site B', async () => {
  siteBFixture()
  const report = await siteBReport()
  expect(report).toMatchObject({
    summary: {
      state: 'ready',
      sprintMemberIds: ['74011', '74013', '74018'],
      boards: [{ id: '181', memberIds: ['74011', '74018'] }, { id: '180', memberIds: ['74011', '74013', '74018'] }],
    },
    diagnostics: expect.arrayContaining([
      { boardId: '181', reason: 'board-project-style-missing', resolution: 'verified-fixture' },
      { boardId: '180', reason: 'board-project-style-missing', resolution: 'verified-fixture' },
    ]),
  })
  expect(JSON.stringify(report)).not.toMatch(/SXB|Disposable fixture|ORDER BY/)
})

it('uses recognized classic scope on Site B without the fixture management fallback', async () => {
  const body = [{ ...siteBProject, style: 'CLASSIC' }]
  siteBFixture({ [mobilePath + '/project/full']: { body }, '/rest/agile/1.0/board/180/project/full': { body } })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'ready' }, diagnostics: [] })
})

it('withholds the destination on another site even when Jira confirms company-managed boards', async () => {
  const body = [{ ...siteBProject, style: 'CLASSIC' }]
  siteBFixture({ [mobilePath + '/project/full']: { body }, '/rest/agile/1.0/board/180/project/full': { body } })
  expect(await siteBReport(siteBSelection, 'ari:cloud:jira::site/different-cloud')).toMatchObject({
    summary: { state: 'incomplete', reasons: ['destination-unverified'] }, diagnostics: [],
  })
})

it.each([
  [{ key: 'software' }, 'CLASSIC', 'board-project-type-unrecognized'],
  ['SOFTWARE', 'CLASSIC', 'board-project-type-unrecognized'],
  ['software', { key: 'classic' }, 'board-project-style-unrecognized'],
] as const)('keeps new project response shapes scoped to Site B %j', async (projectTypeKey, style, reason) => {
  const body = [{ ...siteBProject, projectTypeKey, style }]
  siteBFixture({ [mobilePath + '/project/full']: { body }, '/rest/agile/1.0/board/180/project/full': { body } })
  expect(await siteBReport(siteBSelection, 'ari:cloud:jira::site/different-cloud')).toMatchObject({
    summary: { state: 'incomplete', reasons: [reason] },
  })
})

it.each([
  [51, 'project = SXB ORDER BY Rank ASC'],
  [51, 'project = SXB AND (labels = sprint-exit-mobile OR labels = another-label) ORDER BY Rank ASC'],
  [51, 'project = SXB AND labels = sprint-exit-mobile ORDER BY Rank DESC'],
  [51, 'project = SXB AND labels = sprint-exit-mobile ORDER BY rank ASC'],
  [52, 'project = SXB AND labels = sprint-exit-mobile ORDER BY Rank ASC'],
] as const)('withholds the destination after a saved filter changes for board filter %d', async (id, jql) => {
  siteBFixture({ ['/rest/api/3/filter/' + id]: { body: { id, jql } } })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'incomplete', reasons: ['destination-unverified'] } })
})

it('withholds the destination when both boards swap status IDs while retaining column names', async () => {
  const columns = [
    { ...siteBColumns[0], statuses: siteBColumns[2].statuses },
    siteBColumns[1],
    { ...siteBColumns[2], statuses: siteBColumns[0].statuses },
  ]
  const config = (id: number, filterId: number) => ({ id, type: 'scrum', filter: { id: filterId }, columnConfig: { columns } })
  siteBFixture({
    [mobilePath + '/configuration']: { body: config(181, 51) },
    '/rest/agile/1.0/board/180/configuration': { body: config(180, 52) },
  })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'incomplete', reasons: ['destination-unverified'] } })
})

it.each([
  { doneKeys: ['SXB-1', 'SXB-2', 'SXB-3'], change: 'all issues move to Done' },
  { doneKeys: ['SXB-1', 'SXB-3'], change: 'one unfinished issue moves to Done' },
  { doneKeys: [], change: 'the Done issue moves to To Do' },
])('withholds a historical destination after $change', async ({ doneKeys }) => {
  siteBFixture({}, siteBSelection, { doneKeys })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'incomplete', reasons: ['destination-unverified'] } })
})

it('accepts harmless JQL formatting changes to the same predicates', async () => {
  siteBFixture({
    '/rest/api/3/filter/51': { body: {
      id: 51, jql: ' LABELS="sprint-exit-mobile" and   PROJECT = \'SXB\'\norder  by   "Rank"   asc ',
    } },
  })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'ready' } })
})

it.each([
  { change: 'removed column', columns: [siteBColumns[0], siteBColumns[2]] },
  { change: 'renamed column', columns: [siteBColumns[0], { ...siteBColumns[1], name: 'Review' }, siteBColumns[2]] },
  { change: 'extra status', columns: [siteBColumns[0], { ...siteBColumns[1], statuses: [{ id: '20' }, { id: '21' }] }, siteBColumns[2]] },
])('withholds the destination after both boards change the mapping with a $change', async ({ columns }) => {
  const config = (id: number, filterId: number) => ({ id, type: 'scrum', filter: { id: filterId }, columnConfig: { columns } })
  siteBFixture({
    [mobilePath + '/configuration']: { body: config(181, 51) },
    '/rest/agile/1.0/board/180/configuration': { body: config(180, 52) },
  })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'incomplete', reasons: ['destination-unverified'] } })
})

it.each([
  [{ style: 'next-gen' }, 'issue-project-style-non-classic'],
  [{ projectTypeKey: 'business' }, 'issue-project-type-unexpected'],
] as const)('rejects explicitly contradictory project evidence from an issue %j', async (project, reason) => {
  siteBFixture({}, siteBSelection, { issueProject: project })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'incomplete', reasons: [reason] } })
})

it('uses the direct sprint origin when board sprint rows omit it', async () => {
  const body = { startAt: 0, isLast: true, values: [
    { id: 5208, name: 'Shared active', state: 'active' },
    { id: 5209, name: 'Shared future', state: 'future' },
  ] }
  siteBFixture({ [mobilePath + '/sprint']: { body }, '/rest/agile/1.0/board/180/sprint': { body } })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'ready' } })
})

it('withholds fixture eligibility if both sprint origins are on another board', async () => {
  siteBFixture({}, siteBSelection, { originBoardId: 181 })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'incomplete', reasons: ['destination-unverified'] } })
})

it('rejects a conflicting sprint origin when the other board row omits it', async () => {
  const body = (originBoardId?: number) => ({ startAt: 0, isLast: true, values: [
    { id: 5208, name: 'Shared active', state: 'active', originBoardId: 180 },
    { id: 5209, name: 'Shared future', state: 'future', originBoardId },
  ] })
  siteBFixture({
    [mobilePath + '/sprint']: { body: body() },
    '/rest/agile/1.0/board/180/sprint': { body: body(181) },
  })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'incomplete', reasons: ['destination-unverified'] } })
})

it.each([
  ['different installation', 'ari:cloud:jira::site/different-cloud', 'DEVELOPMENT', 'board-project-style-missing'],
  ['missing installation', '', 'DEVELOPMENT', 'board-project-style-missing'],
  ['staging runtime', siteBInstall, 'STAGING', 'development-only'],
  ['production runtime', siteBInstall, 'PRODUCTION', 'development-only'],
])('withholds Site B evidence in a %s despite matching browser context', async (_, install, environment, reason) => {
  siteBFixture()
  const report = await siteBReport({ ...siteBSelection, installContext: siteBInstall, destinationEligible: true }, install, environment)
  expect(report).toMatchObject({ summary: { state: 'incomplete', reasons: [reason] } })
})

it.each([
  [{ ...siteBSelection, boardIds: ['181', '182'] } as const, 'board-project-style-missing'],
  [{ ...siteBSelection, activeSprintId: '5210' }, 'board-project-style-missing'],
  [{ ...siteBSelection, destinationSprintId: '5210' }, 'destination-unverified'],
])('rejects fixture evidence for unexpected selected IDs %j', async (selected, reason) => {
  siteBFixture({}, selected)
  expect(await siteBReport(selected)).toMatchObject({ summary: { state: 'incomplete', reasons: [reason] } })
})

it.each([
  [{ id: 10203 }, 'board-project-style-missing'],
  [{ style: 'NEXT_GEN' }, 'board-project-style-non-classic'],
  [{ style: { key: 'next-gen' } }, 'board-project-style-non-classic'],
  [{ style: 'unrecognized shape', projectTypeKey: "ProjectTypeKey{key='business'}" }, 'board-project-type-unexpected'],
  [{ style: 'unrecognized shape', projectTypeKey: { key: 'service_desk' } }, 'board-project-type-unexpected'],
])('rejects corroborating project evidence that is outside the fixture or conflicts %j', async (change, reason) => {
  siteBFixture({ [mobilePath + '/project/full']: { body: [{ ...siteBProject, ...change }] } })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'incomplete', reasons: [reason] } })
})

it('reports an unrecognized project style without exposing it', async () => {
  siteBFixture({ [mobilePath + '/project/full']: { body: [{ ...siteBProject, style: 'private-shape' }] } })
  const report = await siteBReport()
  expect(report).toMatchObject({ summary: { state: 'ready' }, diagnostics: expect.arrayContaining([
    { boardId: '181', reason: 'board-project-style-unrecognized', resolution: 'verified-fixture' },
  ]) })
  expect(JSON.stringify(report)).not.toContain('private-shape')
})

it.each([
  [mobilePath, { status: 403 }, 'route-denied'],
  [mobilePath, { body: { id: 181, name: 'Mobile', type: 'kanban' } }, 'board-type-unverified'],
  [mobilePath + '/configuration', { body: { id: 181, type: 'scrum' } }, 'board-filter-missing'],
  [mobilePath + '/project/full', { body: [] }, 'board-projects-absent'],
  [mobilePath + '/configuration', { body: {
    id: 181, type: 'scrum', filter: { id: 51 },
    columnConfig: { columns: [{ statuses: [{ id: '20' }] }, { statuses: [{ id: '10' }] }] },
  } }, 'mapping-mismatch'],
  [mobileIssuesPath, { body: { issues: [], isLast: true } }, 'membership-unverified'],
  [mobilePath + '/sprint', { body: {
    startAt: 0, isLast: true, values: [{ id: 5209, name: 'Shared next', state: 'future', originBoardId: 180 }],
  } }, 'active-sprint-unverified'],
  [mobilePath + '/sprint', { body: {
    startAt: 0, isLast: true, values: [{ id: 5208, name: 'Shared active', state: 'active', originBoardId: 180 }],
  } }, 'destination-unverified'],
] as const)('keeps Site B incomplete when %s returns %j', async (path, response, reason) => {
  siteBFixture({ [path]: response })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'incomplete', reasons: [reason] } })
})

it.each([null, { ...siteBSelection, destinationSprintId: '../5209' }])('refuses malformed selection %j before reading Jira', async (payload) => {
  const report = await siteBReport(payload)
  expect(report).toMatchObject({ summary: { state: 'incomplete', reasons: ['invalid-selection'] }, routes: [] })
})

it('rejects a nonempty HTTP 200 intersection that omits a baseline issue', async () => {
  siteBFixture({ [mobileIssuesPath]: { body: { isLast: true, issues: [{
    id: 74011, key: 'SXB-1', fields: {
      sprint: { id: 5208, state: 'active' }, issuetype: { id: '90', subtask: false }, project: { id: '10202' },
      status: { id: '10', name: 'To Do' }, subtasks: [],
    },
  }] } } })
  expect(await siteBReport()).toMatchObject({ summary: { state: 'incomplete', reasons: ['fixture-membership-mismatch'] } })
})


function callSiteBPreview(
  functionKey: string, payload: unknown = siteBSelection, installContext = siteBInstall, accountId: string | null = 'fixture-caller',
) {
  return validationHandler({
    context: { installContext: siteBInstall, environmentType: 'DEVELOPMENT', accountId: 'browser-forgery' },
    call: { functionKey, payload },
  }, { installContext, principal: accountId === null ? {} : { accountId } })
}

it.each([
  { environmentType: 'PRODUCTION', installContext: siteBInstall, reason: 'development-only' },
  { environmentType: 'STAGING', installContext: siteBInstall, reason: 'development-only' },
  { environmentType: 'DEVELOPMENT', installContext: 'ari:cloud:jira::site/different-cloud', reason: 'site-unverified' },
])('blocks all snapshot calls outside the verified development fixture in $environmentType / $installContext',
  async ({ environmentType, installContext, reason }) => {
    const expected = { state: 'incomplete', reasons: [reason] }
    runtime.environmentType = environmentType
    requestJira.mockClear()
    vi.mocked(kvs.get).mockClear()
    vi.mocked(kvs.set).mockClear()
    try {
      const forged = { installContext: siteBInstall, accountId: 'fixture-caller', environmentType: 'DEVELOPMENT' }
      expect(await callSiteBPreview('listChoices', forged, installContext)).toEqual(expected)
      expect(await callSiteBPreview('review', { ...siteBSelection, ...forged }, installContext)).toEqual(expected)
      expect(await callSiteBPreview('lock', { selection: siteBSelection, reviewedHash: '0'.repeat(64), ...forged }, installContext)).toEqual(expected)
      expect(await callSiteBPreview('open', { id: 'preview-1', ...forged }, installContext)).toEqual(expected)
      expect(requestJira).not.toHaveBeenCalled()
      expect(kvs.get).not.toHaveBeenCalled()
      expect(kvs.set).not.toHaveBeenCalled()
    } finally {
      runtime.environmentType = 'DEVELOPMENT'
    }
  },
)

it('serves scoped Site B choices in both board orders with direct reads for absent listed sprint origins', async () => {
  const boards = [{ id: '181', label: 'Fixture board 181' }, { id: '180', label: 'Fixture board 180' }]
  const list = { startAt: 0, isLast: true, values: [
    { id: 5208, name: 'Shared active', state: 'active' },
    { id: 5209, name: 'Shared future', state: 'future' },
    { id: 5210, name: 'Other future', state: 'future' },
  ] }
  siteBFixture({
    '/rest/agile/1.0/board': { body: { startAt: 0, isLast: true, values: [
      ...boards.map(({ id, label }) => ({ id, name: label, type: 'scrum' })),
      { id: 182, name: 'Other scrum board', type: 'scrum' },
    ] } },
    [mobilePath + '/sprint']: { body: list },
    '/rest/agile/1.0/board/180/sprint': { body: list },
  })
  const activeSprints = [{ id: '5208', label: 'Shared active' }]
  expect(await callSiteBPreview('listChoices', {})).toEqual({
    state: 'ready', boards, activeSprints: [], futureSprints: [],
  })
  expect(await callSiteBPreview('listChoices', { boardIds: ['180', '181'] })).toEqual({
    state: 'ready', boards, activeSprints, futureSprints: [],
  })
  for (const boardIds of [['180', '181'], ['181', '180']]) {
    expect(await callSiteBPreview('listChoices', { boardIds, activeSprintId: '5208' })).toEqual({
      state: 'ready', boards, activeSprints, futureSprints: [{ id: '5209', label: 'Shared future' }],
    })
  }

  requestJira.mockClear()
  expect(await callSiteBPreview('listChoices', { boardIds: ['181', '180'], activeSprintId: '5210' }))
    .toEqual({ state: 'incomplete', reasons: ['destination-unverified'] })
  expect(await callSiteBPreview('listChoices', { boardIds: ['181', '180'], activeSprintId: '5208' }, siteBInstall, null))
    .toEqual({ state: 'unavailable', reason: 'access' })
  expect(requestJira).not.toHaveBeenCalled()
})

it('refuses a fixture preview for any other destination or an empty trusted account before calling Jira', async () => {
  requestJira.mockClear()
  const selection = { ...siteBSelection, destinationSprintId: '5207' }
  expect(await callSiteBPreview('review', selection)).toEqual({ state: 'incomplete', reasons: ['destination-unverified'] })
  expect(await callSiteBPreview('lock', { selection, reviewedHash: '0'.repeat(64) })).toEqual({
    state: 'incomplete', reasons: ['destination-unverified'],
  })
  expect(await callSiteBPreview('review', { ...siteBSelection, owner: 'fixture-caller' }, siteBInstall, null)).toEqual({
    state: 'unavailable', reason: 'access',
  })
  expect(requestJira).not.toHaveBeenCalled()
})

it('uses the exact live fixture proof to review, lock and reopen under the trusted owner in development', async () => {
  siteBFixture({}, siteBSelection, { allIssuesOnMobile: true })
  vi.mocked(kvs.set).mockClear()
  const reviewed = await callSiteBPreview('review') as { reviewedHash: string }
  expect(reviewed).toMatchObject({
    state: 'ready',
    reviewedHash: expect.stringMatching(/^[0-9a-f]{64}$/),
    prediction: { changedIds: [], unresolvedIds: [] },
  })
  const locked = await callSiteBPreview('lock', {
    selection: siteBSelection, reviewedHash: reviewed.reviewedHash, owner: 'forged-owner',
  }) as { id: string }
  expect(locked).toEqual({
    state: 'locked', id: expect.stringMatching(/^[0-9a-f-]{36}$/), savedAt: expect.any(String),
  })
  expect(kvs.set).toHaveBeenCalledTimes(1)
  const [savedKey, snapshot, options] = vi.mocked(kvs.set).mock.calls[0]
  expect(snapshot).toMatchObject({ owner: 'fixture-caller', id: locked.id })
  expect(options).toEqual({ keyPolicy: 'FAIL_IF_EXISTS' })
  vi.mocked(kvs.get).mockImplementation(async key => key === savedKey ? snapshot as never : undefined)
  try {
    const opened = await callSiteBPreview('open', { id: locked.id })
    expect(opened).toMatchObject({
      state: 'fresh', id: locked.id, selection: siteBSelection, prediction: { changedIds: [] },
    })
    expect(JSON.stringify(opened)).not.toMatch(/"capture"|"owner"|"inputHash"|"memberIds"/)
    expect(await callSiteBPreview('open', { id: locked.id, owner: 'fixture-caller' }, siteBInstall, 'other-caller')).toEqual({
      state: 'unavailable', reason: 'access',
    })

    const savedSnapshot = snapshot as Snapshot
    const otherCapture = {
      ...savedSnapshot.capture, selection: { ...siteBSelection, destinationSprintId: '5207' },
    }
    vi.mocked(kvs.get).mockResolvedValueOnce({
      ...savedSnapshot, capture: otherCapture, inputHash: fingerprint(otherCapture),
    })
    requestJira.mockClear()
    expect(await callSiteBPreview('open', { id: locked.id })).toEqual({ state: 'unavailable', reason: 'access' })
    expect(requestJira).not.toHaveBeenCalled()

    siteBFixture({ '/rest/api/3/search/jql': {
      body: { issues: [{ id: '74011', key: 'SXB-1' }, { id: '74018', key: 'SXB-3' }], isLast: true },
    } })
    expect(await callSiteBPreview('open', { id: locked.id })).toEqual({ state: 'unavailable', reason: 'access' })

    siteBFixture({}, siteBSelection, { allIssuesOnMobile: true, doneKeys: ['SXB-1', 'SXB-3'] })
    expect(await callSiteBPreview('open', { id: locked.id })).toEqual({
      state: 'incomplete', reasons: ['destination-unverified'],
    })
    expect(kvs.set).toHaveBeenCalledTimes(1)
  } finally {
    vi.mocked(kvs.get).mockReset()
  }
})

it('withholds a development preview when current board membership differs from the verified fixture', async () => {
  siteBFixture({ [mobileIssuesPath]: { body: { isLast: true, issues: [{
    id: 74011, key: 'SXB-1', fields: {
      sprint: { id: 5208, state: 'active' }, issuetype: { id: '90', subtask: false }, project: { id: '10202' },
      status: { id: '10', name: 'To Do' }, subtasks: [],
    },
  }] } } })
  expect(await callSiteBPreview('review')).toEqual({ state: 'incomplete', reasons: ['fixture-membership-mismatch'] })
})

it('keeps the standard resolver fail-closed for Site B when its filter scope is ambiguous', async () => {
  const body = [{ ...siteBProject, style: 'CLASSIC' }]
  siteBFixture({
    [mobilePath + '/project/full']: { body },
    '/rest/agile/1.0/board/180/project/full': { body },
    '/rest/api/3/filter/51': { body: { id: 51, jql: 'project = SXB OR labels = sprint-exit-mobile' } },
  })
  expect(await handler({ context: {}, call: { functionKey: 'review', payload: siteBSelection } }, {
    installContext: siteBInstall, principal: { accountId: 'fixture-caller' },
  })).toEqual({ state: 'incomplete', reasons: ['destination-unverified'] })
})

it('reviews verified full membership as Ready with zero changes and can lock', async () => {
  siteBFixture({}, siteBSelection, { allIssuesOnMobile: true })
  const reply = await callSiteBPreview('review') as ReviewReply
  expect(reply, JSON.stringify(reply)).toMatchObject({ state: 'ready', prediction: { changedIds: [] } })
  const view = toPreviewView(reply)
  expect(view).toMatchObject({ state: 'ready', changedRows: [], canLock: true })
  expect(view.allRows.map(row => row.issue.key)).toEqual(['SXB-1', 'SXB-2', 'SXB-3'])
})


it('reports a reviewed status change as stale at lock without saving an unverified fixture', async () => {
  siteBFixture({}, siteBSelection, { allIssuesOnMobile: true })
  vi.mocked(kvs.set).mockClear()
  const reviewed = await callSiteBPreview('review') as ReviewReply
  if (reviewed.state !== 'ready') throw new Error('Baseline review must be ready')

  siteBFixture({}, siteBSelection, { allIssuesOnMobile: true, doneKeys: ['SXB-1', 'SXB-3'] })
  expect(await callSiteBPreview('review')).toEqual({ state: 'incomplete', reasons: ['destination-unverified'] })
  expect(await callSiteBPreview('lock', { selection: siteBSelection, reviewedHash: reviewed.reviewedHash }))
    .toEqual({ state: 'stale', reason: 'inputs-changed' })
  expect(kvs.set).not.toHaveBeenCalled()
})

const secondSelection = { ...siteBSelection, activeSprintId: '5210', destinationSprintId: '5211' }
const secondFixtureIssues = [[66404, 'SXB-5'], [66405, 'SXB-6'], [66406, 'SXB-7']] as const
const secondFixtureVariable = 'SITE_B_SECOND_FIXTURE'
const secondFixtureRegistration = '5210:5211:66404:66405:66406'

it('offers only the registered second pair for its active sprint but cannot lock its excluded issue', async () => {
  const boards = ['181', '180'].map(id => ({ id, name: 'Fixture board ' + id, type: 'scrum' }))
  siteBFixture({
    '/rest/agile/1.0/board': { body: { startAt: 0, isLast: true, values: boards } },
  }, secondSelection, { issueIdentities: secondFixtureIssues, doneKeys: ['SXB-7'] })
  vi.mocked(kvs.set).mockClear()
  vi.stubEnv(secondFixtureVariable, secondFixtureRegistration)
  try {
    expect(await callSiteBPreview('listChoices', { boardIds: secondSelection.boardIds })).toMatchObject({
      state: 'ready', activeSprints: [{ id: '5210' }], futureSprints: [],
    })
    expect(await callSiteBPreview('listChoices', {
      boardIds: secondSelection.boardIds, activeSprintId: secondSelection.activeSprintId,
    })).toMatchObject({ state: 'ready', futureSprints: [{ id: '5211' }] })
    const reviewed = await callSiteBPreview('review', secondSelection) as ReviewReply
    expect(reviewed).toMatchObject({ state: 'incomplete', partial: { changedIds: [], unresolvedIds: ['66405'] } })
    expect(await callSiteBPreview('lock', { selection: secondSelection, reviewedHash: '0'.repeat(64) }))
      .toEqual({ state: 'incomplete', reasons: ['unresolved-issues'] })
    expect(kvs.set).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllEnvs()
  }
})

it.each([
  ['denied board configuration', { [mobilePath + '/configuration']: { status: 404 } }, secondFixtureIssues,
    { state: 'incomplete', reasons: ['route-denied'] }, { state: 'incomplete', reasons: ['route-denied'] }],
  ['HTTP 200 empty Mobile intersection', {
    ['/rest/software/1.0/board/181/sprint/5210/issue']: { body: { isLast: true, issues: [] } },
  }, secondFixtureIssues, { state: 'incomplete', reasons: ['membership-unverified'] },
    { state: 'incomplete', reasons: ['membership-unverified'] }],
  ['unexpected sprint member', {}, [[66404, 'SXB-5'], [66407, 'SXB-8'], [66406, 'SXB-7']],
    { state: 'incomplete', reasons: ['fixture-membership-mismatch'] }, { state: 'incomplete', reasons: ['unresolved-issues'] }],
] as const)('withholds all second-fixture preview details for %s',
  async (_label, overrides, issueIdentities, expectedReview, expectedLock) => {
    vi.mocked(kvs.set).mockClear()
    vi.stubEnv(secondFixtureVariable, secondFixtureRegistration)
    try {
      siteBFixture({}, secondSelection, { issueIdentities: secondFixtureIssues, doneKeys: ['SXB-7'] })
      const reviewed = await callSiteBPreview('review', secondSelection) as ReviewReply
      expect(reviewed).toMatchObject({ state: 'incomplete', partial: { unresolvedIds: ['66405'] } })

      siteBFixture(overrides, secondSelection, { issueIdentities, doneKeys: ['SXB-7'] })
      expect(await callSiteBPreview('review', secondSelection)).toEqual(expectedReview)
      expect(await callSiteBPreview('lock', { selection: secondSelection, reviewedHash: '0'.repeat(64) }))
        .toEqual(expectedLock)
      expect(kvs.set).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllEnvs()
    }
  },
)

it.each([undefined, '5210:5209:66404:66405:66406', '5210:5211:66404:66404:66406'])(
  'refuses the second fixture without valid server registration (%s)',
  async (registration) => {
    vi.stubEnv(secondFixtureVariable, registration)
    requestJira.mockClear()
    try {
      expect(await callSiteBPreview('review', { ...secondSelection, nativeDialogsConfirmed: true })).toEqual({
        state: 'incomplete', reasons: ['destination-unverified'],
      })
      expect(requestJira).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllEnvs()
    }
  },
)
