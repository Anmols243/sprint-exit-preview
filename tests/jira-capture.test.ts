import { NeedsAuthenticationError } from '@forge/api'
import { expect, it, vi } from 'vitest'
import { handler } from '../src/index'
import { handler as validationHandler } from '../src/site-b-validation'
import { capturePreview, listChoices } from '../src/jira/capture'
import { jiraGetAsCaller } from '../src/jira/transport'
import { jira, selection, trustedEvidence } from './fixtures/shared-sprint'

const requestJira = vi.hoisted(() => vi.fn())
vi.mock(import('@forge/api'), async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, default: { ...actual.default, asUser: () => ({ requestJira }) } }
})

it.each([
  ['page-two-403', { state: 'incomplete', reasons: ['route-denied'] }],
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
  ['team-managed', { state: 'incomplete', reasons: ['board-scope-unverified'] }],
  ['missing-project-style', { state: 'incomplete', reasons: ['board-scope-unverified'] }],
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
    routes: expect.arrayContaining([
      { path: '/rest/agile/1.0/board/22', status: 404, outcome: 'denied' },
    ]),
  })
  expect(JSON.stringify(report)).not.toContain('TEAM-')
})
