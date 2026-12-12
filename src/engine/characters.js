// Built-in pixel-art characters, drawn in code so no image files are needed.
// An object with no image shows one of these when its tag is "player" (hero) or "enemy" (slime),
// or when its `look` is set to a character in the Inspector. The object's color tints the character.

const OUTLINE = '#14161f'
const SKIN = '#f2c49b'
const HAIR = '#4a2f1d'
const PANTS = '#343a52'
const SHOES = '#1f2230'
const WHITE = '#ffffff'

// Darker version of a hex color, for shading.
function shade(hex, amount = 0.7) {
  const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16)
  if (Number.isNaN(n)) return '#555555'
  const c = (shift) => Math.round(((n >> shift) & 255) * amount).toString(16).padStart(2, '0')
  return `#${c(16)}${c(8)}${c(0)}`
}

// Draws parts (rectangles) with a shared 1 px outline around them all.
function paint(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const parts = []
  // part(x, y, w, h, color, outlined = true)
  draw((x, y, w, h, color, outlined = true) => parts.push({ x, y, w, h, color, outlined }))
  ctx.fillStyle = OUTLINE
  for (const p of parts) if (p.outlined) ctx.fillRect(p.x - 1, p.y - 1, p.w + 2, p.h + 2)
  for (const p of parts) {
    ctx.fillStyle = p.color
    ctx.fillRect(p.x, p.y, p.w, p.h)
  }
  return canvas
}

// ---- The characters. Each faces right; flipX mirrors it. ---------------------------

function hero(frame, color) {
  const dark = shade(color)
  return paint(16, 22, (part) => {
    // Legs: [x of back leg, x of front leg, leg height, lift of back leg]
    const legs = {
      idle: [5, 9, 4, 0], blink: [5, 9, 4, 0],
      walk0: [4, 10, 4, 0], walk1: [6, 8, 4, 1],
      jump: [5, 9, 3, 1],
    }[frame]
    const [back, front, legH, lift] = legs
    part(back, 16 - lift, 3, legH, PANTS)
    part(back, 19 - lift - (4 - legH), 4, 2, SHOES)
    part(front, 16, 3, legH, PANTS)
    part(front, 19 - (4 - legH), 4, 2, SHOES)
    // Body and a darker belt line.
    part(4, 10, 8, 6, color)
    part(4, 14, 8, 1, dark, false)
    // Arm: raised while jumping.
    if (frame === 'jump') {
      part(10, 6, 2, 5, color)
      part(10, 5, 2, 2, SKIN)
    } else {
      part(10, 11, 2, 3, color)
      part(10, 14, 2, 2, SKIN)
    }
    // Head and hair.
    part(4, 2, 9, 8, SKIN)
    part(4, 1, 9, 3, HAIR)
    part(4, 1, 3, 6, HAIR)
    // Eye (a line when blinking).
    if (frame === 'blink') {
      part(10, 6, 2, 1, OUTLINE, false)
    } else {
      part(10, 5, 2, 2, WHITE, false)
      part(11, 5, 1, 2, OUTLINE, false)
    }
    part(9, 8, 2, 1, shade(SKIN, 0.75), false) // mouth
  })
}

function slime(frame, color) {
  const dark = shade(color)
  const squish = frame === 'squish' ? 1 : 0
  // Drawn 1 px in from the left so the squashed frame keeps its outline.
  return paint(22, 15, (raw) => {
    const part = (x, ...rest) => raw(x + 1, ...rest)
    part(1 - squish, 7 + squish, 18 + squish * 2, 7 - squish, color)
    part(2 - squish, 5 + squish, 16 + squish * 2, 2, color)
    part(4 - squish, 3 + squish, 12 + squish * 2, 2, color)
    part(1 - squish, 12, 18 + squish * 2, 2, dark, false) // shadowed bottom
    part(5, 4 + squish, 2, 1, '#ffffffaa', false) // shine
    part(4, 5 + squish, 1, 2, '#ffffffaa', false)
    // Eyes looking right, with cross brows.
    const y = 7 + squish
    part(10, y, 3, 3, WHITE, false)
    part(14, y, 3, 3, WHITE, false)
    part(11, y + 1, 2, 2, OUTLINE, false)
    part(15, y + 1, 2, 2, OUTLINE, false)
    part(10, y - 1, 2, 1, OUTLINE, false)
    part(12, y, 1, 1, OUTLINE, false)
    part(15, y - 1, 2, 1, OUTLINE, false)
    part(14, y, 1, 1, OUTLINE, false)
  })
}

function bat(frame, color) {
  const dark = shade(color)
  const up = frame === 'up'
  return paint(22, 13, (part) => {
    // Wings
    if (up) {
      part(4, 2, 5, 3, dark); part(2, 1, 2, 2, dark)
      part(14, 2, 5, 3, dark); part(19, 1, 2, 2, dark)
    } else {
      part(4, 6, 5, 3, dark); part(2, 8, 2, 2, dark)
      part(14, 6, 5, 3, dark); part(19, 8, 2, 2, dark)
    }
    // Body and ears
    part(9, 2, 1, 2, color)
    part(13, 2, 1, 2, color)
    part(9, 4, 5, 6, color)
    // Glowing eyes and fangs
    part(10, 6, 1, 1, '#ffe066', false)
    part(12, 6, 1, 1, '#ffe066', false)
    part(10, 9, 1, 1, WHITE, false)
    part(12, 9, 1, 1, WHITE, false)
  })
}

export const CHARACTERS = {
  hero: { label: 'Hero', draw: hero, frames: ['idle', 'blink', 'walk0', 'walk1', 'jump'] },
  slime: { label: 'Slime', draw: slime, frames: ['idle', 'squish'] },
  bat: { label: 'Bat', draw: bat, frames: ['up', 'down'] },
}

// Which character an object shows, or null for a plain box.
const BY_TAG = { player: 'hero', enemy: 'slime' }
export function characterFor(o) {
  if (o.image || o.text) return null
  const look = o.look || 'auto'
  if (look === 'box') return null
  if (CHARACTERS[look]) return look
  return BY_TAG[String(o.tag || '').toLowerCase()] ?? null
}

// A steady offset per object so a crowd of enemies does not move in lockstep.
const phase = (id) => {
  let n = 0
  for (const ch of String(id)) n = (n * 31 + ch.charCodeAt(0)) % 997
  return n / 97
}

/** The animation frame to show, from what the object is doing. time is in seconds. */
export function characterFrame(kind, o, time, still = false) {
  const t = time + phase(o.id)
  const moving = Math.abs(o.vx || 0) > 15 || Math.abs(o.vy || 0) > 15
  if (kind === 'hero') {
    if (still) return 'idle'
    const falls = o.body === 'dynamic' && (o.gravityScale ?? 1) !== 0
    if (falls && o.grounded === false) return 'jump'
    if (Math.abs(o.vx || 0) > 15 || (!falls && moving)) return Math.floor(t * 8) % 2 ? 'walk1' : 'walk0'
    return t % 3.2 < 0.12 ? 'blink' : 'idle'
  }
  if (kind === 'slime') {
    if (still) return 'idle'
    return Math.floor(t * (moving ? 6 : 2.5)) % 2 ? 'squish' : 'idle'
  }
  if (kind === 'bat') return still ? 'up' : Math.floor(t * 10) % 2 ? 'down' : 'up'
  return CHARACTERS[kind].frames[0]
}

const canvases = new Map()
/** The drawn frame as a canvas (cached per character, frame and color). */
export function characterCanvas(kind, frame, color) {
  const key = `${kind}|${frame}|${color}`
  if (!canvases.has(key)) canvases.set(key, CHARACTERS[kind].draw(frame, color || '#4c9bf5'))
  return canvases.get(key)
}

const urls = new Map()
/** First frame as an image URL, for previews outside the game canvas. */
export function characterURL(kind, color) {
  const key = `${kind}|${color}`
  if (!urls.has(key)) urls.set(key, characterCanvas(kind, CHARACTERS[kind].frames[0], color).toDataURL())
  return urls.get(key)
}
