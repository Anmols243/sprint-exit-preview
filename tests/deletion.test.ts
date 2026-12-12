import { writeLockKey } from '../src/previews/write-lock'
import { memoryWriteLocks } from './fixtures/write-locks'
import { expect, test, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { makePreviewHandlers } from '../src/index'
import { fingerprint, makeSnapshotService, type Snapshot } from '../src/previews/snapshots'
import { predict } from '../src/preview/predict'
import { fixtureCapture, jira } from './fixtures/shared-sprint'

vi.mock('@forge/kvs', () => ({ kvs: { get: vi.fn(), set: vi.fn(), delete: vi.fn() } }))
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
function setup() {
  const snapshot: Snapshot = { id: 'saved', owner: 'owner', savedAt: fixtureCapture.capturedAt,
    inputHash: fingerprint(fixtureCapture), capture: fixtureCapture, prediction: predict(fixtureCapture), maxVisibleIssues: 200 }
  const key = 'preview:' + hash('owner') + ':saved'
  const prefix = 'verification:' + hash(JSON.stringify(['owner', 'saved']))
  const records = new Map<string, unknown>([[key, snapshot], ['unrelated', { ...snapshot, id: 'other-preview' }]])
  for (const board of ['21', '22']) for (let i = 1; i <= 3; i++) {
    records.set(prefix + ':' + board + ':observation:' + i, { observation: {}, mismatchRevision: 0 })
  }
  const store = {
    get: async (key: string) => records.get(key),
    insert: async (key: string, value: unknown) => { if (records.has(key)) throw Error('exists'); records.set(key, value) },
    delete: async (key: string) => { records.delete(key) },
  }
  const repo = { get: async (key: string) => records.get(key) as Snapshot | undefined, put: async () => {} }
  const locks = memoryWriteLocks()
  const deps = { writeLocks: locks.store, get: jira(), repo, now: () => '', newId: () => '', deletionStore: store }
  const handlers = makePreviewHandlers(deps)
  const remove = (owner = 'owner', id = 'saved', confirmed = true) => handlers.deletePreview({
    payload: { id, confirmed, accountId: 'owner' }, context: { accountId: owner },
  } as never)
  return { records, store, key, remove, deps, locks }
}
test('owner deletes preview and every linked observation, leaving another record untouched', async () => {
  const s = setup()
  expect(await s.remove()).toEqual({ state: 'deleted' })
  expect([...s.records.keys()]).toEqual(['unrelated'])
})
test('non-owner and missing preview are indistinguishable and leave records intact', async () => {
  const s = setup(); const before = [...s.records]
  const denied = await s.remove('other')
  expect(denied).toEqual({ state: 'unavailable', reason: 'access' })
  expect(await s.remove('owner', 'missing')).toEqual(denied)
  expect([...s.records]).toEqual(before)
})
test('delete requires explicit confirmation', async () => {
  const s = setup(); const before = [...s.records]
  expect(await s.remove('owner', 'saved', false)).toEqual({ state: 'incomplete', reasons: ['confirmation-required'] })
  expect([...s.records]).toEqual(before)
})
test('opening a deleted preview returns the same unavailable access result', async () => {
  const s = setup(); await s.remove()
  expect(await makeSnapshotService(s.deps).open('owner', 'saved')).toEqual({ state: 'unavailable', reason: 'access' })
})
test('partial storage failure is not success and retry removes remaining contiguous records', async () => {
  const s = setup(); const original = s.store.delete; let calls = 0
  s.store.delete = async key => { if (++calls === 2) throw Error('storage'); await original(key) }
  expect(await s.remove()).toEqual({ state: 'incomplete', reasons: ['deletion-incomplete'] })
  expect(s.records.has(s.key)).toBe(true)
  s.store.delete = original
  expect(await s.remove()).toEqual({ state: 'deleted' })
  expect([...s.records.keys()]).toEqual(['unrelated'])
})
test('storage acknowledging delete without removing the record never reports success', async () => {
  const s = setup(); s.store.delete = async () => {}
  expect(await s.remove()).not.toEqual({ state: 'deleted' })
  expect(s.records.has(s.key)).toBe(true)
})


test('verification cannot append while deletion owns the shared write lock', async () => {
  const s = setup(); const original = s.store.delete
  const gate = Promise.withResolvers<void>(); const entered = Promise.withResolvers<void>()
  s.store.delete = async key => {
    if (key.includes(':observation:3')) { entered.resolve(); await gate.promise }
    await original(key)
  }
  const deleting = s.remove(); await entered.promise
  const handlers = makePreviewHandlers(s.deps)
  expect(await handlers.recordVerification({ payload: { previewId: 'saved', boardId: '21' },
    context: { accountId: 'owner' } } as never)).toEqual({ state: 'unavailable', reason: 'request-failed' })
  gate.resolve(); expect(await deleting).toEqual({ state: 'deleted' })
  expect([...s.records.keys()]).toEqual(['unrelated'])
})


test('interrupted deletion retries after stale bound and removes every remaining observation', async () => {
  const s = setup()
  const removed = [...s.records.keys()].find(key => key.endsWith(':21:observation:3'))!
  s.records.delete(removed)
  s.locks.records.set(writeLockKey('owner', 'saved'), {
    acquiredAt: new Date(Date.now() - 60_001).toISOString(), token: 'interrupted',
  })
  expect(await s.remove()).toEqual({ state: 'deleted' })
  expect([...s.records.keys()]).toEqual(['unrelated'])
  expect(s.locks.records.size).toBe(0)
})
