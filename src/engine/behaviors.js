// Preset scripts. Add any of these to an object in the Inspector and tune their options;
// an object can have several presets plus its own custom script.
//
// Each preset can define:
//   start(self, game, options, state)
//   update(self, game, dt, options, state)
//   collide(self, other, game, options, state)   // when a physics contact begins
//   click(self, game, options, state)            // when the object is clicked (topmost under the mouse)
// `options` come from the Inspector (the `options` object below gives their defaults).
// `state` is a private object per preset per object, for remembering things between frames.
//
// Option naming: names ending in "Sound" get a sound picker, "Tag" a tag picker, "Object" an object picker.
// `choices` lists the allowed values of an option, shown as a drop-down.
import { pivotPoint } from './pivot.js'
import { DROP_KEYS, INVENTORY_DEFAULTS, SWITCH_KEYS, canPickUp, createInventory, holdInHand, inventoryKeys, putDown } from './inventory.js'

const approach = (value, target, amount) =>
  value < target ? Math.min(value + amount, target) : Math.max(value - amount, target)

const keyAxis = (input, minus, plus) =>
  (plus.some(input.down) ? 1 : 0) - (minus.some(input.down) ? 1 : 0)

// Which keys move a player. Give two players different schemes (arrows and WASD) to control them separately.
const CONTROLS = {
  'arrows + WASD': {
    left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
    jump: ['Space', 'ArrowUp', 'KeyW'],
  },
  arrows: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], jump: ['ArrowUp'] },
  WASD: { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], jump: ['KeyW', 'Space'] },
}
const keysOf = (o) => CONTROLS[o.controls] ?? CONTROLS['arrows + WASD']
const SCHEMES = Object.keys(CONTROLS)

const center = (o) => ({ x: o.x + o.w / 2, y: o.y + o.h / 2 })
const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
/** The box an object covers when turned by its angle around its pivot (for hits while swinging). */
function sweptBox(o) {
  const r = (o.angle || 0) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r)
  const p = pivotPoint(o)
  const xs = [], ys = []
  for (const [x, y] of [[o.x, o.y], [o.x + o.w, o.y], [o.x, o.y + o.h], [o.x + o.w, o.y + o.h]]) {
    const dx = x - p.x, dy = y - p.y
    xs.push(p.x + dx * c - dy * sn)
    ys.push(p.y + dx * sn + dy * c)
  }
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
const usesPhysics = (o) => o.body === 'dynamic' || o.body === 'kinematic'

export const behaviors = {
  platformer: {
    label: 'Platformer controls',
    description: 'Run left and right, jump with up (or Space). Makes the object a dynamic body. For two players, give one arrows and the other WASD.',
    options: { controls: 'arrows + WASD', speed: 220, acceleration: 2400, jump: 560, jumpSound: 'jump' },
    choices: { controls: SCHEMES },
    start(self) {
      if (!usesPhysics(self)) self.body = 'dynamic'
    },
    update(self, game, dt, o, s) {
      const input = game.input
      const { left, right, jump } = keysOf(o)
      const dir = keyAxis(input, left, right)
      self.vx = approach(self.vx || 0, dir * o.speed, o.acceleration * dt)
      if (dir) self.flipX = dir < 0

      // Coyote time and jump buffering make jumping feel fair.
      s.coyote = self.grounded ? 0.1 : Math.max(0, (s.coyote || 0) - dt)
      s.buffer = jump.some(input.pressed) ? 0.12 : Math.max(0, (s.buffer || 0) - dt)
      if (s.buffer > 0 && s.coyote > 0) {
        self.vy = -o.jump
        s.buffer = s.coyote = 0
        game.sound.play(o.jumpSound)
      }
      // Let go of jump early for a shorter hop.
      if (self.vy < 0 && !jump.some(input.down)) self.vy += game.world.gravity * dt
    },
  },

  topdown: {
    label: 'Top-down controls',
    description: 'Moves in 8 directions with no gravity. For two players, give one arrows and the other WASD.',
    options: { controls: 'arrows + WASD', speed: 200 },
    choices: { controls: SCHEMES },
    start(self) {
      if (!usesPhysics(self)) self.body = 'dynamic'
      self.gravityScale = 0
    },
    update(self, game, dt, o) {
      const k = keysOf(o)
      let x = keyAxis(game.input, k.left, k.right)
      let y = keyAxis(game.input, k.up, k.down)
      if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2 }
      self.vx = x * o.speed
      self.vy = y * o.speed
      if (x) self.flipX = x < 0
    },
  },

  patrol: {
    label: 'Patrol left and right',
    description: 'Walks back and forth from its start position. Turns around at walls too.',
    options: { speed: 100, distance: 160 },
    start(self, game, o, s) {
      s.left = self.x
      s.dir = 1
    },
    update(self, game, dt, o, s) {
      const blocked = s.lastX !== undefined && Math.abs(self.x - s.lastX) < 0.01
      if (self.x >= s.left + o.distance || (blocked && s.dir > 0)) s.dir = -1
      else if (self.x <= s.left || (blocked && s.dir < 0)) s.dir = 1
      if (usesPhysics(self)) self.vx = s.dir * o.speed
      else self.x += s.dir * o.speed * dt
      self.flipX = s.dir < 0
      s.lastX = self.x
    },
  },

  follow: {
    label: 'Follow',
    description: 'Moves toward the first object with the target tag.',
    options: { targetTag: 'player', speed: 120, stopDistance: 4 },
    update(self, game, dt, o) {
      const target = game.find(o.targetTag)
      if (!target) return
      const a = center(self), b = center(target)
      const falls = self.body === 'dynamic' && (self.gravityScale ?? 1) !== 0
      const dx = b.x - a.x, dy = falls ? 0 : b.y - a.y
      const dist = Math.hypot(dx, dy)
      const speed = dist > o.stopDistance ? o.speed : 0
      const vx = dist ? (dx / dist) * speed : 0
      const vy = dist ? (dy / dist) * speed : 0
      if (usesPhysics(self)) {
        self.vx = vx
        if (!falls) self.vy = vy
      } else {
        self.x += vx * dt
        self.y += vy * dt
      }
      if (vx) self.flipX = vx < 0
    },
  },

  collectible: {
    label: 'Collectible',
    description: 'Disappears when touched and adds to game.vars.score.',
    options: { byTag: 'player', score: 1, sound: 'coin' },
    update(self, game, dt, o) {
      if (!self.touches(o.byTag)) return
      game.vars.score = (game.vars.score || 0) + o.score
      game.sound.play(o.sound)
      game.destroy(self)
    },
  },

  hazard: {
    label: 'Hazard (restart on touch)',
    description: 'Restarts the game when touched.',
    options: { victimTag: 'player', sound: 'lose' },
    update(self, game, dt, o) {
      if (!self.touches(o.victimTag)) return
      game.sound.play(o.sound)
      game.restart()
    },
  },

  cameraFollow: {
    label: 'Camera follows this',
    description: 'Keeps this object near the middle of the screen.',
    options: { smoothing: 8, offsetX: 0, offsetY: 0 },
    update(self, game, dt, o) {
      const c = center(self)
      const tx = c.x + o.offsetX - game.screen.width / 2
      const ty = c.y + o.offsetY - game.screen.height / 2
      const k = o.smoothing > 0 ? Math.min(1, o.smoothing * dt) : 1
      game.camera.x += (tx - game.camera.x) * k
      game.camera.y += (ty - game.camera.y) * k
    },
  },

  shooter: {
    label: 'Shoot at mouse',
    description: 'Hold the mouse button to fire bullets toward the pointer.',
    options: { bulletSpeed: 600, perSecond: 6, hitTag: 'enemy', sound: 'shoot', bulletColor: '#ffe066' },
    update(self, game, dt, o, s) {
      s.wait = Math.max(0, (s.wait || 0) - dt)
      const m = game.input.mouse
      if (!m.down || s.wait > 0) return
      s.wait = 1 / Math.max(0.1, o.perSecond)
      const c = center(self)
      const angle = Math.atan2(m.y - c.y, m.x - c.x) * 180 / Math.PI
      game.spawn({
        name: 'bullet', x: c.x - 4, y: c.y - 4, w: 8, h: 8, color: o.bulletColor,
        behaviors: [{ type: 'projectile', speed: o.bulletSpeed, angle, hitTag: o.hitTag, life: 2, hitSound: 'hit' }],
      })
      game.sound.play(o.sound)
    },
  },

  projectile: {
    label: 'Projectile',
    description: 'Flies in a direction, destroys the first object with the hit tag, stops at static bodies.',
    options: { speed: 500, angle: 0, hitTag: 'enemy', life: 2, hitSound: 'hit' },
    update(self, game, dt, o, s) {
      const rad = o.angle * Math.PI / 180
      self.x += Math.cos(rad) * o.speed * dt
      self.y += Math.sin(rad) * o.speed * dt
      s.age = (s.age || 0) + dt
      const target = self.touches(o.hitTag)
      if (target) {
        game.destroy(target)
        game.sound.play(o.hitSound)
      }
      const wall = self.touching().some((b) => b.body === 'static' && !b.sensor)
      if (target || wall || s.age > o.life) game.destroy(self)
    },
  },

  rotate: {
    label: 'Spin',
    description: 'Rotates constantly (visual only; collisions stay box-shaped).',
    options: { degreesPerSecond: 90 },
    update(self, game, dt, o) {
      self.angle = ((self.angle || 0) + o.degreesPerSecond * dt) % 360
    },
  },

  bob: {
    label: 'Float up and down',
    description: 'Gently bobs in place. Good for pickups.',
    options: { height: 6, speed: 3 },
    start(self, game, o, s) {
      s.baseY = self.y
    },
    update(self, game, dt, o, s) {
      self.y = s.baseY + Math.sin(game.time * o.speed) * o.height
    },
  },

  pickup: {
    label: 'Pick up (held item)',
    description: 'An item lying in the world. Touching it puts it in the hand of the one who touched it, where it follows them and turns with them. If they have the Inventory preset it goes into a free slot instead (and stays on the ground when every slot is full). Press the drop key to put it down. Pair with Swing weapon.',
    options: { byTag: 'player', handX: 12, handY: 4, dropKey: 'KeyQ', pickSound: 'powerup' },
    choices: { dropKey: ['KeyQ', 'KeyG', 'KeyE', 'KeyR', 'none'] },
    start(self, game, o) {
      self.hand = { x: o.handX, y: o.handY } // where an inventory holds it too
    },
    update(self, game, dt, o) {
      self.hand = { x: o.handX, y: o.handY }
      if (self.parent) {
        const holder = self.attach?.to
        if (holder?.inventory) return // the inventory's own keys drop it
        if (o.dropKey !== 'none' && game.input.pressed(o.dropKey)) putDown(self, holder, game)
        return
      }
      // Just dropped: not picked up again by the same one at once (see canPickUp).
      canPickUp(self, null, game) // forgets who dropped it once they have stepped off
      const holder = self.touching().find((b) => b.tag === o.byTag && canPickUp(self, b, game))
      if (!holder) return
      if (holder.inventory) {
        if (!holder.inventory.add(self)) return // full
      } else holdInHand(self, holder, game)
      game.sound.play(o.pickSound)
    },
  },

  inventory: {
    label: 'Inventory (carry items)',
    description: 'Lets this character carry several items and hold one of them. Items with the Pick up preset go into a free slot when touched. The item in the selected slot is held in the hand, the others are put away. Keys 1 to 9 pick a slot, the switch key goes to the next one, the drop key puts the held item down. Items attached to this object in the scene are in the inventory from the start. Show it on screen with UI → Inventory bar. Scripts: self.inventory (see Docs → Inventory).',
    options: { ...INVENTORY_DEFAULTS },
    choices: { switchKey: SWITCH_KEYS, dropKey: DROP_KEYS },
    start(self, game, o) {
      self.inventory = createInventory(self, game, o)
    },
    update(self, game, dt, o, s) {
      if (!s.ready) {
        // What it starts with: items attached to it in the scene. (They exist by now; the first step comes after every start.)
        s.ready = true
        for (const item of game.objects) {
          if (item.hand && item.attach?.to === self && !item.dead) self.inventory.add(item)
        }
      }
      inventoryKeys(self.inventory, game, o)
    },
  },

  swing: {
    label: 'Swing weapon',
    description: 'For a held item (attached to a character, or picked up): swings in an arc when the key is pressed, around its pivot (put the pivot on the handle). Hits objects with the hit tag: each hit takes damage from their hp (1 if they have none) and pushes them back; at 0 they are destroyed. The holder plays its attack animation if its drawing has one.',
    options: { key: 'KeyX', arc: 120, time: 0.25, hitTag: 'enemy', damage: 1, knockback: 300, swingSound: 'swing', hitSound: 'hit', holderAnimation: 'attack' },
    choices: { key: ['KeyX', 'KeyZ', 'KeyC', 'KeyF', 'KeyJ', 'KeyK', 'Enter', 'ShiftLeft', 'mouse click'] },
    update(self, game, dt, o, s) {
      const holder = self.attach?.to
      const face = (holder ?? self).flipX ? -1 : 1
      if (s.t === undefined) {
        self.swinging = false
        const go = o.key === 'mouse click' ? game.input.mouse.clicked : game.input.pressed(o.key)
        if (!go || !holder) return // only swings while held
        s.t = 0
        s.base = self.angle || 0
        s.face = face
        s.hit = new Set()
        self.swinging = true
        game.sound.play(o.swingSound)
        if (o.holderAnimation) holder.play?.(o.holderAnimation)
      }
      s.t += dt
      const done = s.t >= o.time
      // From raised behind to swung down in front; mirrored when facing left.
      const p = Math.min(1, s.t / Math.max(0.01, o.time))
      const base = s.base * (face === s.face ? 1 : -1) // the holder turned around mid-swing
      self.angle = done ? base : base + face * (-0.6 + p) * o.arc
      for (const target of game.findAll(o.hitTag)) {
        if (target === holder || target === self || s.hit.has(target) || !overlaps(sweptBox(self), target)) continue
        s.hit.add(target)
        target.hp = (target.hp ?? 1) - o.damage
        game.sound.play(o.hitSound)
        if (o.knockback) {
          target.vx = Math.sign(center(target).x - center(holder ?? self).x || face) * o.knockback
          target.vy = Math.min(target.vy || 0, -o.knockback * 0.4)
        }
        if (target.hp <= 0) game.destroy(target)
        else target.play?.('hurt')
      }
      if (done) {
        s.t = undefined
        self.swinging = false
      }
    },
  },

  button: {
    label: 'Button action',
    description: 'Does something when clicked, no code needed. "start game": the game waits (paused) until this is clicked, then hides it and everything tagged menu tag.',
    options: { action: 'add to variable', variable: 'score', amount: 1, targetObject: '', menuTag: 'menu', clickSound: 'blip' },
    choices: { action: ['start game', 'add to variable', 'set variable', 'show object', 'hide object', 'toggle object', 'restart game', 'nothing'] },
    // The runtime asks this when the game starts: a start button means "wait for it".
    startsGame: (o) => o.action === 'start game',
    start(self) {
      self.button ??= true
    },
    click(self, game, o) {
      game.sound.play(o.clickSound)
      const target = game.byName(o.targetObject) ?? game.objects.find((b) => b.id === o.targetObject)
      switch (o.action) {
        case 'add to variable': game.vars[o.variable] = (Number(game.vars[o.variable]) || 0) + o.amount; break
        case 'set variable': game.vars[o.variable] = o.amount; break
        case 'show object': if (target) target.hidden = false; break
        case 'hide object': if (target) target.hidden = true; break
        case 'toggle object': if (target) target.hidden = !target.hidden; break
        case 'restart game': game.restart(); break
        case 'start game':
          game.resume()
          self.hidden = true
          if (o.menuTag) game.findAll(o.menuTag).forEach((b) => { b.hidden = true })
          break
      }
    },
  },
}

/** Every key an object's presets listen to (to warn when two players share keys). */
export function controlKeys(list = []) {
  const keys = new Set()
  for (const entry of list) {
    if (!behaviors[entry.type]?.choices?.controls) continue
    Object.values(keysOf(behaviorOptions(entry))).flat().forEach((k) => keys.add(k))
  }
  return keys
}

/** Options for a preset on an object, with defaults filled in. */
export const behaviorOptions = (entry) => ({ ...behaviors[entry.type]?.options, ...entry })
