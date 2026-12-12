// Preset scripts. Add any of these to an object in the Inspector and tune their options;
// an object can have several presets plus its own custom script.
//
// Each preset can define:
//   start(self, game, options, state)
//   update(self, game, dt, options, state)
//   collide(self, other, game, options, state)   // when a physics contact begins
// `options` come from the Inspector (the `options` object below gives their defaults).
// `state` is a private object per preset per object, for remembering things between frames.
//
// Option naming: names ending in "Sound" get a sound picker, names ending in "Tag" a tag picker.

const approach = (value, target, amount) =>
  value < target ? Math.min(value + amount, target) : Math.max(value - amount, target)

const keyAxis = (input, minus, plus) =>
  (plus.some(input.down) ? 1 : 0) - (minus.some(input.down) ? 1 : 0)

const LEFT = ['ArrowLeft', 'KeyA'], RIGHT = ['ArrowRight', 'KeyD']
const UP = ['ArrowUp', 'KeyW'], DOWN = ['ArrowDown', 'KeyS']
const JUMP = ['Space', 'ArrowUp', 'KeyW']

const center = (o) => ({ x: o.x + o.w / 2, y: o.y + o.h / 2 })
const usesPhysics = (o) => o.body === 'dynamic' || o.body === 'kinematic'

export const behaviors = {
  platformer: {
    label: 'Platformer controls',
    description: 'Arrows or A/D to run, Space/W/Up to jump. Makes the object a dynamic body. Tag floors and walls with a static body.',
    options: { speed: 220, acceleration: 2400, jump: 560, jumpSound: 'jump' },
    start(self) {
      if (!usesPhysics(self)) self.body = 'dynamic'
    },
    update(self, game, dt, o, s) {
      const input = game.input
      const dir = keyAxis(input, LEFT, RIGHT)
      self.vx = approach(self.vx || 0, dir * o.speed, o.acceleration * dt)
      if (dir) self.flipX = dir < 0

      // Coyote time and jump buffering make jumping feel fair.
      s.coyote = self.grounded ? 0.1 : Math.max(0, (s.coyote || 0) - dt)
      s.buffer = JUMP.some(input.pressed) ? 0.12 : Math.max(0, (s.buffer || 0) - dt)
      if (s.buffer > 0 && s.coyote > 0) {
        self.vy = -o.jump
        s.buffer = s.coyote = 0
        game.sound.play(o.jumpSound)
      }
      // Let go of jump early for a shorter hop.
      if (self.vy < 0 && !JUMP.some(input.down)) self.vy += game.world.gravity * dt
    },
  },

  topdown: {
    label: 'Top-down controls',
    description: 'Arrows or WASD move in 8 directions with no gravity.',
    options: { speed: 200 },
    start(self) {
      if (!usesPhysics(self)) self.body = 'dynamic'
      self.gravityScale = 0
    },
    update(self, game, dt, o) {
      let x = keyAxis(game.input, LEFT, RIGHT)
      let y = keyAxis(game.input, UP, DOWN)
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
}

/** Options for a preset on an object, with defaults filled in. */
export const behaviorOptions = (entry) => ({ ...behaviors[entry.type]?.options, ...entry })
