// Built-in pixel-art characters, drawn in code so no image files are needed.
// An object with no image shows one of these when its tag is "player" (hero) or "enemy" (slime),
// or when its `look` is set to a character in the Inspector (hero, heroine, knight, ninja, robot, slime, frog, bat, ghost). The object's color tints the character.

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

const STEEL = '#c9d1dc'
const METAL = '#8a94a6'

// Legs, body and arm shared by the people-shaped characters (16 x 22). Returns nothing: heads are drawn after.
function body(part, frame, color, { legs = PANTS, shoes = SHOES, hands = SKIN, arm = color } = {}) {
  // Legs: [x of back leg, x of front leg, leg height, lift of back leg]
  const [back, front, legH, lift] = {
    idle: [5, 9, 4, 0], blink: [5, 9, 4, 0],
    walk0: [4, 10, 4, 0], walk1: [6, 8, 4, 1],
    jump: [5, 9, 3, 1],
  }[frame]
  part(back, 16 - lift, 3, legH, legs)
  part(back, 19 - lift - (4 - legH), 4, 2, shoes)
  part(front, 16, 3, legH, legs)
  part(front, 19 - (4 - legH), 4, 2, shoes)
  // Body and a darker belt line.
  part(4, 10, 8, 6, color)
  part(4, 14, 8, 1, shade(color), false)
  // Arm: raised while jumping.
  if (frame === 'jump') {
    part(10, 6, 2, 5, arm)
    part(10, 5, 2, 2, hands)
  } else {
    part(10, 11, 2, 3, arm)
    part(10, 14, 2, 2, hands)
  }
}

// An eye looking right (a line when blinking).
function eye(part, frame, x, y, white = WHITE) {
  if (frame === 'blink') return part(x, y + 1, 2, 1, OUTLINE, false)
  part(x, y, 2, 2, white, false)
  part(x + 1, y, 1, 2, OUTLINE, false)
}

function hero(frame, color) {
  return paint(16, 22, (part) => {
    body(part, frame, color)
    part(4, 2, 9, 8, SKIN)
    part(4, 1, 9, 3, HAIR)
    part(4, 1, 3, 6, HAIR)
    eye(part, frame, 10, 5)
    part(9, 8, 2, 1, shade(SKIN, 0.75), false) // mouth
  })
}

// A girl with a ponytail and a skirt-like tunic.
function heroine(frame, color) {
  const hair = '#c2552d'
  return paint(16, 22, (part) => {
    body(part, frame, color)
    part(3, 13, 10, 3, color) // flared tunic
    part(4, 2, 9, 8, SKIN)
    part(4, 1, 9, 3, hair)
    part(4, 1, 3, 7, hair)
    part(1, 3, 3, 5, hair) // ponytail
    eye(part, frame, 10, 5)
    part(9, 8, 2, 1, '#d9826b', false)
  })
}

// Armor in steel, with a plume and tabard in the object's color.
function knight(frame, color) {
  return paint(16, 22, (part) => {
    body(part, frame, color, { legs: METAL, shoes: '#5b6475', hands: STEEL, arm: STEEL })
    part(3, 3, 10, 7, STEEL) // helmet
    part(3, 8, 10, 2, shade(STEEL, 0.8), false)
    part(8, 5, 5, 1, OUTLINE, false) // visor slit
    if (frame !== 'blink') part(10, 5, 1, 1, '#ffe066', false) // a glint behind the visor
    part(5, 1, 5, 2, color) // plume
    part(3, 1, 3, 2, color)
  })
}

// A masked ninja; the suit takes the object's color.
function ninja(frame, color) {
  const dark = shade(color, 0.55)
  return paint(16, 22, (part) => {
    body(part, frame, color, { legs: dark, shoes: OUTLINE, hands: dark, arm: color })
    part(4, 2, 9, 8, color) // hood
    part(1, 4, 3, 1, '#d0524e'); part(0, 5, 2, 1, '#d0524e', false) // headband tails
    part(4, 4, 9, 1, '#d0524e', false) // headband
    part(7, 5, 6, 3, SKIN, false) // eye slot
    eye(part, frame, 10, 5)
  })
}

// A boxy robot: metal head with a screen face, body in the object's color.
function robot(frame, color) {
  return paint(16, 22, (part) => {
    body(part, frame, color, { legs: METAL, shoes: '#4b5262', hands: METAL, arm: METAL })
    part(3, 3, 11, 7, METAL) // head
    part(5, 4, 8, 5, '#1b2130', false) // screen
    if (frame === 'blink') part(9, 6, 3, 1, '#5ef2ff', false)
    else { part(9, 5, 2, 2, '#5ef2ff', false); part(6, 5, 2, 2, '#5ef2ff', false) }
    part(8, 1, 1, 2, OUTLINE, false) // antenna
    part(7, 0, 3, 1, '#ff5e5e', false)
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

// A frog that crouches and hops.
function frog(frame, color) {
  const dark = shade(color), belly = '#f3e6b3'
  const hop = frame === 'hop'
  return paint(20, 16, (part) => {
    const y = hop ? 2 : 4
    if (hop) { part(1, 13, 5, 2, dark); part(13, 13, 5, 2, dark) } // legs stretched out
    else { part(1, 12, 5, 3, dark); part(13, 12, 5, 3, dark) } // legs tucked in
    part(2, y + 4, 16, 7, color) // body
    part(5, y + 8, 10, 3, belly, false)
    part(4, y, 5, 5, color); part(11, y, 5, 5, color) // eye bumps
    part(5, y + 1, 3, 3, WHITE, false); part(12, y + 1, 3, 3, WHITE, false)
    part(6, y + 2, 2, 2, OUTLINE, false); part(13, y + 2, 2, 2, OUTLINE, false)
    part(7, y + 6, 9, 1, shade(color, 0.5), false) // mouth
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

// A floating ghost whose wavy hem ripples.
function ghost(frame, color) {
  const dark = shade(color, 0.8)
  return paint(16, 17, (part) => {
    part(4, 1, 8, 2, color)
    part(2, 3, 12, 10, color)
    // The hem: three tails, shifted between frames.
    const tails = frame === 'a' ? [2, 7, 12] : [3, 8, 11]
    for (const x of tails) part(x, 13, 2, 2, color)
    part(2, 11, 12, 1, dark, false)
    part(8, 5, 2, 3, OUTLINE, false) // eyes, looking right
    part(11, 5, 2, 3, OUTLINE, false)
    part(9, 10, 3, 1, OUTLINE, false) // mouth
  })
}

// motion: how frames are picked. walker: idle, blink, walk and jump. blob: rests, then hops or squishes
// when moving. flyer: flaps all the time. Characters are listed in the Inspector in this order.
export const CHARACTERS = {
  hero: { label: 'Hero', draw: hero, motion: 'walker', frames: ['idle', 'blink', 'walk0', 'walk1', 'jump'] },
  heroine: { label: 'Heroine', draw: heroine, motion: 'walker', frames: ['idle', 'blink', 'walk0', 'walk1', 'jump'] },
  knight: { label: 'Knight', draw: knight, motion: 'walker', frames: ['idle', 'blink', 'walk0', 'walk1', 'jump'] },
  ninja: { label: 'Ninja', draw: ninja, motion: 'walker', frames: ['idle', 'blink', 'walk0', 'walk1', 'jump'] },
  robot: { label: 'Robot', draw: robot, motion: 'walker', frames: ['idle', 'blink', 'walk0', 'walk1', 'jump'] },
  slime: { label: 'Slime', draw: slime, motion: 'blob', frames: ['idle', 'squish'] },
  frog: { label: 'Frog', draw: frog, motion: 'blob', frames: ['sit', 'hop'] },
  bat: { label: 'Bat', draw: bat, motion: 'flyer', flaps: 10, frames: ['up', 'down'] },
  ghost: { label: 'Ghost', draw: ghost, motion: 'flyer', flaps: 3, frames: ['a', 'b'] },
}

// Which character an object shows, or null for a plain box.
const BY_TAG = { player: 'hero', enemy: 'slime' }
export function characterFor(o) {
  if (o.image || o.text || o.background || o.border) return null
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
  const c = CHARACTERS[kind]
  const [rest, other] = c.frames
  if (still) return rest
  const t = time + phase(o.id)
  const moving = Math.abs(o.vx || 0) > 15 || Math.abs(o.vy || 0) > 15
  if (c.motion === 'walker') {
    const falls = o.body === 'dynamic' && (o.gravityScale ?? 1) !== 0
    if (falls && o.grounded === false) return 'jump'
    if (Math.abs(o.vx || 0) > 15 || (!falls && moving)) return Math.floor(t * 8) % 2 ? 'walk1' : 'walk0'
    return t % 3.2 < 0.12 ? 'blink' : 'idle'
  }
  if (c.motion === 'blob') {
    if (o.body === 'dynamic' && o.grounded === false) return other // in the air: hop pose
    return Math.floor(t * (moving ? 6 : 2.5)) % 2 ? other : rest
  }
  if (c.motion === 'flyer') return Math.floor(t * (c.flaps || 10)) % 2 ? other : rest
  return rest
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
