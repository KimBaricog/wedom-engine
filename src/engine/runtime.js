// Runs a game: object scripts, preset behaviors, physics, sprite animation.
// The core has no game rules; every behavior comes from presets or the user's scripts.
import { behaviors, behaviorOptions } from './behaviors.js'
import { rememberPositions, stepPhysics } from './physics.js'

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
      }`))
  }
  // Call it each time so every object gets its own copy of top-level script variables.
  return compiled.get(source)()
}

/**
 * project: { objects, world: { gravity }, screen: { width, height } }
 * sound:   the object from createAudio()
 */
export function createGame(project, sound) {
  const keys = new Set(), hits = new Set()
  // x, y: in the world (camera included). screenX, screenY: on the game screen, for pinned HUD objects.
  const mouse = { x: 0, y: 0, screenX: 0, screenY: 0, down: false, clicked: false }
  let made = 0
  let contacts = new Set()
  let restartAsked = false

  const game = {
    objects: [], vars: {}, camera: { x: 0, y: 0 }, time: 0, error: '', keys, hits,
    world: { gravity: 1200, ...project.world },
    screen: project.screen,
    sound,
    input: { mouse, down: (k) => keys.has(k), pressed: (k) => hits.has(k) },
    find: (tag) => game.objects.find((o) => !o.dead && o.tag === tag),
    findAll: (tag) => game.objects.filter((o) => !o.dead && o.tag === tag),
    byName: (name) => game.objects.find((o) => !o.dead && o.name === name),
    destroy: (o) => { if (o) o.dead = true },
    restart: () => { restartAsked = true },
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
    const touchingObj = (b) => b !== o && !b.dead && (overlap(o, b) || o.contacts.includes(b))
    o.touches = (tag) => game.objects.find((b) => b.tag === tag && touchingObj(b))
    o.touching = () => game.objects.filter(touchingObj)
    o.mouseOver = () => {
      const mx = o.pinned ? mouse.screenX : mouse.x, my = o.pinned ? mouse.screenY : mouse.y
      return mx >= o.x && mx <= o.x + o.w && my >= o.y && my <= o.y + o.h
    }
    o.clicked = () => mouse.clicked && o.mouseOver()
    o.attach = null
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
  const pivot = (o) => ({ x: o.x + o.w * (o.pivotX ?? 0.5), y: o.y + o.h * (o.pivotY ?? 0.5) })

  function parentOf(o) {
    if (!o.parent) return null
    return game.objects.find((b) => b !== o && (b.id === o.parent || b === o.parent))
      ?? game.objects.find((b) => b !== o && !b.dead && b.name === o.parent)
  }

  // Remember where a child sits relative to its parent, before anything moves.
  function bind(o, p) {
    const a = pivot(o), b = pivot(p)
    o.attach = { to: p, dx: a.x - b.x, dy: a.y - b.y, parentAngle: p.angle || 0, angle: o.angle || 0 }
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
      if (o.parentRotate) {
        const turn = (p.angle || 0) - at.parentAngle
        const r = turn * Math.PI / 180, c = Math.cos(r), s = Math.sin(r)
        ;[dx, dy] = [dx * c - dy * s, dx * s + dy * c]
        o.angle = at.angle + turn
      }
      o.x = b.x + dx - o.w * (o.pivotX ?? 0.5)
      o.y = b.y + dy - o.h * (o.pivotY ?? 0.5)
    }
  }

  game.step = (dt) => {
    game.time += dt
    rememberPositions(game.objects)
    bindAll() // objects spawned or given a parent since the last step

    for (const o of [...game.objects]) {
      if (o.dead) continue
      for (const r of o.runs) {
        try { r.preset.update?.(o, game, dt, r.options, r.state) } catch (err) { report(o, err) }
      }
      if (o.code?.update) {
        try { o.code.update(o, game, dt) } catch (err) { report(o, err); o.code = null }
      }
    }

    // Physics, then "collision started" events for both objects in each new contact.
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

    // Sprite sheet animation: `frames` columns played at `fps`.
    for (const o of game.objects) {
      if (o.frames > 1 && o.fps > 0) o.frame = Math.floor(game.time * o.fps) % o.frames
    }

    game.objects = game.objects.filter((o) => !o.dead)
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
