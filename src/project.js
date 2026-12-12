// The saved project: scene objects, imported assets and world settings.

export const newId = () => crypto.randomUUID()

export const defaultWorld = { gravity: 1200, background: '#1b2130', pixelArt: true }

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
        name: 'Score', x: 20, y: 20, w: 140, h: 30, color: '#ffffff', text: 'Score: 0',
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
// The list of projects (names, dates) lives under one key; each project's data under its own key,
// so the main menu can list projects without reading every image and sound.
const INDEX = 'wedom-projects'
const dataKey = (id) => `wedom-project:${id}`
const LEGACY_KEYS = ['engine-project-v3', 'engine-project-v2']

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
    world: { ...defaultWorld, ...saved.world },
    assets: { images: {}, sounds: {}, ...saved.assets },
  }
}

const readJSON = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

function writeIndex(list) {
  localStorage.setItem(INDEX, JSON.stringify(list))
}

// Moves the single project saved by older versions into the project list, once.
function readIndex() {
  const list = readJSON(INDEX)
  if (Array.isArray(list)) return list
  const made = []
  for (const key of LEGACY_KEYS) {
    const old = readJSON(key)
    const project = Array.isArray(old) ? (old.length ? fromObjectList(old) : null) : old?.objects ? normalize(old) : null
    if (!project) continue
    const id = newId()
    try {
      localStorage.setItem(dataKey(id), JSON.stringify(project))
      made.push({ id, name: 'My project', updatedAt: Date.now(), objectCount: project.objects.length })
      LEGACY_KEYS.forEach((k) => localStorage.removeItem(k)) // free the space it used
    } catch {
      // No room to copy it: leave the old save where it is and try again next time.
      return made
    }
    break
  }
  writeIndex(made)
  return made
}

/** Saved projects, most recently edited first: [{ id, name, updatedAt, objectCount }] */
export const listProjects = () => [...readIndex()].sort((a, b) => b.updatedAt - a.updatedAt)

export function loadProject(id) {
  const saved = readJSON(dataKey(id))
  return saved ? normalize(saved) : null
}

/** Returns false when the browser refused to store it (usually too many large images or sounds). */
export function saveProject(id, project) {
  try {
    localStorage.setItem(dataKey(id), JSON.stringify(project))
    const list = readIndex()
    const entry = list.find((p) => p.id === id)
    if (entry) {
      entry.updatedAt = Date.now()
      entry.objectCount = project.objects.length
      writeIndex(list)
    }
    return true
  } catch {
    return false
  }
}

/** Creates and saves a project. Returns its id, or null when storage is full. */
export function createProject(name, template = 'blank', data) {
  const id = newId()
  const project = data ? structuredClone(data) : template === 'demo' ? starter() : blank()
  try {
    localStorage.setItem(dataKey(id), JSON.stringify(project))
    writeIndex([...readIndex(), { id, name: name.trim() || 'Untitled', updatedAt: Date.now(), objectCount: project.objects.length }])
    return id
  } catch {
    localStorage.removeItem(dataKey(id))
    return null
  }
}

export function renameProject(id, name) {
  writeIndex(readIndex().map((p) => (p.id === id ? { ...p, name: name.trim() || p.name } : p)))
}

export function duplicateProject(id) {
  const data = loadProject(id)
  const entry = readIndex().find((p) => p.id === id)
  return data ? createProject(`${entry?.name ?? 'Project'} copy`, 'blank', data) : null
}

export function deleteProject(id) {
  localStorage.removeItem(dataKey(id))
  writeIndex(readIndex().filter((p) => p.id !== id))
}

/** Characters used by saved projects (browsers allow roughly 5 million per site). */
export function storageUsed() {
  let total = 0
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key === INDEX || key.startsWith('wedom-project:')) total += localStorage.getItem(key).length
  }
  return total
}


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
