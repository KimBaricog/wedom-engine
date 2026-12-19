// The saved project: scene objects, imported assets and world settings.
import { get, getAll, transaction } from './db.js'

export const newId = () => crypto.randomUUID()

export const defaultWorld = { gravity: 1200, background: '#1b2130', pixelArt: true, darkness: 0, darkColor: '#0a0f24' }

export const newObject = (props = {}) => ({
  id: newId(), name: 'Box', tag: '', x: 100, y: 100, w: 60, h: 60, angle: 0, color: '#4c9bf5',
  body: 'none', behaviors: [], script: '', ...props,
})

// A tiny playable level so every feature is visible on first run.
function starter() {
  return {
    world: { ...defaultWorld },
    assets: { images: {}, sounds: {} },
    objects: [
      newObject({ name: 'Ground', tag: 'solid', x: 0, y: 500, w: 880, h: 60, color: '#6b4f3a', body: 'static' }),
      newObject({ name: 'Ledge', tag: 'solid', x: 520, y: 380, w: 180, h: 24, color: '#3f8f55', body: 'static' }),
      newObject({
        name: 'Lift', tag: 'solid', x: 300, y: 420, w: 120, h: 20, color: '#7a8699', body: 'kinematic',
        script: `// A moving platform: kinematic bodies move by vx / vy and carry what stands on them.
function update(self, game, dt) {
  self.vy = -Math.sin(game.time * 1.5) * 80
}`,
      }),
      newObject({
        name: 'Player', tag: 'player', x: 80, y: 420, w: 32, h: 44, color: '#4c9bf5', body: 'dynamic', friction: 0.5,
        behaviors: [{ type: 'platformer' }],
      }),
      newObject({
        name: 'Coin', tag: 'coin', x: 596, y: 330, w: 24, h: 24, color: '#ffd166',
        behaviors: [{ type: 'collectible' }, { type: 'bob' }],
      }),
      newObject({
        name: 'Crate', tag: 'solid', x: 220, y: 300, w: 40, h: 40, color: '#b07b46', body: 'dynamic', bounce: 0.3,
        script: `// Custom scripts can react when a collision starts.
function onCollide(self, other, game) {
  if (other.tag === 'player') game.sound.play('blip', { volume: 0.5 })
}`,
      }),
      newObject({
        name: 'Slime', tag: 'enemy', x: 720, y: 470, w: 36, h: 30, color: '#d0524e', body: 'dynamic',
        behaviors: [{ type: 'patrol', speed: 70, distance: 120 }, { type: 'hazard' }],
      }),
      newObject({
        name: 'Score', x: 20, y: 20, w: 140, h: 30, color: '#ffffff', text: 'Score: 0', pinned: true,
        script: `function update(self, game) {
  self.text = 'Score: ' + (game.vars.score || 0)
}`,
      }),
    ],
  }
}

// An empty scene with just a floor, for starting from scratch.
function blank() {
  return {
    world: { ...defaultWorld },
    assets: { images: {}, sounds: {} },
    objects: [newObject({ name: 'Ground', tag: 'solid', x: 0, y: 500, w: 880, h: 60, color: '#6b4f3a', body: 'static' })],
  }
}

export const TEMPLATES = { blank: 'Empty scene', demo: 'Demo platformer' }

// ---- Saved projects -------------------------------------------------------
// Projects live in IndexedDB (see db.js), which holds far more than localStorage's ~5 MB.
// The list of projects, each scene, and each image or sound are stored separately, so the menu
// can list projects without reading every image, and saving a scene does not rewrite every sound.

/** How much the editor lets projects use in total, in bytes. */
export const STORAGE_LIMIT = 100 * 1024 * 1024

const KINDS = { images: 'image', sounds: 'sound' }

// Earliest versions saved a plain list of objects with images inlined.
function fromObjectList(list) {
  const images = {}
  const objects = list.map((o) => {
    if (!o.image) return newObject({ ...o, id: o.id })
    const id = newId()
    images[id] = { id, name: `${o.name} image`, src: o.image }
    return newObject({ ...o, id: o.id, image: id })
  })
  return { world: { ...defaultWorld }, assets: { images, sounds: {} }, objects }
}

function normalize(saved) {
  return {
    objects: saved.objects || [],
    folders: saved.folders || [], // Scene list folders: [{ id, name }]; objects point to one with o.folder
    world: { ...defaultWorld, ...saved.world },
    assets: { images: {}, sounds: {}, ...saved.assets },
  }
}

// Asset records as last written, per project, so a save only writes the images and sounds that changed.
const written = new Map() // projectId -> Map(assetId -> asset object)

const assetBytes = (a) => (a.src?.length ?? 0) + 100
const sizeOf = (project) =>
  JSON.stringify({ objects: project.objects, folders: project.folders, world: project.world }).length +
  Object.values(project.assets).reduce((n, group) => n + Object.values(group).reduce((m, a) => m + assetBytes(a), 0), 0)

// Every write counts as an edit: entry.rev goes up by one. Sync compares it with entry.syncedRev, the rev
// the cloud copy matches. `clean: true` (used when storing a download) marks the result as already synced.
async function write(id, project, { clean, ...entryChanges }) {
  const before = written.get(id) ?? new Map()
  const now = new Map()
  for (const [group, kind] of Object.entries(KINDS)) {
    for (const a of Object.values(project.assets[group] ?? {})) now.set(a.id, { kind, a })
  }
  await transaction(['entries', 'scenes', 'assets'], 'readwrite', async ({ entries, scenes, assets }, done) => {
    scenes.put({ objects: project.objects, folders: project.folders || [], world: project.world }, id)
    for (const [assetId, { kind, a }] of now) {
      if (before.get(assetId) !== a) assets.put({ projectId: id, id: assetId, kind, data: a })
    }
    for (const assetId of before.keys()) if (!now.has(assetId)) assets.delete([id, assetId])
    const entry = await done(entries.get(id))
    const rev = (entry?.rev ?? 0) + 1
    entries.put({
      ...entry, id, ...entryChanges, rev, ...(clean && { syncedRev: rev }),
      objectCount: project.objects.length, size: sizeOf(project),
    })
  })
  written.set(id, new Map([...now].map(([assetId, { a }]) => [assetId, a])))
}

// Writes happen one at a time and in order; reads wait for earlier writes to finish.
let queue = Promise.resolve()
const inOrder = (task) => {
  const run = queue.then(task)
  queue = run.catch(() => {})
  return run
}

// ---- Moving saves from older versions (localStorage) into IndexedDB, once ----
const OLD_INDEX = 'wedom-projects'
const oldDataKey = (id) => `wedom-project:${id}`
const LEGACY_KEYS = ['engine-project-v3', 'engine-project-v2']

const readJSON = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

let migrated = null
function migrate() {
  migrated ??= (async () => {
    // Ask the browser not to clear our data when the disk runs low.
    navigator.storage?.persist?.().catch(() => {})
    const index = readJSON(OLD_INDEX)
    if (Array.isArray(index)) {
      for (const p of index) {
        const data = readJSON(oldDataKey(p.id))
        if (data) await write(p.id, normalize(data), { name: p.name, updatedAt: p.updatedAt })
        localStorage.removeItem(oldDataKey(p.id)) // only after it is safely copied
      }
      localStorage.removeItem(OLD_INDEX)
    }
    for (const key of LEGACY_KEYS) {
      const old = readJSON(key)
      const project = Array.isArray(old) ? (old.length ? fromObjectList(old) : null) : old?.objects ? normalize(old) : null
      if (project) await write(newId(), project, { name: 'My project', updatedAt: Date.now() })
      localStorage.removeItem(key)
    }
  })()
  migrated.catch(() => { migrated = null }) // try again next time
  return migrated
}

const ready = () => migrate().then(() => queue)

/**
 * Saved projects, most recently edited first: [{ id, name, updatedAt, objectCount, size, rev, owner?, syncedAt?, syncedRev? }]
 * owner: the cloud account a project is synced to (see cloud/sync.js). Give { owner } to list only the
 * projects that account may see here: its own, plus ones never synced to any account. Signed out: owner null.
 */
export async function listProjects({ owner } = {}) {
  await ready()
  const list = await transaction(['entries'], 'readonly', ({ entries }) => getAll(entries))
  return list
    .filter((e) => owner === undefined || !e.owner || e.owner === owner)
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

/** One project's list entry, or undefined. */
export async function getEntry(id) {
  await ready()
  return transaction(['entries'], 'readonly', ({ entries }) => get(entries, id))
}

/** Change fields of a project's list entry only (for sync bookkeeping: owner, syncedAt). */
export function patchEntry(id, changes) {
  return inOrder(() => transaction(['entries'], 'readwrite', async ({ entries }) => {
    const entry = await get(entries, id)
    if (entry) entries.put({ ...entry, ...changes })
  }))
}

/** Save a whole project with the given entry fields (sync uses it to store what it downloaded). */
export async function storeProject(id, project, entryFields) {
  await ready()
  return inOrder(() => write(id, normalize(project), entryFields))
}

// Synced projects deleted here, waiting to be deleted in the cloud too: { id: { owner, at } }.
const DELETED_KEY = 'wedom-cloud-deleted'
export const pendingDeletes = () => readJSON(DELETED_KEY) || {}
export function clearPendingDelete(id) {
  const all = pendingDeletes()
  delete all[id]
  localStorage.setItem(DELETED_KEY, JSON.stringify(all))
}

/** The whole project with every image and sound, or null when it is missing. */
export async function loadProject(id) {
  await ready()
  const [scene, records] = await transaction(['scenes', 'assets'], 'readonly', ({ scenes, assets }) =>
    Promise.all([get(scenes, id), getAll(assets.index('byProject'), id)]))
  if (!scene) return null
  const project = normalize({ ...scene, assets: { images: {}, sounds: {} } })
  for (const r of records) project.assets[r.kind === 'sound' ? 'sounds' : 'images'][r.id] = r.data
  written.set(id, new Map(records.map((r) => [r.id, r.data])))
  return project
}

/** The scene plus only the images it shows: enough to draw a preview on the menu. */
export async function loadPreview(id) {
  await ready()
  return transaction(['scenes', 'assets'], 'readonly', async ({ scenes, assets }) => {
    const scene = await get(scenes, id)
    if (!scene) return null
    const used = [...new Set((scene.objects || []).map((o) => o.image).filter(Boolean))]
    const found = await Promise.all(used.map((imageId) => get(assets, [id, imageId])))
    const images = Object.fromEntries(found.filter(Boolean).map((r) => [r.id, r.data]))
    return normalize({ ...scene, assets: { images, sounds: {} } })
  })
}

/** Resolves true once saved, false when the browser refused (usually out of space). */
export function saveProject(id, project) {
  return inOrder(() => write(id, project, { updatedAt: Date.now() })).then(() => true, (err) => {
    console.warn('Saving failed', err)
    return false
  })
}

/** Creates and saves a project. Resolves to its id, or null when storage is full. */
export async function createProject(name, template = 'blank', data) {
  await ready()
  const id = newId()
  const project = data ? structuredClone(data) : template === 'demo' ? starter() : blank()
  try {
    await inOrder(() => write(id, project, { name: name.trim() || 'Untitled', updatedAt: Date.now() }))
    return id
  } catch {
    await deleteProject(id).catch(() => {})
    return null
  }
}

export function renameProject(id, name) {
  return inOrder(() => transaction(['entries'], 'readwrite', async ({ entries }) => {
    const entry = await get(entries, id)
    // A rename is an edit: it is synced like any other change.
    if (entry) entries.put({ ...entry, name: name.trim() || entry.name, updatedAt: Date.now(), rev: (entry.rev ?? 0) + 1 })
  }))
}

export async function duplicateProject(id) {
  const data = await loadProject(id)
  const entry = (await listProjects()).find((p) => p.id === id)
  return data ? createProject(`${entry?.name ?? 'Project'} copy`, 'blank', data) : null
}

export function deleteProject(id) {
  written.delete(id)
  return inOrder(() => transaction(['entries', 'scenes', 'assets'], 'readwrite', async ({ entries, scenes, assets }, done) => {
    const entry = await done(entries.get(id))
    if (entry?.owner) {
      // Synced: remember to delete the cloud copy as well (at the next sync, even if offline now).
      localStorage.setItem(DELETED_KEY, JSON.stringify({ ...pendingDeletes(), [id]: { owner: entry.owner, at: Date.now() } }))
    }
    entries.delete(id)
    scenes.delete(id)
    const keys = await done(assets.index('byProject').getAllKeys(id))
    keys.forEach((k) => assets.delete(k))
  }))
}

/** Bytes used by saved projects, and the most they can use: 100 MB, or less if the disk is nearly full. */
export async function storageUsed(projects) {
  const used = (projects ?? (await listProjects())).reduce((n, p) => n + (p.size ?? 0), 0)
  const estimate = await navigator.storage?.estimate?.().catch(() => null)
  const room = estimate?.quota ? estimate.quota - (estimate.usage ?? 0) + used : Infinity
  return { used, limit: Math.min(STORAGE_LIMIT, room) }
}

/** Bytes the images and sounds in a project take. */
export const assetsSize = (assets) =>
  Object.values(assets).reduce((n, group) => n + Object.values(group).reduce((m, a) => m + assetBytes(a), 0), 0)

/** Sound name -> data URL, as the audio engine wants it. */
export const soundLibrary = (assets) =>
  Object.fromEntries(Object.values(assets.sounds).map((s) => [s.name, s.src]))

/** Read a picked file as a data URL. */
export const readFile = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

export const baseName = (file) => file.name.replace(/\.[^.]+$/, '')

/** Ids of every object attached to `id`, directly or through other attached objects. */
export function descendants(objects, id) {
  const found = new Set()
  let frontier = [id]
  while (frontier.length) {
    const next = []
    for (const o of objects) {
      if (o.parent && frontier.includes(o.parent) && !found.has(o.id) && o.id !== id) {
        found.add(o.id)
        next.push(o.id)
      }
    }
    frontier = next
  }
  return found
}
