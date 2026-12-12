import { createHash, randomUUID } from 'node:crypto'
import { Filter, FilterConditions, kvs } from '@forge/kvs'

export type WriteLock = { acquiredAt: string; token: string }
export type WriteLockStore = {
  get(key: string): Promise<unknown>
  create(key: string, value: WriteLock): Promise<void>
  replace(key: string, expected: WriteLock, value: WriteLock): Promise<void>
  release(key: string, token: string): Promise<void>
}
const entityName = 'preview-write-lock'
// UI resolver runtime is capped at 25 seconds. Wait 60 seconds before reclaiming,
// with 35 seconds of margin. Revisit if these operations move to async consumers.
const staleAfterMs = 60_000
const retry = { state: 'unavailable', reason: 'request-failed' } as const

export function writeLockKey(owner: string, id: string): string {
  return 'preview-write:' + createHash('sha256').update(JSON.stringify([owner, id])).digest('hex')
}

export function makeEntityWriteLockStore(client = kvs): WriteLockStore {
  return {
    get: key => client.entity<WriteLock>(entityName).get(key),
    create: (key, value) => client.entity<WriteLock>(entityName).set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' }),
    replace: (key, expected, value) => client.transact().set(key, value, {
      entityName,
      conditions: new Filter<WriteLock>().and('token', FilterConditions.equalTo(expected.token))
        .and('acquiredAt', FilterConditions.equalTo(expected.acquiredAt)),
    }).execute(),
    release: (key, token) => client.transact().delete(key, {
      entityName, conditions: new Filter<WriteLock>().and('token', FilterConditions.equalTo(token)),
    }).execute(),
  }
}

function validLock(value: unknown): value is WriteLock {
  if (!value || typeof value !== 'object') return false
  const { token, acquiredAt } = value as Partial<WriteLock>
  return typeof token === 'string' && token.length > 0 && typeof acquiredAt === 'string' &&
    Number.isFinite(Date.parse(acquiredAt))
}

export async function exclusiveRecordWrite<T>(store: WriteLockStore, owner: string, id: string, action: () => Promise<T>): Promise<T | typeof retry> {
  const key = writeLockKey(owner, id)
  const startedAt = Date.now()
  const value: WriteLock = { acquiredAt: new Date(startedAt).toISOString(), token: randomUUID() }
  try {
    const current = await store.get(key)
    if (current === undefined) {
      await store.create(key, value)
    } else {
      if (!validLock(current) || startedAt - Date.parse(current.acquiredAt) <= staleAfterMs) return retry
      // Compare-and-replace is atomic. A competing reclaim cannot remove the winner.
      await store.replace(key, current, value)
    }
  } catch { return retry }
  try {
    // Do not begin a mutation after an unexpectedly delayed acquisition.
    if (Date.now() - startedAt >= 25_000) return retry
    return await action()
  } finally {
    // A resumed/delayed invocation cannot release a new holder's lock.
    await store.release(key, value.token)
  }
}
