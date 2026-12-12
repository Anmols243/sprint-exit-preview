import { createHash } from 'node:crypto'
import { makeVerificationRepo, verificationKey, type VerificationSlot } from '../verification/record'
import { snapshotKey, readSelection, type Snapshot } from './snapshots'

export type DeletionStore = {
  get(key: string): Promise<unknown>
  insert(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<void>
}
export type DeleteReply = { state: 'deleted' } | { state: 'unavailable', reason: 'access' | 'request-failed' }
  | { state: 'incomplete', reasons: readonly string[] }
const access = { state: 'unavailable', reason: 'access' } as const

// Shared by verification and deletion. No TTL: an interrupted invocation fails closed.
export async function exclusiveRecordWrite<T>(store: DeletionStore, owner: string, id: string, action: () => Promise<T>): Promise<T | { state: 'unavailable', reason: 'request-failed' }> {
  const key = 'preview-write:' + createHash('sha256').update(JSON.stringify([owner, id])).digest('hex')
  try { await store.insert(key, true) } catch { return { state: 'unavailable', reason: 'request-failed' } }
  try { return await action() } finally { await store.delete(key) }
}

export async function deleteOwnedPreview(store: DeletionStore, owner: string, id: string): Promise<DeleteReply> {
  let started = false
  const deadline = Date.now() + 18_000
  try {
    // Owner lookup happens before acquiring a write lock. No existence information across owners.
    const key = snapshotKey(owner, id)
    const saved = await store.get(key) as Snapshot | undefined
    if (!saved || saved.owner !== owner || saved.id !== id) return access
    const result = await exclusiveRecordWrite(store, owner, id, async (): Promise<DeleteReply> => {
      const snapshot = await store.get(key) as Snapshot | undefined
      if (!snapshot || snapshot.owner !== owner || snapshot.id !== id) return access
      const selection = readSelection(snapshot.capture?.selection)
      if (!selection) throw Error('Invalid saved selection')
      const repo = makeVerificationRepo({ get: async key => await store.get(key) as VerificationSlot | undefined, insert: store.insert })
      for (const boardId of selection.boardIds) {
        const prefix = verificationKey(snapshot, boardId)
        const history = await repo.read(prefix)
        // Reverse deletion preserves contiguous revisions if storage fails midway.
        for (let revision = history.revision; revision > 0; revision--) {
          if (Date.now() > deadline) throw Error('Deletion time limit')
          const observationKey = prefix + ':observation:' + revision
          started = true
          await store.delete(observationKey)
          if (await store.get(observationKey) !== undefined) throw Error('Deletion unconfirmed')
        }
      }
      started = true
      await store.delete(key)
      if (await store.get(key) !== undefined) throw Error('Deletion unconfirmed')
      return { state: 'deleted' }
    })
    return result
  } catch {
    return started ? { state: 'incomplete', reasons: ['deletion-incomplete'] }
      : { state: 'unavailable', reason: 'request-failed' }
  }
}
