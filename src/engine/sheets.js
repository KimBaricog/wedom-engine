// Drawn animations. A drawing (an image asset with a `pixel` note) keeps all its frames side by side in one
// strip; `pixel.anims` names parts of it:
//   pixel = { w, h, frames (in the whole strip), fps, anims: [{ name, start, count, fps, loop }] }
// Drawings from before animations had names count as one animation called "idle".
// An object picks one with `animation`: 'auto' (from what it is doing, like the built-in characters) or a name.

const MOVING = 15 // px/s: slower than this counts as standing still
const cache = new WeakMap()

/** { total, anims, byName } for a drawing's `pixel` note, or null for an ordinary image. */
export function sheetOf(pixel) {
  if (!pixel) return null
  if (!cache.has(pixel)) {
    const anims = pixel.anims?.length ? pixel.anims
      : [{ name: 'idle', start: 0, count: pixel.frames || 1, fps: pixel.fps || 8, loop: true }]
    const byName = new Map()
    for (const a of anims) {
      const key = animKey(a.name)
      if (!byName.has(key)) byName.set(key, a) // with two of the same name, the first one wins
    }
    cache.set(pixel, { total: Math.max(1, pixel.frames || 1), anims, byName })
  }
  return cache.get(pixel)
}

/** Names are matched without caring about capitals or spaces around them. */
export const animKey = (name) => String(name ?? '').trim().toLowerCase()

/** Image id -> sheet, for every drawing in the project's images. */
export const sheetsFor = (images = {}) =>
  Object.fromEntries(Object.values(images).filter((a) => a.pixel).map((a) => [a.id, sheetOf(a.pixel)]))

/** Names the engine picks by itself, in the order it tries them. */
export const AUTO_RULES = [
  ['jump', 'in the air, going up (or all the time in the air if there is no fall)'],
  ['fall', 'in the air, coming down'],
  ['walk, run, move or fly', 'moving'],
  ['idle', 'standing still (or the first animation if there is no idle)'],
]

/** The animation an object shows by itself, from what it is doing. */
export function autoAnimation(o, sheet) {
  const has = (n) => sheet.byName.has(n)
  const falls = o.body === 'dynamic' && (o.gravityScale ?? 1) !== 0
  if (falls && o.grounded === false) {
    if ((o.vy || 0) > 0 && has('fall')) return 'fall'
    if (has('jump')) return 'jump'
    if (has('fall')) return 'fall'
  }
  const moving = Math.abs(o.vx || 0) > MOVING || (!falls && Math.abs(o.vy || 0) > MOVING)
  if (moving) for (const n of ['walk', 'run', 'move', 'fly']) if (has(n)) return n
  return has('idle') ? 'idle' : animKey(sheet.anims[0].name)
}

/** The animation to show now: the object's chosen one if the drawing has it, otherwise the automatic one. */
export function currentAnimation(o, sheet) {
  const pick = animKey(o.animation || 'auto')
  return pick !== 'auto' && sheet.byName.has(pick) ? pick : autoAnimation(o, sheet)
}

/** Which frame of the strip to show, `t` seconds after animation `name` started. */
export function animationFrame(sheet, name, t) {
  const a = sheet.byName.get(name) ?? sheet.anims[0]
  const n = Math.max(1, a.count)
  const i = Math.floor(Math.max(0, t) * (a.fps || 8))
  return a.start + (a.loop === false ? Math.min(i, n - 1) : i % n)
}
