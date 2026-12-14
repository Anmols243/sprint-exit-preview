import { expect, test, vi } from 'vitest'
import { makeSnapshotService, fingerprint, review, type Snapshot } from '../src/previews/snapshots'
import * as resolvers from '../src/index'
import api from '@forge/api'
import { kvs } from '@forge/kvs'
import { predict } from '../src/preview/predict'
import type { Capture } from '../src/preview/types'
import { jiraGetAsCaller, type JiraGet } from '../src/jira/transport'
import { legacyPrediction, fullCapture, fixtureCapture, jira, selection, trustedEvidence } from './fixtures/shared-sprint'

vi.mock('@forge/kvs', () => ({ kvs: { get: vi.fn(), set: vi.fn() } }))

const savedAt = '2026-11-27T00:30:00.000Z'
const reorderedAndRenamedCapture: Capture = {
  ...fixtureCapture,
  capturedAt: savedAt,
  issues: [...fixtureCapture.issues].reverse().map(issue => ({ ...issue, key: 'RENAMED-' + issue.id, statusName: 'Renamed status' })),
  boards: [
    { ...fixtureCapture.boards[0], label: 'Renamed board', columns: [['2', '1'], ['3']], memberIds: ['10003', '10001'] },
    fixtureCapture.boards[1],
  ],
}
const changedMembershipCapture: Capture = {
  ...fixtureCapture,
  boards: [{ ...fixtureCapture.boards[0], memberIds: ['10001'] }, fixtureCapture.boards[1]],
}
const changedMappingCapture: Capture = {
  ...fixtureCapture,
  boards: [{ ...fixtureCapture.boards[0], columns: [['3'], ['1', '2']] }, fixtureCapture.boards[1]],
}
const sameNameDifferentSprintIdCapture: Capture = {
  ...fixtureCapture,
  selection: { ...selection, destinationSprintId: '109' },
}

function setup(caseName: string, override?: JiraGet) {
  const reviewedHash = fingerprint(fullCapture)
  const snapshot: Snapshot = {
    id: 'preview-1', owner: 'owner-1', savedAt, inputHash: fingerprint(fixtureCapture),
    capture: fixtureCapture, prediction: legacyPrediction, maxVisibleIssues: 200,
  }
  const repo = { get: vi.fn(async (_key: string) => snapshot), put: vi.fn(async (_key: string, _value: Snapshot) => {}) }
  const fixtureGet = jira('all-members')
  const get: JiraGet = override ?? (async (path, query) => {
    if (path === '/rest/api/3/search/jql' && caseName === 'saved-issue-no-longer-visible') {
      return { status: 200, body: { issues: [{ id: '10001', key: 'TEAM-10001' }, { id: '10002', key: 'TEAM-10002' }], isLast: true } }
    }
    const response = await fixtureGet(path, query)
    if (caseName === 'status-changed-before-lock' && path.endsWith('/sprint/107/issue')) {
      const page = response.body as { issues: { id: string; fields: Record<string, unknown> }[] }
      return {
        ...response,
        body: {
          ...page,
          issues: page.issues.map(issue => issue.id === '10001'
            ? { ...issue, fields: { ...issue.fields, status: { id: '2', name: 'Status 2' } } }
            : issue),
        },
      }
    }
    return response
  })
  const service = makeSnapshotService({ get, repo, now: () => savedAt, newId: () => 'preview-2', evidence: trustedEvidence() })
  return { service, repo, selection, reviewedHash, snapshot }
}

test('ignores labels and ordering while tracking membership and mappings', () => {
  expect(fingerprint(reorderedAndRenamedCapture)).toBe(fingerprint(fixtureCapture))
  expect(fingerprint(changedMembershipCapture)).not.toBe(fingerprint(fixtureCapture))
  expect(fingerprint(changedMappingCapture)).not.toBe(fingerprint(fixtureCapture))
  expect(fingerprint(sameNameDifferentSprintIdCapture)).not.toBe(fingerprint(fixtureCapture))
})
test('skips the save if relevant inputs changed after review', async () => {
  const { service, repo, selection, reviewedHash } = setup('status-changed-before-lock')
  expect(await service.lock('owner-1', selection, reviewedHash))
    .toEqual({ state: 'stale', reason: 'inputs-changed' })
  expect(repo.put).not.toHaveBeenCalled()
})
test('withholds old keys and counts after visibility changes', async () => {
  const { service } = setup('saved-issue-no-longer-visible')
  expect(await service.open('owner-1', 'preview-1')).toEqual({ state: 'unavailable', reason: 'access' })
  expect(await service.open('other-account', 'preview-1')).toEqual({ state: 'unavailable', reason: 'access' })
})


const searchPath = '/rest/api/3/search/jql'
const visibleIssues = [
  { id: '10001', key: 'CURRENT-10001' }, { id: '10002', key: 'CURRENT-10002' }, { id: '10003', key: 'CURRENT-10003' },
]
const ok = (body: unknown) => ({ status: 200, body })
const denied = { status: 403, body: { issue: 'PRIVATE-1', total: 3 } }
const unavailable = { state: 'unavailable', reason: 'access' }
const requestFailed = { state: 'unavailable', reason: 'request-failed' }

function reopening({ closed = false, denyPath = '', scenario }: { closed?: boolean, denyPath?: string, scenario?: string } = {}) {
  const fallback = jira(scenario)
  const get = vi.fn<JiraGet>(async (path, query) => {
    if (path === denyPath) return denied
    if (path === searchPath) return ok({ issues: visibleIssues, isLast: true })
    if (path === '/rest/agile/1.0/board/21') return ok({ id: 21, name: 'Current Mobile', type: 'scrum' })
    if (closed && path === '/rest/agile/1.0/sprint/107') {
      return ok({ id: 107, name: 'Shared Sprint', state: 'closed', originBoardId: 22 })
    }
    return fallback(path, query)
  })
  return { get, ...setup('default', get) }
}

test.each([
  '/rest/agile/1.0/board/21',
  '/rest/agile/1.0/board/22',
  '/rest/agile/1.0/board/22/configuration',
  '/rest/api/3/filter/41',
  '/rest/api/3/filter/42',
  '/rest/agile/1.0/sprint/107',
  '/rest/agile/1.0/sprint/108',
])('withholds a closed preview if %s is denied', async denyPath => {
  const { service } = reopening({ closed: true, denyPath })
  expect(await service.open('owner-1', 'preview-1')).toEqual(unavailable)
})

test('reads every page of an ID-scoped search and refreshes only the display fields of a closed snapshot', async () => {
  const { get } = reopening({ closed: true })
  const searches: Array<Readonly<Record<string, string>> | undefined> = []
  const { service, snapshot } = setup('default', async (path, query) => {
    if (path !== searchPath) return get(path, query)
    searches.push(query)
    return query?.nextPageToken === 'opaque next+/='
      ? ok({ issues: [visibleIssues[2]], isLast: true })
      : ok({ issues: visibleIssues.slice(0, 2), isLast: false, nextPageToken: 'opaque next+/=' })
  })
  const opened = await service.open('owner-1', 'preview-1')
  expect(opened.state).toBe('closed')
  if (opened.state !== 'closed') throw new Error('Expected a closed preview')
  expect(opened.snapshot.capture.boards.map(board => board.label)).toEqual(['Current Mobile', 'All Engineering'])
  expect(opened.snapshot.prediction.rows.map(row => row.issue.key)).toEqual(
    ['CURRENT-10001', 'CURRENT-10002', 'CURRENT-10003'],
  )
  expect(opened.snapshot.prediction.rows[1].decisions.map(decision => decision.outcome)).toEqual(['backlog', 'destination'])
  expect(opened.snapshot.prediction.changedIds).toEqual(['10002'])
  expect(snapshot.prediction.rows[1].issue.key).toBe('TEAM-10002')
  expect(searches).toEqual([
    { jql: 'id in (10001,10002,10003)', fields: 'key', maxResults: '50', failFast: 'true', reconcileIssues: '10001,10002,10003' },
    { jql: 'id in (10001,10002,10003)', fields: 'key', maxResults: '50', failFast: 'true', reconcileIssues: '10001,10002,10003', nextPageToken: 'opaque next+/=' },
  ])
  expect(get.mock.calls.some(([path]) => path.endsWith('/sprint/107/issue'))).toBe(false)
})

test.each([
  ['truncation warnings', ok({ issues: visibleIssues, isLast: true, warnings: [{ code: 'truncated' }] })],
  ['warning messages', ok({ issues: visibleIssues, isLast: true, warningMessages: ['PRIVATE-1'] })],
  ['out-of-scope ID', ok({ issues: [...visibleIssues, { id: '10004', key: 'PRIVATE-1' }], isLast: true })],
  ['duplicate ID', ok({ issues: [...visibleIssues, visibleIssues[0]], isLast: true })],
  ['missing current key', ok({ issues: [visibleIssues[0], visibleIssues[1], { id: '10003' }], isLast: true })],
  ['missing completion evidence', ok({ issues: visibleIssues })],
  ['contradictory null cursor', ok({ issues: visibleIssues, isLast: false, nextPageToken: null })],
  ['contradictory terminal marker', ok({ issues: visibleIssues, isLast: true, nextPageToken: 'next' })],
])('returns a generic response when search has %s', async (_problem, searchResponse) => {
  const { get } = reopening({ closed: true })
  const { service } = setup('default', (path, query) =>
    path === searchPath ? Promise.resolve(searchResponse) : get(path, query))
  expect(await service.open('owner-1', 'preview-1')).toEqual(requestFailed)
})

test('withholds a preview if Jira fails after reporting every saved ID on a nonterminal page', async () => {
  const { get } = reopening({ closed: true })
  const { service } = setup('default', async (path, query) => {
    if (path !== searchPath) return get(path, query)
    return query?.nextPageToken
      ? { status: 500, body: { issue: 'PRIVATE-1', total: 3 } }
      : ok({ issues: visibleIssues, isLast: false, nextPageToken: 'next' })
  })
  expect(await service.open('owner-1', 'preview-1')).toEqual(requestFailed)
})

test('does not send saved issue IDs to Jira when the owner or stored issue ID is invalid', async () => {
  const { get, service, repo, snapshot } = reopening({ closed: true })
  expect(await service.open('someone-else', 'preview-1')).toEqual(unavailable)
  expect(get).not.toHaveBeenCalled()
  repo.get.mockResolvedValueOnce({
    ...snapshot,
    capture: { ...snapshot.capture, issues: [{ ...snapshot.capture.issues[0], id: '1) OR project = SECRET' }] },
  })
  expect(await service.open('owner-1', 'preview-1')).toEqual(requestFailed)
  expect(get).not.toHaveBeenCalled()
})

test('does not present a legacy off-board prediction as fresh for an active sprint', async () => {
  const { service } = reopening()
  expect(await service.open('owner-1', 'preview-1')).toEqual({ state: 'incomplete', reasons: ['unresolved-issues'] })
})

test('only returns an active snapshot when the current capture matches the locked hash', async () => {
  const { get, service, repo, snapshot } = reopening({ scenario: 'all-members' })
  repo.get.mockResolvedValueOnce({ ...snapshot, capture: fullCapture, inputHash: fingerprint(fullCapture), prediction: predict(fullCapture) })
  expect(await service.open('owner-1', 'preview-1')).toMatchObject({ state: 'fresh' })
  expect(get.mock.calls.some(([path]) => path.endsWith('/sprint/107/issue'))).toBe(true)
  const changed = reopening({ scenario: 'outside-both-boards' })
  expect(await changed.service.open('owner-1', 'preview-1')).toEqual({ state: 'stale', reason: 'inputs-changed' })
})

test('accepts exactly 240 KiB and rejects one extra UTF-8 byte before writing', async () => {
  let suffix = ''
  const { get } = reopening({ scenario: 'all-members' })
  const { service, repo, reviewedHash } = setup('default', async (path, query) => {
    const response = await get(path, query)
    if (path !== '/rest/agile/1.0/board/21') return response
    return ok({ ...response.body as object, name: 'Current Mobile' + suffix })
  })
  expect(await service.lock('owner-1', selection, reviewedHash)).toEqual({ state: 'locked', id: 'preview-2', savedAt })
  const baseline = Buffer.byteLength(JSON.stringify(repo.put.mock.calls[0][1]), 'utf8')
  const addedBytes = 245_760 - baseline
  suffix = '東'.repeat(Math.floor(addedBytes / 3)) + 'a'.repeat(addedBytes % 3)
  repo.put.mockClear()
  expect(await service.lock('owner-1', selection, reviewedHash)).toEqual({ state: 'locked', id: 'preview-2', savedAt })
  expect(Buffer.byteLength(JSON.stringify(repo.put.mock.calls[0][1]), 'utf8')).toBe(245_760)

  suffix += 'a'
  repo.put.mockClear()
  expect(await service.lock('owner-1', selection, reviewedHash)).toEqual({ state: 'incomplete', reasons: ['snapshot-size-limit'] })
  expect(repo.put).not.toHaveBeenCalled()
})

test('never locks unresolved rows or a destination without trusted evidence', async () => {
  const get = jira('issue-type-hierarchy')
  const { service, repo, reviewedHash } = setup('default', get)
  expect(await service.lock('owner-1', selection, reviewedHash)).toEqual({ state: 'incomplete', reasons: ['unresolved-issues'] })
  expect(repo.put).not.toHaveBeenCalled()
  expect(await review(get, selection)).toEqual({ state: 'incomplete', reasons: ['destination-unverified'] })
})

function invoke(handler: typeof resolvers.handler, functionKey: string, payload: unknown, accountId?: string) {
  return handler(
    { call: { functionKey, payload }, context: { accountId: 'untrusted-browser-account' } },
    accountId ? { principal: { accountId } } : {},
  )
}

test('only accepts validated ID and hash fields and reads owner from trusted Forge request context', async () => {
  const { get } = reopening({ scenario: 'all-members' })
  const handler = resolvers.makeHandler({ get, now: () => savedAt, newId: () => 'preview-2', evidence: trustedEvidence() })
  const reviewedHash = fingerprint(fullCapture)
  vi.mocked(kvs.set).mockResolvedValue(undefined)
  vi.mocked(kvs.set).mockClear()
  vi.mocked(kvs.get).mockClear()
  expect(await invoke(handler, 'lock', { selection, reviewedHash, owner: 'forged-owner' })).toEqual(unavailable)
  expect(await invoke(handler, 'lock', { selection, reviewedHash: 'untrusted' }, 'owner-1')).toEqual({ state: 'incomplete', reasons: ['invalid-request'] })
  expect(await invoke(handler, 'review', { ...selection, boardIds: ['21', '21'] }, 'owner-1')).toEqual({ state: 'incomplete', reasons: ['invalid-request'] })
  expect(await invoke(handler, 'open', { id: 'path/other-owner' }, 'owner-1')).toEqual({ state: 'incomplete', reasons: ['invalid-request'] })
  expect(get).not.toHaveBeenCalled()
  expect(kvs.get).not.toHaveBeenCalled()
  expect(kvs.set).not.toHaveBeenCalled()

  expect(await invoke(handler, 'lock', {
    selection: { ...selection, project: 'PRIVATE-1' }, reviewedHash, owner: 'forged-owner', capture: { issues: ['FORGED-1'] },
  }, 'owner-1')).toEqual({ state: 'locked', id: 'preview-2', savedAt })
  expect(kvs.set).toHaveBeenCalledExactlyOnceWith(
    expect.stringMatching(/^preview:[a-f0-9]{64}:preview-2$/),
    expect.objectContaining({ owner: 'owner-1', capture: expect.objectContaining({ selection }) }),
    { keyPolicy: 'FAIL_IF_EXISTS' },
  )
  const stored = vi.mocked(kvs.set).mock.calls[0][1]
  expect(JSON.stringify(stored)).not.toMatch(/forged-owner|FORGED-1|PRIVATE-1/)
})

test('resolver sends only render fields for ready, validated partial, and reauthorized closed results', async () => {
  const { get, repo } = reopening({ closed: true })
  const deps = { repo, now: () => savedAt, newId: () => 'preview-2', evidence: trustedEvidence() }
  const handler = resolvers.makeHandler({ ...deps, get })
  const closed = await invoke(handler, 'open', { id: 'preview-1' }, 'owner-1')
  expect(closed).toEqual({
    state: 'closed', id: 'preview-1', savedAt, selection, boardLabels: ['Current Mobile', 'All Engineering'],
    prediction: expect.objectContaining({
      changedIds: ['10002'],
      rows: expect.arrayContaining([expect.objectContaining({ issue: expect.objectContaining({ key: 'CURRENT-10001' }) })]),
    }),
  })
  expect(JSON.stringify(closed)).not.toMatch(/"capture"|"owner"|"filterId"|"memberIds"|"inputHash"|TEAM-10001/)

  const ready = resolvers.makeHandler({ ...deps, get: jira('all-members') })
  expect(await invoke(ready, 'review', selection, 'owner-1')).toEqual({
    state: 'ready', selection, boardLabels: ['Mobile', 'All Engineering'], prediction: predict(fullCapture),
    reviewedHash: fingerprint(fullCapture),
  })

  const partial = resolvers.makeHandler({ ...deps, get: jira('issue-type-hierarchy') })
  expect(await invoke(partial, 'review', selection, 'owner-1')).toEqual({
    state: 'incomplete', reasons: ['unresolved-issues'],
    partial: {
      rows: expect.arrayContaining([expect.objectContaining({ issue: expect.objectContaining({ key: 'TEAM-10002', kind: 'unsupported' }) })]),
      changedIds: [], unresolvedIds: ['10002', '10003'],
    },
  })
})

test('resolver returns a generic reply when a saved issue is no longer visible', async () => {
  const { get, repo } = reopening({ closed: true, denyPath: searchPath })
  const handler = resolvers.makeHandler({ get, repo, now: () => savedAt, newId: () => 'preview-2' })
  expect(await invoke(handler, 'open', { id: 'preview-1', owner: 'owner-1' }, 'owner-1')).toEqual(unavailable)
})


test('splits large saved previews into searches with at most 50 reconciled issue IDs', async () => {
  const { get } = reopening({ closed: true })
  const capture: Capture = {
    ...fixtureCapture,
    issues: Array.from({ length: 51 }, (_, index) => {
      const id = String(10001 + index)
      return { ...fixtureCapture.issues[0], id, key: 'TEAM-' + id }
    }),
  }
  capture.boards = [
    { ...capture.boards[0], memberIds: capture.issues.map(issue => issue.id) },
    { ...capture.boards[1], memberIds: capture.issues.map(issue => issue.id) },
  ]
  const batches: string[][] = []
  const { service, repo, snapshot } = setup('default', async (path, query) => {
    if (path !== searchPath) return get(path, query)
    const batch = query?.reconcileIssues?.split(',') ?? []
    batches.push(batch)
    return ok({ issues: batch.map(id => ({ id, key: 'CURRENT-' + id })), isLast: true })
  })
  repo.get.mockResolvedValueOnce({ ...snapshot, capture, inputHash: fingerprint(capture), prediction: predict(capture) })

  const opened = await service.open('owner-1', 'preview-1')
  expect(opened.state).toBe('closed')
  expect(batches).toHaveLength(2)
  expect(batches[0]).toHaveLength(50)
  expect(batches[1]).toEqual(['10051'])
  expect(batches.flat()).toHaveLength(new Set(batches.flat()).size)
})

test('passes the read-only enhanced search and each reconcileIssues value through the Forge caller transport', async () => {
  const requestJira = vi.fn().mockResolvedValue(new Response(JSON.stringify({ issues: visibleIssues, isLast: true })))
  const asUser = vi.spyOn(api, 'asUser').mockReturnValue({ requestJira } as ReturnType<typeof api.asUser>)
  try {
    const get = jiraGetAsCaller()
    expect(await get(searchPath, {
      jql: 'id in (10001,10002)', reconcileIssues: '10001,10002', nextPageToken: 'token&evil=true',
      fields: 'key', maxResults: '50', failFast: 'true',
    })).toEqual(ok({ issues: visibleIssues, isLast: true }))
    const [route, options] = requestJira.mock.calls[0]
    const url = new URL(route.value, 'https://example.atlassian.net')
    expect(asUser.mock.calls).toEqual([[]])
    expect(options.method).toBe('GET')
    expect(url.pathname).toBe(searchPath)
    expect(url.searchParams.get('jql')).toBe('id in (10001,10002)')
    expect(url.searchParams.getAll('reconcileIssues')).toEqual(['10001', '10002'])
    expect(url.searchParams.get('nextPageToken')).toBe('token&evil=true')
    expect(url.searchParams.get('failFast')).toBe('true')
    expect(url.searchParams.has('evil')).toBe(false)
  } finally {
    asUser.mockRestore()
  }
})


test('accepts an explicit null cursor as terminal when Jira omits isLast', async () => {
  const { get } = reopening({ closed: true })
  const { service } = setup('default', async (path, query) =>
    path === searchPath ? ok({ issues: visibleIssues, nextPageToken: null }) : get(path, query))
  expect(await service.open('owner-1', 'preview-1')).toMatchObject({ state: 'closed' })
})

test('open times out if KVS never replies and never begins Jira authorization', async () => {
  vi.useFakeTimers()
  try {
    const { service, repo, get } = reopening()
    repo.get.mockImplementationOnce(() => new Promise(() => {}))
    const opened = service.open('owner-1', 'preview-1')
    await vi.advanceTimersByTimeAsync(22_000)
    expect(await Promise.race([opened, Promise.resolve('still pending')])).toEqual(requestFailed)
    expect(get).not.toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
  }
})

test('KVS and Jira authorization share one 22-second open deadline', async () => {
  vi.useFakeTimers()
  try {
    const get = vi.fn<JiraGet>(() => new Promise(() => {}))
    const { service, repo, snapshot } = setup('default', get)
    repo.get.mockImplementationOnce(() => new Promise(resolve => setTimeout(() => resolve(snapshot), 21_000)))
    const opened = service.open('owner-1', 'preview-1')
    await vi.advanceTimersByTimeAsync(21_000)
    expect(get).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(await Promise.race([opened, Promise.resolve('still pending')])).toEqual(requestFailed)
  } finally {
    vi.useRealTimers()
  }
})


test('active recapture proof shares the open deadline', async () => {
  vi.useFakeTimers()
  try {
    const { repo, get, snapshot } = reopening()
    repo.get.mockImplementationOnce(() => new Promise(resolve => setTimeout(() => resolve(snapshot), 21_000)))
    const destinationEligible = vi.fn(() => new Promise<boolean>(() => {}))
    const service = makeSnapshotService({
      get, repo, now: () => savedAt, newId: () => 'preview-2', evidence: { destinationEligible },
    })
    const opened = service.open('owner-1', 'preview-1')
    await vi.advanceTimersByTimeAsync(21_000)
    expect(destinationEligible).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(await Promise.race([opened, Promise.resolve('still pending')])).toEqual(requestFailed)
  } finally {
    vi.useRealTimers()
  }
})
