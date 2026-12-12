import { performance } from 'node:perf_hooks'
import { expect, test } from 'vitest'
import { toPreviewView } from '../src/frontend/preview-view'
import { makePreviewHandlers } from '../src/index'
import { listChoices } from '../src/jira/capture'
import type { JiraGet } from '../src/jira/transport'
import type { Snapshot } from '../src/previews/snapshots'
import { makeVerificationRepo } from '../src/verification/record'
import { jira, selection } from './fixtures/shared-sprint'

const agile = '/rest/agile/1.0'
const software = '/rest/software/1.0'
const sourcePath = software + '/sprint/107/issue'
const mobilePath = software + '/board/21/sprint/107/issue'
const broadPath = software + '/board/22/sprint/107/issue'
const evidence = { destinationFromCallerReads: true } as const
const snapshotLimit = 240 * 1024
const access = { state: 'unavailable', reason: 'access' }
const ok = (body: unknown) => ({ status: 200, body })

function fixture(count = 200, mixed = false) {
  const state = {
    total: count, closed: false, drift: false, boardSuffix: '',
    failPageTwo: undefined as 403 | 500 | undefined,
  }
  const catalog = [
    { id: 21, name: 'Mobile', type: 'scrum' },
    { id: 22, name: 'All Engineering', type: 'scrum' },
    ...Array.from({ length: 41 }, (_, index) => ({ id: 300 + index, name: 'Extra board ' + index, type: 'scrum' })),
  ]
  const fallback = jira()
  const reads: { path: string; cursor?: string }[] = []
  const snapshots = new Map<string, Snapshot>()
  const writeLocks = new Map<string, unknown>()
  type Slot = Parameters<Parameters<typeof makeVerificationRepo>[0]['insert']>[1]
  const observations = new Map<string, Slot>()
  // Full pages on the broad board and sprint; Mobile has three full pages at the limit.
  const issues = Array.from({ length: Math.max(202, count) }, (_, index) => ({
    id: String(10001 + index), key: 'TEAM-' + (10001 + index), index,
  }))
  const sprint = { id: 107, name: 'Shared Sprint', state: 'active', originBoardId: 22 }
  const destination = { id: 108, name: 'Next Sprint', state: 'future', originBoardId: 22 }
  const get: JiraGet = async (path, query) => {
    reads.push({ path, cursor: query?.nextPageToken })
    if (path === agile + '/board') return ok({ values: catalog, startAt: 0, isLast: true })
    if (path === agile + '/board/21') return ok({ ...catalog[0], name: catalog[0].name + state.boardSuffix })
    if (/^\/rest\/agile\/1.0\/board\/\d+\/project\/full$/.test(path)) {
      return ok([{ id: '30', key: 'TEAM', projectTypeKey: 'software' }])
    }
    if (path === '/rest/api/3/project/30') {
      return ok({ id: '30', key: 'TEAM', projectTypeKey: 'software', style: 'classic' })
    }
    if (path === '/rest/api/3/filter/42') return ok({ id: '42', jql: 'project = 30' })
    if (path === agile + '/sprint/107') return ok({ ...sprint, state: state.closed ? 'closed' : 'active' })

    const members = issues.slice(0, state.total)
    const scoped = query?.reconcileIssues ? new Set(query.reconcileIssues.split(',')) : undefined
    const eligible = scoped ? members.filter(issue => scoped.has(issue.id)) : members
    const status = (index: number) => mixed && index === 3 ? '999'
      : index === 0 && state.drift ? '2' : index < 150 && index % 3 === 2 ? '3' : '1'
    const page = (rows: readonly unknown[]) => {
      expect(query?.maxResults).toBe('50')
      const start = Number(query?.nextPageToken ?? 0)
      expect(start % 50).toBe(0)
      const next = start + 50
      return ok({ issues: rows.slice(start, next), isLast: next >= rows.length,
        ...(next < rows.length ? { nextPageToken: String(next) } : {}) })
    }

    if (path === '/rest/api/3/search/jql') return page(eligible.map(({ id, key }) => ({ id, key })))
    if (path === software + '/sprint/108/issue') {
      return page(eligible.filter(({ index }) => index < 150 && status(index) !== '3').map(({ id }) => ({ id })))
    }
    if (path === software + '/board/21/backlog') return page([])
    if (path === software + '/board/22/backlog') {
      return page(eligible.filter(({ index }) => index >= 150).map(({ id }) => ({ id })))
    }
    if ([sourcePath, mobilePath, broadPath].includes(path)) {
      if (path === sourcePath && query?.nextPageToken === '50' && state.failPageTwo) {
        return { status: state.failPageTwo, body: { issue: 'RESTRICTED-1' } }
      }
      return page(eligible.filter(({ index }) => path !== mobilePath || index < 150).map(({ id, key, index }) => ({
        id, key, fields: {
          project: { id: '30' }, status: { id: status(index), name: 'Status ' + status(index) },
          issuetype: { id: '50', subtask: mixed && index === 1 },
          subtasks: mixed && index === 0 ? [{ id: '10002' }] : [],
          sprint: !state.closed ? sprint : index < 150 && status(index) !== '3' ? destination : null,
        },
      })))
    }
    return fallback(path, query)
  }
  let nextId = 0
  const handlers = makePreviewHandlers({
    get, evidence, verificationGet: get, now: () => '2026-12-07T00:00:00.000Z',
    newId: () => String(++nextId).padStart(6, '0'),
    repo: {
      get: async key => snapshots.get(key),
      put: async (key, snapshot) => {
        if (snapshots.has(key)) throw new Error('Snapshot already exists')
        snapshots.set(key, structuredClone(snapshot))
      },
    },
    deletionStore: {
      get: async key => writeLocks.get(key),
      insert: async (key, value) => { if (writeLocks.has(key)) throw Error('Write in progress'); writeLocks.set(key, value) },
      delete: async key => { writeLocks.delete(key) },
    },
    verificationRepo: makeVerificationRepo({
      get: async key => observations.get(key),
      insert: async (key, slot) => {
        if (observations.has(key)) throw new Error('Observation already exists')
        observations.set(key, structuredClone(slot))
      },
    }),
  })
  const request = (payload: unknown, accountId = 'stress-owner') =>
    ({ payload, context: { accountId } }) as Parameters<typeof handlers.review>[0]
  let startedAt = performance.now()
  return {
    state, reads, snapshots, observations, get,
    start() { reads.length = 0; startedAt = performance.now() },
    report(label: string, extra = {}) {
      console.info(JSON.stringify({ case: label, mockJiraReads: reads.length,
        milliseconds: Number((performance.now() - startedAt).toFixed(2)), ...extra }))
    },
    review: () => handlers.review(request(selection)),
    lock: (reviewedHash: string) => handlers.lock(request({ selection, reviewedHash })),
    open: (id: string, owner?: string) => handlers.open(request({ id }, owner)),
    verify: (previewId: string) => handlers.recordVerification(request({ previewId, boardId: '21' })),
  }
}

function readyHash(reviewed: Awaited<ReturnType<ReturnType<typeof fixture>['review']>>) {
  if (reviewed.state !== 'ready') throw new Error('Expected Ready: ' + JSON.stringify(reviewed))
  return reviewed.reviewedHash
}

test('reads every issue page at 200 and surfaces unsupported and unmapped rows', async () => {
  const run = fixture(200, true)
  const result = await run.review()
  const view = toPreviewView(result)
  expect(result).toMatchObject({ state: 'incomplete', reasons: ['unresolved-issues'] })
  expect(view.allRows.map(row => row.issue.id)).toEqual(Array.from({ length: 200 }, (_, index) => String(10001 + index)))
  expect(view.allRows.slice(0, 4).map(row => row.decisions[0].reason))
    .toEqual(['unsupported-issue', 'unsupported-issue', 'member-final-column', 'unmapped-status'])
  expect(view.changedRows).toHaveLength(50)
  expect(view.canLock).toBe(false)
  for (const [path, cursors] of [
    [sourcePath, [undefined, '50', '100', '150']],
    [mobilePath, [undefined, '50', '100']],
    [broadPath, [undefined, '50', '100', '150']],
  ] as const) {
    expect(run.reads.filter(read => read.path === path).map(read => read.cursor)).toEqual(cursors)
  }
  run.report('200 mixed issues', { issuePages: 11 })
})

test.each([201, 202])('refuses %i issues without silently truncating or saving', async count => {
  const run = fixture(count)
  const expected = { state: 'incomplete', reasons: ['issue-limit'] }
  const reply = await run.review()
  expect(reply).toEqual(expected)
  expect(toPreviewView(reply)).toMatchObject({ allRows: [], changedRows: [], canLock: false })
  expect(await run.lock('a'.repeat(64))).toEqual(expected)
  expect(run.snapshots.size).toBe(0)
  expect(run.reads.filter(read => read.path === sourcePath && read.cursor === '200')).toHaveLength(2)
  run.report(count + ' issues', { operations: 2 })
})

test('discovers 43 boards and verifies the destination using only the selected pair', async () => {
  const run = fixture()
  const catalog = await listChoices(run.get, {}, evidence)
  expect(catalog).toMatchObject({ state: 'ready' })
  if (catalog.state !== 'ready') throw new Error('Catalog unavailable')
  expect(catalog.boards).toHaveLength(43)
  expect(run.reads.length).toBeLessThanOrEqual(100)
  run.report('43-board discovery')

  run.start()
  expect(await listChoices(run.get, selection, evidence)).toMatchObject({
    state: 'ready', futureSprints: [{ id: '108', label: 'Next Sprint' }],
  })
  expect(run.reads.length).toBeLessThanOrEqual(100)
  expect(run.reads.filter(({ path }) => path.endsWith('/project/full')).map(({ path }) => path))
    .toEqual(expect.arrayContaining([agile + '/board/21/project/full', agile + '/board/22/project/full']))
  expect(run.reads.some(({ path }) => /\/board\/3\d\d\//.test(path))).toBe(false)
  run.report('43-board selected destination')
})

test('repeats Review, Lock, reopen and two verification reads with mid-cycle drift', async () => {
  const run = fixture()
  const cycles = 8
  for (let cycle = 0; cycle < cycles; cycle++) {
    run.state.closed = false
    run.state.drift = false
    const initial = readyHash(await run.review())
    run.state.drift = true
    expect(await run.lock(initial)).toEqual({ state: 'stale', reason: 'inputs-changed' })
    expect(run.snapshots.size).toBe(cycle)
    const locked = await run.lock(readyHash(await run.review()))
    if (locked.state !== 'locked') throw new Error('Expected locked preview: ' + JSON.stringify(locked))
    expect(await run.open(locked.id)).toMatchObject({ state: 'fresh' })
    expect(await run.verify(locked.id)).toEqual({ state: 'incomplete', reasons: ['verification-sprint-open'] })
    // Simulate Jira state only within the fixture.
    run.state.closed = true
    expect(await run.open(locked.id)).toMatchObject({ state: 'closed' })
    const clean = { missingIds: [], unexpectedIds: [], changed: [] }
    expect(await run.verify(locked.id)).toMatchObject({ result: { ...clean, state: 'pending' } })
    expect(await run.verify(locked.id)).toMatchObject({ result: { ...clean, state: 'match' } })
    expect(await run.open(locked.id)).toMatchObject({ verification: [{ latest: { result: { state: 'match' } } }] })
  }
  expect(run.snapshots.size).toBe(cycles)
  expect(run.observations.size).toBeGreaterThan(cycles)
  run.report('repeated lifecycle', { cycles, operations: cycles * 10 })
})

test('isolates overlapping locks and reopen-by-ID operations', async () => {
  const run = fixture()
  const hash = readyHash(await run.review())
  const first = await run.lock(hash)
  if (first.state !== 'locked') throw new Error('Expected a baseline preview')
  const concurrency = 12
  run.start()
  const batch = await Promise.all(Array.from({ length: concurrency }, () =>
    Promise.all([run.lock(hash), run.open(first.id), run.open(first.id, 'different-owner')])))
  const ids = batch.map(([locked, reopened, denied]) => {
    expect(reopened).toMatchObject({ state: 'fresh', id: first.id })
    expect(denied).toEqual(access)
    if (locked.state !== 'locked') throw new Error('Overlapping lock: ' + JSON.stringify(locked))
    return locked.id
  })
  expect(new Set([first.id, ...ids]).size).toBe(concurrency + 1)
  expect(run.snapshots.size).toBe(concurrency + 1)
  const reopened = await Promise.all(ids.map(id => run.open(id)))
  expect(reopened.map(reply => reply.state === 'fresh' ? reply.id : reply.state)).toEqual(ids)
  run.report('overlapping lock and reopen', { operations: concurrency * 4 })
})

test('writes a 200-issue snapshot at exactly 240 KiB and rejects one more UTF-8 byte', async () => {
  const run = fixture()
  const hash = readyHash(await run.review())
  expect(await run.lock(hash)).toMatchObject({ state: 'locked' })
  const serializedBytes = () => Buffer.byteLength(JSON.stringify([...run.snapshots.values()].at(-1)), 'utf8')
  const baselineBytes = serializedBytes()
  const padding = snapshotLimit - baselineBytes
  expect(padding).toBeGreaterThan(0)
  run.state.boardSuffix = '\u6771'.repeat(Math.floor(padding / 3)) + 'a'.repeat(padding % 3)
  run.start()
  expect(await run.lock(hash)).toMatchObject({ state: 'locked' })
  expect(serializedBytes()).toBe(snapshotLimit)
  run.state.boardSuffix += 'a'
  expect(await run.lock(hash)).toEqual({ state: 'incomplete', reasons: ['snapshot-size-limit'] })
  expect(run.snapshots.size).toBe(2)
  run.report('snapshot size guard', { baselineBytes, acceptedBytes: snapshotLimit, rejectedBytes: snapshotLimit + 1 })
})

test.each([
  [403, access],
  [500, { state: 'incomplete', reasons: ['page-failed'] }],
] as const)('fails closed on page-two HTTP %i during concurrent review and lock', async (status, expected) => {
  const run = fixture()
  const validHash = readyHash(await run.review())
  const concurrency = 12
  run.state.failPageTwo = status
  run.start()
  const replies = await Promise.all(Array.from({ length: concurrency }, () =>
    Promise.all([run.review(), run.lock(validHash)])))
  for (const [reviewed, locked] of replies) {
    expect(reviewed).toEqual(expected)
    expect(toPreviewView(reviewed)).toEqual({ state: expected.state, allRows: [], changedRows: [], canLock: false })
    expect(locked).toEqual(expected)
  }
  const sourceReads = run.reads.filter(({ path }) => path === sourcePath)
  expect(sourceReads).toHaveLength(concurrency * 4)
  expect(sourceReads.filter(({ cursor }) => cursor === '50')).toHaveLength(concurrency * 2)
  expect(run.snapshots.size).toBe(0)
  run.report('page-two ' + status, { operations: concurrency * 2 })
})
