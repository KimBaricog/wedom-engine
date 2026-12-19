// Runs a game: object scripts, preset behaviors, physics, sprite animation.
// The core has no game rules; every behavior comes from presets or the user's scripts.
import { behaviors, behaviorOptions } from './behaviors.js'
import { rememberPositions, stepPhysics } from './physics.js'
import { animationFrame, animKey, currentAnimation } from './sheets.js'
import { pivotPoint, pivotX } from './pivot.js'
import { updateMaps } from './minimap.js'

// Text like "Score: {score}" shows game.vars.score, kept up to date while the game runs.
const VAR = /\{(\w+)\}/g
const fillText = (template, vars) => template.replace(VAR, (_, name) => vars[name] ?? 0)

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

// Compiling the same script text once is enough, however many objects use it.
const compiled = new Map()
function compile(source) {
  if (!compiled.has(source)) {
    compiled.set(source, new Function(`${source}
      return {
        start: typeof start === 'function' ? start : null,
        update: typeof update === 'function' ? update : null,
        onCollide: typeof onCollide === 'function' ? onCollide : null,
        onClick: typeof onClick === 'function' ? onClick : null,
      }`))
  }
  // Call it each time so every object gets its own copy of top-level script variables.
  return compiled.get(source)()
}

/**
 * project: { objects, world: { gravity }, screen: { width, height }, sheets }
 *   sheets: image id -> animations of drawings from the pixel editor (sheetsFor() in sheets.js)
 * sound:   the object from createAudio()
 */
export function createGame(project, sound) {
  const sheets = project.sheets || {}
  const keys = new Set(), hits = new Set()
  // x, y: in the world (camera included). screenX, screenY: on the game screen, for pinned HUD objects.
  const mouse = { x: 0, y: 0, screenX: 0, screenY: 0, down: false, clicked: false }
  let made = 0
  let contacts = new Set()
  let restartAsked = false

  const game = {
    objects: [], vars: {}, camera: { x: 0, y: 0 }, time: 0, error: '', keys, hits, cursor: '',
    world: { gravity: 1200, ...project.world },
    screen: project.screen,
    sound,
    input: { mouse, down: (k) => keys.has(k), pressed: (k) => hits.has(k) },
    find: (tag) => game.objects.find((o) => !o.dead && o.tag === tag),
    findAll: (tag) => game.objects.filter((o) => !o.dead && o.tag === tag),
    byName: (name) => game.objects.find((o) => !o.dead && o.name === name),
    destroy: (o) => { if (o) o.dead = true },
    restart: () => { restartAsked = true },
    // While paused only the screen (pinned) objects run, so menus and buttons still work; nothing else moves.
    paused: false,
    pause: () => { game.paused = true },
    resume: () => { game.paused = false },
    // Make `child` follow `parent` from where it is now (rotate: also turn with it).
    attach: (child, parent, rotate = child.parentRotate) => {
      child.parent = parent.id
      child.parentRotate = !!rotate
      bind(child, parent)
    },
    detach: (child) => { child.parent = null; child.attach = null },
    spawn: (props) => spawn(props, `spawn-${made++}`),
  }

  function report(o, err) {
    game.error = `${o.name}: ${err.message}`
  }

  // Objects from the scene keep their id; objects made by scripts get a fresh one.
  function spawn(props, id) {
    const o = {
      name: 'spawned', tag: '', x: 0, y: 0, w: 20, h: 20, color: '#ffffff',
      vx: 0, vy: 0, body: 'none', frame: 0,
      ...props,
      behaviors: props.behaviors?.map((b) => ({ ...b })),
    }
    o.id = id
    o.dead = false
    o.ground = null
    o.code = null
    o.contacts = [] // physics bodies pressed against this one during the last step
    o.prevX = o.x
    o.prevY = o.y
    // Overlapping, or blocked by it in physics (solid bodies never overlap, they only press together).
    // Items put away in an inventory (stored) touch nothing.
    const touchingObj = (b) => b !== o && !b.dead && !b.stored && !o.stored && (overlap(o, b) || o.contacts.includes(b))
    o.touches = (tag) => game.objects.find((b) => b.tag === tag && touchingObj(b))
    o.touching = () => game.objects.filter(touchingObj)
    // Play a drawing's animation once from the start, then go back to the usual one (`animation`).
    o.play = (name) => {
      const key = animKey(name)
      if (!sheets[o.image]?.byName.has(key)) return false
      o.oneShot = { name: key, start: game.time }
      o.anim = key
      o.animStart = game.time
      return true
    }
    o.mouseOver = () => {
      const mx = o.pinned ? mouse.screenX : mouse.x, my = o.pinned ? mouse.screenY : mouse.y
      return mx >= o.x && mx <= o.x + o.w && my >= o.y && my <= o.y + o.h
    }
    o.clicked = () => mouse.clicked && o.mouseOver()
    o.attach = null
    o.hover = o.pressed = false
    if (typeof o.text === 'string' && /\{\w+\}/.test(o.text)) o.template = o.text
    o.runs = (o.behaviors || [])
      .filter((b) => behaviors[b.type])
      .map((b) => ({ preset: behaviors[b.type], options: behaviorOptions(b), state: {} }))
    game.objects.push(o)

    for (const r of o.runs) {
      try { r.preset.start?.(o, game, r.options, r.state) } catch (err) { report(o, err) }
    }
    if (o.script?.trim()) {
      try {
        o.code = compile(o.script)
        o.code.start?.(o, game)
      } catch (err) {
        report(o, err)
        o.code = null
      }
    }
    return o
  }

  function reset() {
    game.objects = []
    game.vars = {}
    game.camera.x = game.camera.y = 0
    game.time = 0
    contacts = new Set()
    made = 0
    project.objects.forEach((o) => spawn(o, o.id))
    // A scene with a "start game" button waits on its start screen until the button is clicked.
    game.paused = game.objects.some((o) => o.runs.some((r) => r.preset.startsGame?.(r.options)))
    updateTexts()
  }

  function collide(a, b) {
    for (const r of a.runs) {
      try { r.preset.collide?.(a, b, game, r.options, r.state) } catch (err) { report(a, err) }
    }
    if (a.code?.onCollide) {
      try { a.code.onCollide(a, b, game) } catch (err) { report(a, err); a.code = null }
    }
  }

  // ---- Attached objects follow their parent -----------------------------------
  const pivot = pivotPoint

  function parentOf(o) {
    if (!o.parent) return null
    return game.objects.find((b) => b !== o && (b.id === o.parent || b === o.parent))
      ?? game.objects.find((b) => b !== o && !b.dead && b.name === o.parent)
  }

  // Remember where a child sits relative to its parent, before anything moves.
  function bind(o, p) {
    const a = pivot(o), b = pivot(p)
    o.attach = { to: p, dx: a.x - b.x, dy: a.y - b.y, parentAngle: p.angle || 0, angle: o.angle || 0, parentFlip: !!p.flipX, flip: !!o.flipX }
  }
  function bindAll() {
    for (const o of game.objects) {
      if (!o.parent || o.dead || o.attach) continue
      const p = parentOf(o)
      if (p && !p.dead) bind(o, p)
    }
  }

  function followParents() {
    const linked = []
    for (const o of game.objects) {
      if (o.dead || !o.parent) continue
      if (o.attach?.to.dead) { o.dead = true; continue } // parent destroyed after last step
      const p = parentOf(o)
      if (!p) continue
      if (p.dead) { o.dead = true; continue } // children go with their parent
      let depth = 0
      for (let q = p; q?.parent && depth < 20; q = parentOf(q)) depth++
      linked.push({ o, p, depth })
    }
    // Parents before their children, so chains (hat on head on body) line up in one step.
    linked.sort((a, b) => a.depth - b.depth)
    for (const { o, p } of linked) {
      if (!o.attach || o.attach.to !== p) bind(o, p)
      const at = o.attach, b = pivot(p)
      let dx = at.dx, dy = at.dy
      // When the parent turns around (flipX), what it holds moves to its other side and is mirrored:
      // a sword in the right hand ends up in the left. Text is left as it is, so it stays readable.
      const turned = o.flipWithParent !== false && !o.text && !!p.flipX !== at.parentFlip
      if (turned) dx = -dx
      if (o.flipWithParent !== false && !o.text) {
        const flip = turned ? !at.flip : at.flip
        if (!!o.flipX !== flip) {
          o.flipX = flip
          if (!o.parentRotate) o.angle = -(o.angle || 0) // a mirrored tilt leans the other way
        }
      }
      if (o.parentRotate) {
        const turn = (p.angle || 0) - at.parentAngle
        const r = turn * Math.PI / 180, c = Math.cos(r), s = Math.sin(r)
        ;[dx, dy] = [dx * c - dy * s, dx * s + dy * c]
        o.angle = (turned ? -at.angle : at.angle) + turn
      }
      o.x = b.x + dx - o.w * pivotX(o)
      o.y = b.y + dy - o.h * (o.pivotY ?? 0.5)
    }
  }

  // ---- Buttons and clicks ---------------------------------------------------
  const clickable = (o) => !o.dead && !o.hidden && (o.button || o.code?.onClick || o.runs.some((r) => r.preset.click))

  function handleClicks() {
    // Hover and press looks for buttons; the mouse cursor turns into a hand over them.
    game.cursor = ''
    for (const o of game.objects) {
      if (!o.button) continue
      o.hover = !o.hidden && o.mouseOver()
      o.pressed = o.hover && mouse.down
      if (o.hover) game.cursor = 'pointer'
    }
    if (!mouse.clicked) return
    // Only the topmost thing under the mouse gets the click: screen (pinned) objects first,
    // then whatever is drawn last.
    let top = null
    for (const o of game.objects) {
      if (clickable(o) && o.mouseOver() && (!top || o.pinned || !top.pinned)) top = o
    }
    if (!top) return
    for (const r of top.runs) {
      try { r.preset.click?.(top, game, r.options, r.state) } catch (err) { report(top, err) }
    }
    if (top.code?.onClick) {
      try { top.code.onClick(top, game) } catch (err) { report(top, err); top.code = null }
    }
  }

  function updateTexts() {
    for (const o of game.objects) {
      if (!o.template) continue
      if (o.shown !== undefined && o.text !== o.shown) { o.template = null; continue } // a script took over
      o.text = o.shown = fillText(o.template, game.vars)
    }
  }

  // Physics, then "collision started" events for both objects in each new contact, then animation.
  function simulate(dt) {
    const now = stepPhysics(game.objects, game.world, dt)
    followParents()
    for (const o of game.objects) o.contacts.length = 0
    if (now.size) {
      const byId = new Map(game.objects.map((o) => [o.id, o]))
      for (const pair of now) {
        const [a, b] = pair.split('|').map((id) => byId.get(id))
        if (!a || !b || a.dead || b.dead) continue
        a.contacts.push(b)
        b.contacts.push(a)
        if (contacts.has(pair)) continue
        collide(a, b)
        collide(b, a)
      }
    }
    contacts = now

    // Drawings play their named animations: the one in `animation`, or picked from what the object is
    // doing. `anim` tells scripts which one is playing. Other sprite sheets: `frames` columns at `fps`.
    for (const o of game.objects) {
      const sheet = sheets[o.image]
      if (sheet && o.oneShot) {
        // play(): until its last frame has had its time
        const a = sheet.byName.get(o.oneShot.name), t = game.time - o.oneShot.start
        if (a && t < a.count / (a.fps || 8)) {
          o.anim = o.oneShot.name
          o.frames = sheet.total
          o.frame = Math.min(a.start + Math.floor(t * (a.fps || 8)), a.start + a.count - 1)
          continue
        }
        o.oneShot = null
      }
      if (sheet) {
        const name = currentAnimation(o, sheet)
        if (name !== o.anim) {
          o.anim = name
          o.animStart = game.time
        }
        o.frames = sheet.total
        o.frame = animationFrame(sheet, name, game.time - o.animStart)
      } else if (o.frames > 1 && o.fps > 0) o.frame = Math.floor(game.time * o.fps) % o.frames
    }
  }

  game.step = (dt) => {
    rememberPositions(game.objects)
    bindAll() // objects spawned or given a parent since the last step
    handleClicks() // may start (resume) the game
    const paused = game.paused
    if (!paused) game.time += dt

    for (const o of [...game.objects]) {
      // Items put away in an inventory wait there: their presets and script run again once they are held.
      if (o.dead || o.stored || (paused && !o.pinned)) continue
      for (const r of o.runs) {
        try { r.preset.update?.(o, game, dt, r.options, r.state) } catch (err) { report(o, err) }
      }
      if (o.code?.update) {
        try { o.code.update(o, game, dt) } catch (err) { report(o, err); o.code = null }
      }
    }

    if (!paused) simulate(dt)

    game.objects = game.objects.filter((o) => !o.dead)
    updateMaps(game.objects, (k) => hits.has(k)) // map keys, and areas seen for maps that reveal as you explore
    updateTexts()
    hits.clear()
    mouse.clicked = false

    if (restartAsked) {
      restartAsked = false
      reset()
    }
  }

  reset()
  return game
}
