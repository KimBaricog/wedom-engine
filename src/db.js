// A small promise wrapper around IndexedDB, the browser's built-in database.
// Unlike localStorage (about 5 MB per site), IndexedDB can hold hundreds of megabytes.
//
// Stores:
//   entries  id -> { id, name, updatedAt, objectCount, size }   the project list (small, fast to read)
//   scenes   id -> { objects, world }                           what changes while you edit
//   assets   [projectId, assetId] -> { projectId, id, kind, name, src }   images and sounds (big, rarely change)

const NAME = 'wedom-engine'
const VERSION = 1

let opening = null
export function openDB() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('scenes')) db.createObjectStore('scenes')
      if (!db.objectStoreNames.contains('assets')) {
        const assets = db.createObjectStore('assets', { keyPath: ['projectId', 'id'] })
        assets.createIndex('byProject', 'projectId')
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('The project database is open in an older tab. Close other tabs of this site and reload.'))
  })
  opening.catch(() => { opening = null })
  return opening
}

const done = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})

/** Run `work(stores)` in one transaction; resolves when everything is written. */
export async function transaction(names, mode, work) {
  const db = await openDB()
  const tx = db.transaction(names, mode)
  const finished = new Promise((resolve, reject) => {
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error || new Error('Saving was cancelled (the disk may be full).'))
  })
  finished.catch(() => {}) // reported below; avoids an "unhandled" warning if work throws first
  const stores = Object.fromEntries(names.map((n) => [n, tx.objectStore(n)]))
  let result
  try {
    result = await work(stores, done)
  } catch (err) {
    try { tx.abort() } catch { /* already finished */ }
    throw err
  }
  await finished
  return result
}

export const getAll = (store, query) => done(query === undefined ? store.getAll() : store.getAll(query))
export const get = (store, key) => done(store.get(key))
