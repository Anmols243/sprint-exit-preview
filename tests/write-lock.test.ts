import { expect, test, vi } from 'vitest'
import { exclusiveRecordWrite, writeLockKey, makeEntityWriteLockStore } from '../src/previews/write-lock'
import { memoryWriteLocks } from './fixtures/write-locks'
const retry = { state: 'unavailable', reason: 'request-failed' }
const key = writeLockKey('owner', 'preview')

test('live lock blocks without running the mutation', async () => {
  const { records, store } = memoryWriteLocks()
  records.set(key, { acquiredAt: new Date().toISOString(), token: 'live' })
  let writes = 0
  expect(await exclusiveRecordWrite(store, 'owner', 'preview', async () => ++writes)).toEqual(retry)
  expect(writes).toBe(0); expect(records.get(key)?.token).toBe('live')
})
test('stale lock is reclaimed only beyond 60 seconds and own token released', async () => {
  const { records, store } = memoryWriteLocks()
  records.set(key, { acquiredAt: new Date(Date.now() - 60_001).toISOString(), token: 'dead' })
  let token: string | undefined
  expect(await exclusiveRecordWrite(store, 'owner', 'preview', async () => {
    token = records.get(key)?.token
    expect(token).not.toBe('dead')
    expect(Date.parse(records.get(key)!.acquiredAt)).toBeGreaterThan(Date.now() - 1000)
    return 'written'
  })).toBe('written')
  expect(token).toBeTruthy(); expect(records.has(key)).toBe(false)
})
test('foreign token is never released even if mutation finishes late', async () => {
  const { records, store } = memoryWriteLocks()
  await expect(exclusiveRecordWrite(store, 'owner', 'preview', async () => {
    records.set(key, { acquiredAt: new Date().toISOString(), token: 'foreign' })
  })).rejects.toThrow('conflict')
  expect(records.get(key)?.token).toBe('foreign')
})
test('concurrent stale reclaim has one winner and loser performs no mutation', async () => {
  const { records, store } = memoryWriteLocks()
  records.set(key, { acquiredAt: new Date(Date.now() - 60_001).toISOString(), token: 'dead' })
  const original = store.get; let reads = 0; const gate = Promise.withResolvers<void>()
  store.get = async key => { const value = await original(key); if (++reads === 2) gate.resolve(); await gate.promise; return value }
  const hold = Promise.withResolvers<void>(); let mutations = 0
  const action = async () => { mutations++; await hold.promise; return 'written' }
  const first = exclusiveRecordWrite(store, 'owner', 'preview', action)
  const second = exclusiveRecordWrite(store, 'owner', 'preview', action)
  await gate.promise
  await vi.waitFor(() => expect(mutations).toBe(1))
  hold.resolve()
  const results = await Promise.all([first, second])
  expect(results).toContain('written'); expect(results).toContainEqual(retry)
  expect(mutations).toBe(1); expect(records.size).toBe(0)
})
test('fresh acquisition releases its own token after a failed mutation', async () => {
  const { records, store } = memoryWriteLocks()
  await expect(exclusiveRecordWrite(store, 'owner', 'preview', async () => { throw Error('write failure') })).rejects.toThrow('write failure')
  expect(records.size).toBe(0)
})
test('invalid or future-dated locks fail closed', async () => {
  const { records, store } = memoryWriteLocks()
  for (const acquiredAt of ['invalid', new Date(Date.now() + 100_000).toISOString()]) {
    records.set(key, { acquiredAt, token: 'unknown' })
    expect(await exclusiveRecordWrite(store, 'owner', 'preview', async () => 'unsafe')).toEqual(retry)
    expect(records.get(key)?.token).toBe('unknown')
  }
})


test('entity adapter conditions both reclaim and release atomically on the observed owner token', async () => {
  const records = new Map<string, { token: string; acquiredAt: string }>()
  const client = {
    entity: (name: string) => {
      expect(name).toBe('preview-write-lock')
      return {
        get: async (key: string) => records.get(key),
        set: async (key: string, value: { token: string; acquiredAt: string }, options: { keyPolicy: string }) => {
          expect(options.keyPolicy).toBe('FAIL_IF_EXISTS')
          if (records.has(key)) throw Error('exists')
          records.set(key, value)
        },
      }
    },
    transact: () => {
      let operation: (() => void) | undefined
      const matches = (key: string, entity: { entityName: string; conditions: { filters(): { property: 'token' | 'acquiredAt'; condition: string; values: string[] }[] } }) => {
        expect(entity.entityName).toBe('preview-write-lock')
        for (const f of entity.conditions.filters()) {
          expect(f.condition).toBe('EQUAL_TO')
          if (records.get(key)?.[f.property] !== f.values[0]) throw Error('conflict')
        }
      }
      const tx = {
        set: (key: string, value: { token: string; acquiredAt: string }, entity: Parameters<typeof matches>[1]) => {
          operation = () => { matches(key, entity); records.set(key, value) }; return tx
        },
        delete: (key: string, entity: Parameters<typeof matches>[1]) => {
          operation = () => { matches(key, entity); records.delete(key) }; return tx
        },
        execute: async () => { operation!() },
      }
      return tx
    },
  }
  const store = makeEntityWriteLockStore(client as never)
  const old = { token: 'old', acquiredAt: '2026-12-12T00:00:00Z' }
  const next = { token: 'new', acquiredAt: '2026-12-12T00:01:01Z' }
  await store.create(key, old)
  await expect(store.create(key, next)).rejects.toThrow('exists')
  await store.replace(key, old, next)
  await expect(store.replace(key, old, { ...next, token: 'loser' })).rejects.toThrow('conflict')
  await expect(store.release(key, old.token)).rejects.toThrow('conflict')
  expect(await store.get(key)).toEqual(next)
  await store.release(key, next.token)
  expect(await store.get(key)).toBeUndefined()
})


test('exactly 60 seconds is still live; after that the old lock can be reclaimed', async () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2026-12-12T10:00:00Z'))
    const { records, store } = memoryWriteLocks()
    records.set(key, { acquiredAt: new Date(Date.now() - 60_000).toISOString(), token: 'boundary' })
    expect(await exclusiveRecordWrite(store, 'owner', 'preview', async () => 'unsafe')).toEqual(retry)
    vi.setSystemTime(Date.now() + 1)
    expect(await exclusiveRecordWrite(store, 'owner', 'preview', async () => 'written')).toBe('written')
  } finally { vi.useRealTimers() }
})
test('slow acquisition never begins a mutation outside the UI invocation window', async () => {
  vi.useFakeTimers()
  try {
    const { records, store } = memoryWriteLocks()
    const create = store.create
    store.create = async (key, value) => { await create(key, value); vi.setSystemTime(Date.now() + 25_000) }
    let writes = 0
    expect(await exclusiveRecordWrite(store, 'owner', 'preview', async () => ++writes)).toEqual(retry)
    expect(writes).toBe(0); expect(records.size).toBe(0)
  } finally { vi.useRealTimers() }
})
