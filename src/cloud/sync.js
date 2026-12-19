// Two-way sync between projects saved in this browser and the user's cloud account.
//
// The browser copy is always the one the editor uses, so editing works offline and saving stays instant.
// A sync then compares each project with its cloud copy:
//   changed only here            -> upload it
//   changed only in the cloud    -> download it (edited on another computer)
//   changed in both              -> keep both: the newer one keeps its place, the other becomes a copy
//   deleted on one side          -> deleted on the other (unless it was edited since)
//
// Bookkeeping on each project's list entry (project.js):
//   owner      the account it is synced to (never set: only in this browser so far)
//   rev        goes up by one with every save here;  syncedRev: the rev the cloud copy matches
//   syncedAt   the cloud copy's time stamp when they last matched
// Changes here: rev > syncedRev. Changes in the cloud: its stamp is no longer syncedAt.
// Clocks of different computers are never compared to decide what changed, so a wrong clock cannot lose edits.
//
// `remote` is anything with this shape (cloud/supabase.js makes one; tests use an in-memory fake):
//   list()                        -> [{ id, name, updated_ms, deleted }]
//   get(id)                       -> { id, name, updated_ms, scene: { objects, folders, world }, assets: { id: meta } }
//   put(row)                      store a project row (the shape get returns, plus object_count, size)
//   markDeleted(id, ms)           keep a "deleted" marker so other computers delete it too
//   assetIds(projectId)           -> ids of the image and sound files stored for it
//   upload(projectId, id, blob)   / download(projectId, id) -> Blob / removeAssets(projectId, ids)
import {
  clearPendingDelete, createProject, deleteProject, getEntry, listProjects, loadProject, patchEntry, pendingDeletes, storeProject,
} from '../project.js'

const GROUPS = { images: 'image', sounds: 'sound' }

const dataURLToBlob = async (src) => (await fetch(src)).blob()
const blobToDataURL = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

/** Upload one project: its files first (only those the cloud lacks), then its row. */
async function push(remote, owner, id, cloudStamp = 0) {
  const entry = await getEntry(id)
  const project = await loadProject(id)
  if (!entry || !project) return
  const stored = new Set(await remote.assetIds(id))
  const meta = {}
  for (const [group, kind] of Object.entries(GROUPS)) {
    for (const asset of Object.values(project.assets[group] || {})) {
      const { src, ...rest } = asset
      meta[asset.id] = { ...rest, kind }
      // Files never change once imported (a new import gets a new id), so one upload is enough.
      if (!stored.has(asset.id) && src) await remote.upload(id, asset.id, await dataURLToBlob(src))
    }
  }
  // A new stamp, always different from the cloud's last one, so other computers see the change.
  const stamp = Math.max(entry.updatedAt, cloudStamp + 1)
  await remote.put({
    id, name: entry.name, updated_ms: stamp, object_count: project.objects.length, size: entry.size ?? 0,
    scene: { objects: project.objects, folders: project.folders || [], world: project.world }, assets: meta, deleted: false,
  })
  const unused = [...stored].filter((assetId) => !meta[assetId])
  if (unused.length) await remote.removeAssets(id, unused)
  // Only what was uploaded counts as synced: edits made meanwhile are uploaded next time.
  await patchEntry(id, { owner, syncedAt: stamp, syncedRev: entry.rev ?? 0 })
}

/** Download a project from the cloud into this browser (as `intoId`, normally the same id). */
async function pull(remote, owner, id, { intoId = id, name } = {}) {
  const row = await remote.get(id)
  if (!row || row.deleted) return
  const here = await loadProject(intoId) // files already here are not downloaded again
  const assets = { images: {}, sounds: {} }
  for (const { kind, ...asset } of Object.values(row.assets || {})) {
    const group = kind === 'sound' ? 'sounds' : 'images'
    const src = here?.assets[group][asset.id]?.src ?? await blobToDataURL(await remote.download(id, asset.id))
    assets[group][asset.id] = { ...asset, src }
  }
  const scene = row.scene || {}
  const synced = intoId === id
  await storeProject(intoId, { objects: scene.objects, folders: scene.folders, world: scene.world, assets }, {
    name: name ?? row.name,
    updatedAt: row.updated_ms,
    // A conflict copy (new id) is only in this browser until it is uploaded.
    ...(synced ? { owner, syncedAt: row.updated_ms, clean: true } : { owner: undefined, syncedAt: undefined, syncedRev: undefined }),
  })
}

/**
 * Sync every project of this account. openId: the project open in the editor, which is only uploaded,
 * never replaced while someone is editing it. Returns counts of what happened.
 */
export async function syncAll(remote, owner, { openId = null } = {}) {
  const result = { uploaded: 0, downloaded: 0, deleted: 0, copies: 0 }

  // 1. Projects deleted here (maybe while offline): delete their cloud copies.
  for (const [id, { owner: who, at }] of Object.entries(pendingDeletes())) {
    if (who !== owner) continue
    await remote.markDeleted(id, at)
    clearPendingDelete(id)
  }

  const rows = new Map((await remote.list()).map((r) => [r.id, r]))
  const entries = await listProjects({ owner })

  // 2. Projects in this browser.
  for (const e of entries) {
    const row = rows.get(e.id)
    rows.delete(e.id)
    const synced = e.owner === owner
    const changedHere = !synced || (e.rev ?? 0) > (e.syncedRev ?? 0)
    const changedThere = !!row && (!synced || row.updated_ms !== e.syncedAt)
    const upload = async () => { await push(remote, owner, e.id, row?.updated_ms); result.uploaded++ }
    const removeHere = async () => { await deleteProject(e.id); clearPendingDelete(e.id); result.deleted++ }

    if (e.id === openId) {
      // Being edited: upload it, unless the cloud copy changed too (then wait until it is closed).
      if (changedHere && (!changedThere || row?.deleted)) await upload()
      continue
    }
    if (!row) {
      if (changedHere) await upload()
      else await removeHere() // it was removed from the cloud
    } else if (row.deleted) {
      if (changedHere) await upload() // edited here since: keep it rather than lose the edits
      else await removeHere()
    } else if (changedHere && changedThere) {
      // Edited in both places. Nothing is lost: the newer version keeps the project,
      // the older one is kept as a separate copy.
      if (row.updated_ms > e.updatedAt) {
        const data = await loadProject(e.id)
        const copy = await createProject(`${e.name} (this computer)`, 'blank', data)
        await pull(remote, owner, e.id)
        if (copy) await push(remote, owner, copy)
      } else {
        const copyId = crypto.randomUUID()
        await pull(remote, owner, e.id, { intoId: copyId, name: `${row.name} (other computer)` })
        await push(remote, owner, e.id, row.updated_ms)
        await push(remote, owner, copyId)
      }
      result.copies++
    } else if (changedThere) {
      await pull(remote, owner, e.id); result.downloaded++
    } else if (changedHere) {
      await upload()
    }
  }

  // 3. Projects made on other computers.
  for (const row of rows.values()) {
    if (row.deleted) continue
    await pull(remote, owner, row.id)
    result.downloaded++
  }
  return result
}
