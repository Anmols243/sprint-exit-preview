import type { WriteLock, WriteLockStore } from '../../src/previews/write-lock'
export function memoryWriteLocks() {
  const records = new Map<string, WriteLock>()
  const store: WriteLockStore = {
    get: async key => records.get(key),
    create: async (key, value) => { if (records.has(key)) throw Error('exists'); records.set(key, value) },
    replace: async (key, expected, value) => {
      const current = records.get(key)
      if (!current || current.token !== expected.token || current.acquiredAt !== expected.acquiredAt) throw Error('conflict')
      records.set(key, value)
    },
    release: async (key, token) => {
      if (records.get(key)?.token !== token) throw Error('conflict')
      records.delete(key)
    },
  }
  return { records, store }
}
