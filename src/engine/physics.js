// Axis-aligned box physics for 2D games.
//
// Every object has a `body` type:
//   'none'      not part of physics (decoration, UI text)
//   'static'    never moves; things collide with it (floors, walls)
//   'kinematic' moves only by its own vx / vy, ignores gravity, pushes dynamic bodies (moving platforms)
//   'dynamic'   falls with gravity, gets blocked by everything solid (players, crates)
// A body with `sensor: true` reports collisions but does not block anything (pickups, triggers).
//
// Rotation is visual only: collisions always use the unrotated box.

export const BODY_TYPES = ['none', 'static', 'kinematic', 'dynamic']

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

// How far a would have to move along one axis to stop overlapping b.
const depth = (a, b, axis) => {
  const [pos, size] = axis === 'x' ? ['x', 'w'] : ['y', 'h']
  return Math.min(a[pos] + a[size] - b[pos], b[pos] + b[size] - a[pos])
}

// Pinned (HUD) objects live on the screen, not in the world, so they never collide. Neither do items put away in
// an inventory (stored).
const isBody = (o) => !o.dead && !o.pinned && !o.stored && o.body && o.body !== 'none'
// Something carried by a moving character (a held sword, a hat) follows them instead of moving by itself, and
// does not block anything: otherwise it would shove its own holder. It still reports what it touches.
const carried = (o) => !!o.attach && o.attach.to?.body === 'dynamic'
const isSolid = (o) => isBody(o) && !o.sensor && !carried(o)

// Called before scripts run, so physics can tell how far a script moved an object this step.
export function rememberPositions(objects) {
  for (const o of objects) {
    o.prevX = o.x
    o.prevY = o.y
  }
}

// Push `o` out of `s` along one axis. `dir` is the direction o was moving on that axis.
function separate(o, s, axis, dir) {
  const [pos, size, vel] = axis === 'x' ? ['x', 'w', 'vx'] : ['y', 'h', 'vy']
  if (dir === 0) {
    // Not moving on this axis (something moved into us): leave by the shortest way.
    const before = o[pos] + o[size] - s[pos]
    const after = s[pos] + s[size] - o[pos]
    dir = before < after ? 1 : -1
  }
  if (dir > 0) o[pos] = s[pos] - o[size]
  else o[pos] = s[pos] + s[size]
  const bounce = o.bounce ?? 0
  if (Math.sign(o[vel]) === dir || o[vel] === 0) o[vel] = -o[vel] * bounce
  if (Math.abs(o[vel]) < 1) o[vel] = 0
  return dir
}

export function stepPhysics(objects, world, dt) {
  const bodies = objects.filter(isBody)
  const solids = bodies.filter(isSolid)
  const touching = new Set()
  const touch = (a, b) => touching.add(a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`)

  // Kinematic bodies first, so dynamic bodies react to where platforms are now.
  for (const o of bodies) {
    if (o.body !== 'kinematic' || carried(o)) continue
    o.x += (o.vx || 0) * dt
    o.y += (o.vy || 0) * dt
  }

  for (const o of bodies) {
    if (o.body !== 'dynamic' || carried(o)) continue
    o.vx ||= 0
    o.vy ||= 0

    // Ride along with the platform we stood on last step.
    // The carry is not the body's own movement, so it does not count toward its direction below.
    let fromX = o.prevX, fromY = o.prevY
    const ground = o.ground
    if (ground && !ground.dead && ground.body === 'kinematic') {
      const cx = ground.x - ground.prevX, cy = ground.y - ground.prevY
      o.x += cx
      o.y += cy
      fromX += cx
      fromY += cy
    }

    o.vy += world.gravity * (o.gravityScale ?? 1) * dt
    const max = world.maxFall ?? 2000
    if (o.vy > max) o.vy = max

    const targetX = o.x + o.vx * dt
    const targetY = o.y + o.vy * dt
    const dirX = Math.sign(targetX - fromX)
    const dirY = Math.sign(targetY - fromY)

    o.grounded = false
    o.ground = null
    if (o.sensor) {
      o.x = targetX
      o.y = targetY
      continue
    }

    // Move on X, then on Y, so sliding along walls and floors works.
    o.x = targetX
    for (const s of solids) {
      if (s === o || !overlap(o, s)) continue
      // Not moving sideways (something moved into us): leave it to the Y pass when that is the shorter way out.
      if (dirX === 0 && depth(o, s, 'y') < depth(o, s, 'x')) continue
      separate(o, s, 'x', dirX)
      touch(o, s)
    }
    o.y = targetY
    for (const s of solids) {
      if (s === o || !overlap(o, s)) continue
      const dir = separate(o, s, 'y', dirY)
      if (dir > 0) {
        o.grounded = true
        o.ground = s
      }
      touch(o, s)
    }

    if (o.grounded) {
      const friction = o.friction ?? 0
      o.vx *= Math.max(0, 1 - friction * 20 * dt)
      if (Math.abs(o.vx) < 1) o.vx = 0
    }
  }

  // Sensors, and bodies resting exactly against each other, still count as touching.
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]
      if (a.body === 'static' && b.body === 'static') continue
      if (overlap(a, b) || (a.ground === b || b.ground === a)) touch(a, b)
    }
  }
  return touching
}
