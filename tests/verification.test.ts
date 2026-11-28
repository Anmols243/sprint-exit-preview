import { expect, test, vi } from 'vitest'
import api from '@forge/api'
import type { JiraGet } from '../src/jira/transport'
import { predict } from '../src/preview/predict'
import { fingerprint, type Snapshot } from '../src/previews/snapshots'
import { compareOutcomes, type CloseEvidence } from '../src/verification/compare'
import { jiraVerificationGet, makeVerificationRepo, makeVerificationService, type VerificationObservation } from '../src/verification/record'
import { fixtureCapture, jira } from './fixtures/shared-sprint'

const snapshot: Snapshot = {
  id: 'preview-1', owner: 'owner-1', savedAt: fixtureCapture.capturedAt,
  inputHash: fingerprint(fixtureCapture), capture: fixtureCapture,
  prediction: predict(fixtureCapture), maxVisibleIssues: 200,
}

const stableEvidence: CloseEvidence = {
  currentDestinationIds: ['10001'], backlogIds: ['10002'], completedIds: ['10003'],
  observedAt: '2026-11-27T01:00:00.000Z', stable: true,
  references: ['Jira destination sprint', 'Jira backlog', 'Jira completion evidence'],
}

test('requires positive completion evidence even for an issue in sprint history', () => {
  const evidence = { ...stableEvidence, completedIds: [], stable: false }
  expect(compareOutcomes(snapshot, '21', evidence)).toMatchObject({
    state: 'pending', missingIds: ['10003'],
  })
})
test('matches exact sets and retains settled outcome disagreements', () => {
  expect(compareOutcomes(snapshot, '21', stableEvidence)).toMatchObject({ state: 'match' })
  const evidence = { ...stableEvidence, currentDestinationIds: ['10001', '10002'], backlogIds: [] }
  expect(compareOutcomes(snapshot, '21', evidence)).toMatchObject({
    state: 'mismatch',
    changed: [{ issueId: '10002', expected: 'backlog', observed: 'destination' }],
  })
})
test('keeps contradictory observations pending', () => {
  const evidence = { ...stableEvidence, currentDestinationIds: ['10001', '10002'] }
  expect(compareOutcomes(snapshot, '21', evidence).state).toEqual('pending')
})
test('reports a settled extra issue attributable to this close', () => {
  const evidence = { ...stableEvidence, backlogIds: ['10002', '10004'] }
  expect(compareOutcomes(snapshot, '21', evidence)).toMatchObject({
    state: 'mismatch', unexpectedIds: ['10004'],
  })
})

const input = { previewId: snapshot.id, boardId: '21' }
const sourcePath = '/rest/software/1.0/sprint/107/issue'
const targetPath = '/rest/software/1.0/sprint/108/issue'
const searchPath = '/rest/api/3/search/jql'
const mobileBacklog = '/rest/software/1.0/board/21/backlog'
const engineeringBacklog = '/rest/software/1.0/board/22/backlog'
const access = { state: 'unavailable', reason: 'access' } as const
type SourceIssue = { id: string, fields: { status: { id: string }, sprint: { id: number, state: string } | null } }
const done: SourceIssue = { id: '10003', fields: { status: { id: '3' }, sprint: null } }
const extra: SourceIssue = { id: '10004', fields: { status: { id: '3' }, sprint: null } }
const rolled: SourceIssue = { id: '10001', fields: { status: { id: '1' }, sprint: { id: 108, state: 'future' } } }
const unassigned: SourceIssue = { id: '10002', fields: { status: { id: '1' }, sprint: null } }
const page = (issues: readonly unknown[], nextPageToken?: string) => ({
  status: 200, body: { issues, nextPageToken, isLast: nextPageToken === undefined },
})

function verificationFixture() {
  const fallback = jira()
  const observations: VerificationObservation[] = []
  type Slot = Parameters<Parameters<typeof makeVerificationRepo>[0]['insert']>[1]
  const entries = new Map<string, Slot>()
  const repo = makeVerificationRepo({
    get: async key => entries.get(key),
    insert: async (key, slot) => {
      if (entries.has(key)) throw new Error('Already exists')
      entries.set(key, slot)
      observations.push(slot.observation)
    },
  })
  vi.spyOn(repo, 'append')
  const scenarios = {
    source: [rolled, unassigned, done], target: [{ id: '10001' }], engineeringBacklog: [{ id: '10002' }],
    visible: [extra], denied: '', duplicatePage: false,
  }
  const get = vi.fn<JiraGet>(async (path, query) => {
    if (path === scenarios.denied) return { status: 403, body: { issue: 'HIDDEN-1' } }
    if (path === sourcePath) {
      const requestedIds = query?.reconcileIssues?.split(',')
      return page(requestedIds ? scenarios.source.filter(issue => requestedIds.includes(issue.id)) : scenarios.source)
    }
    if (path === targetPath) return page(scenarios.target, scenarios.duplicatePage && !query?.nextPageToken ? 'again' : undefined)
    if (path === mobileBacklog) return page([])
    if (path === engineeringBacklog) return page(scenarios.engineeringBacklog)
    if (path === searchPath) return page(scenarios.visible)
    return fallback(path, query)
  })
  const open = vi.fn(async (owner: string, id: string) => owner === snapshot.owner && id === snapshot.id
    ? { state: 'closed' as const, snapshot } : access)
  let counter = 0
  const service = makeVerificationService({ get, snapshots: { open }, repo, now: () => stableEvidence.observedAt,
    newId: () => `verification-${++counter}` })
  return { service, scenarios, get, open, repo, observations }
}

test('records a bounded caller observation and settles only a consistent complete recheck', async () => {
  const { service, get, open, observations } = verificationFixture()
  const lockedBefore = structuredClone(snapshot)
  expect(await service.record(snapshot.owner, input)).toEqual({
    verificationId: 'verification-1', result: { state: 'pending', missingIds: [], unexpectedIds: [], changed: [] },
  })
  expect(await service.record(snapshot.owner, input)).toEqual({
    verificationId: 'verification-2', result: { state: 'match', missingIds: [], unexpectedIds: [], changed: [] },
  })
  expect(open.mock.calls).toEqual([[snapshot.owner, snapshot.id], [snapshot.owner, snapshot.id]])
  expect(get.mock.calls).toContainEqual([engineeringBacklog, {
    jql: 'id in (10001,10002,10003)', fields: 'key', reconcileIssues: '10001,10002,10003',
    validateQuery: 'true', maxResults: '50',
  }])
  expect(observations.map(item => item.evidence.stable)).toEqual([false, true])
  expect(snapshot).toEqual(lockedBefore)
})

test('preserves a settled mismatch across a later pending observation and reopen', async () => {
  const { service, scenarios } = verificationFixture()
  scenarios.target.push({ id: '10002' })
  scenarios.engineeringBacklog = []
  scenarios.source = [rolled, { ...rolled, id: unassigned.id }, done]
  await service.record(snapshot.owner, input)
  expect(await service.record(snapshot.owner, input)).toMatchObject({ verificationId: 'verification-2', result: {
    state: 'mismatch', changed: [{ issueId: '10002', expected: 'backlog', observed: 'destination' }],
  } })

  scenarios.target = [{ id: '10001' }]
  scenarios.engineeringBacklog = [{ id: '10002' }]
  scenarios.source = [rolled, unassigned, done]
  expect(await service.record(snapshot.owner, input)).toMatchObject({ result: { state: 'pending' } })
  expect(await service.load(snapshot)).toMatchObject([{ boardId: '21',
    latest: { verificationId: 'verification-3', result: { state: 'pending' } },
    settledMismatch: { verificationId: 'verification-2', result: { state: 'mismatch' } },
  }])
})

test('requires report corroboration for a source-only extra and reauthorizes its display', async () => {
  const { service, scenarios } = verificationFixture()
  scenarios.source.push(extra)
  await service.record(snapshot.owner, input)
  expect(await service.record(snapshot.owner, input)).toMatchObject({ result: { state: 'pending', unexpectedIds: [] } })
  const confirmed = { ...input, completedEvidence: { issueIds: [extra.id], reference: 'Sprint Report 107' } }
  await service.record(snapshot.owner, confirmed)
  expect(await service.record(snapshot.owner, confirmed)).toMatchObject({ result: { state: 'mismatch', unexpectedIds: [extra.id] } })
  expect(await service.load(snapshot)).toMatchObject([{ latest: { references: expect.arrayContaining([
    'Operator-confirmed Jira completed-work report · Sprint Report 107',
  ]) } }])
  scenarios.visible = []
  expect(await service.load(snapshot)).toEqual(access)
})

test('keeps sprint history and a conflicting live backlog observation pending', async () => {
  const { service, scenarios } = verificationFixture()
  scenarios.source = [rolled, unassigned, { id: done.id, fields: { status: { id: '3' }, sprint: { id: 107, state: 'closed' } } }]
  await service.record(snapshot.owner, input)
  expect(await service.record(snapshot.owner, input)).toMatchObject({ result: { state: 'pending', missingIds: ['10003'] } })

  scenarios.source = [rolled, unassigned, done]
  scenarios.engineeringBacklog.push({ id: '10003' })
  await service.record(snapshot.owner, input)
  expect(await service.record(snapshot.owner, input)).toMatchObject({ result: { state: 'pending', missingIds: ['10003'] } })
})

test('rejects operator-confirmed IDs that are unverified or conflict with live Jira evidence', async () => {
  const { service, repo } = verificationFixture()
  for (const issueId of ['10001', '10002', '10004']) {
    expect(await service.record(snapshot.owner, {
      ...input, completedEvidence: { issueIds: [issueId], reference: 'Sprint Report 107' },
    })).toEqual({ state: 'incomplete', reasons: ['invalid-completion-evidence'] })
  }
  expect(repo.append).not.toHaveBeenCalled()
})

test('suppresses evidence and writes on access denial and duplicate pagination', async () => {
  const { service, scenarios, repo, get } = verificationFixture()
  expect(await service.record('other-owner', input)).toEqual(access)
  expect(get).not.toHaveBeenCalled()

  scenarios.denied = engineeringBacklog
  expect(await service.record(snapshot.owner, input)).toEqual(access)
  scenarios.denied = ''
  scenarios.duplicatePage = true
  expect(await service.record(snapshot.owner, input)).toEqual({ state: 'unavailable', reason: 'request-failed' })
  expect(repo.append).not.toHaveBeenCalled()
})

test('leaves a destination issue pending when it has no evidence of source-run association', async () => {
  const { service, scenarios } = verificationFixture()
  scenarios.source = [unassigned, done]
  await service.record(snapshot.owner, input)
  expect(await service.record(snapshot.owner, input)).toMatchObject({ result: {
    state: 'pending', missingIds: ['10001'],
  } })
  expect(await service.load(snapshot)).toMatchObject([{ latest: {
    observed: [{ issueId: '10002', outcome: 'backlog' }, { issueId: '10003', outcome: 'complete' }],
  } }])
})

test('allows corroborated completion evidence for a locked issue omitted from the source read', async () => {
  const { service, scenarios } = verificationFixture()
  scenarios.source = [rolled, unassigned]
  const confirmed = { ...input, completedEvidence: { issueIds: [done.id], reference: 'Sprint Report 107' } }
  await service.record(snapshot.owner, confirmed)
  expect(await service.record(snapshot.owner, confirmed)).toMatchObject({ result: { state: 'match' } })
})

test('allows one concurrent append per predecessor and settles the next recheck', async () => {
  const { service, observations } = verificationFixture()
  const attempts = await Promise.all([service.record(snapshot.owner, input), service.record(snapshot.owner, input)])
  expect(attempts).toContainEqual({ state: 'unavailable', reason: 'request-failed' })
  expect(observations).toHaveLength(1)
  expect(observations[0].result.state).toBe('pending')
  expect(await service.record(snapshot.owner, input)).toMatchObject({ result: { state: 'match' } })
  expect(observations).toHaveLength(2)
})

test.each([sourcePath, targetPath, engineeringBacklog])('passes every reconcileIssues ID through the caller GET for %s', async path => {
  const requestJira = vi.fn().mockResolvedValue(new Response(JSON.stringify({ issues: [], isLast: true })))
  const asUser = vi.spyOn(api, 'asUser').mockReturnValue({ requestJira } as ReturnType<typeof api.asUser>)
  const fallback = vi.fn<JiraGet>()
  try {
    await jiraVerificationGet(fallback)(path, { reconcileIssues: '10001,10002', nextPageToken: 'a&b+=' })
    const [url, options] = requestJira.mock.calls[0]
    const parsed = new URL(url.value, 'https://example.atlassian.net')
    expect(options.method).toBe('GET')
    expect(parsed.pathname).toBe(path)
    expect(parsed.searchParams.getAll('reconcileIssues')).toEqual(['10001', '10002'])
    expect(parsed.searchParams.get('nextPageToken')).toBe('a&b+=')
    expect(asUser).toHaveBeenCalledExactlyOnceWith()
    expect(fallback).not.toHaveBeenCalled()
  } finally {
    asUser.mockRestore()
  }
})
