// Starting points for custom scripts. Insert one, then change anything.
// For ready-made behavior with no code, use the presets in the Inspector instead.
export const templates = {
  'Empty script': `// Runs once when the game starts.
function start(self, game) {
}

// Runs 60 times a second. dt is the time step in seconds.
function update(self, game, dt) {
}

// Runs when this object starts touching another physics body.
function onCollide(self, other, game) {
}`,

  'Move with velocity (needs a body)': `// Physics moves the object by vx / vy (pixels per second)
// and stops it at static bodies. Set Body to dynamic in the Inspector.
function start(self) {
  self.gravityScale = 0
}

function update(self, game, dt) {
  const i = game.input
  self.vx = (i.down('KeyD') - i.down('KeyA')) * 200
  self.vy = (i.down('KeyS') - i.down('KeyW')) * 200
}`,

  'Jump with sound': `// Needs a dynamic body. self.grounded is true when standing on something.
function update(self, game, dt) {
  const i = game.input
  self.vx = (i.down('ArrowRight') - i.down('ArrowLeft')) * 220
  if (self.grounded && i.pressed('Space')) {
    self.vy = -550
    game.sound.play('jump')
  }
}`,

  'Collision events': `function onCollide(self, other, game) {
  if (other.tag === 'enemy') {
    game.sound.play('hit')
    game.destroy(other)
    game.vars.score = (game.vars.score || 0) + 10
  }
}`,

  'Button click': `// For a button (Add UI > Button). Runs when it is clicked.
function onClick(self, game) {
  game.sound.play('blip')
  game.vars.score = (game.vars.score || 0) + 1
  const banner = game.byName('Banner')
  if (banner) banner.hidden = !banner.hidden
}`,

  'Background music': `// Import a sound in the Sounds panel, then use its name here.
function start(self, game) {
  game.sound.music('my-song', { volume: 0.4 })
}`,

  'Spawner': `// Drops a bouncy ball every second.
function update(self, game, dt) {
  self.wait = (self.wait || 0) - dt
  if (self.wait > 0) return
  self.wait = 1
  game.spawn({
    x: self.x + Math.random() * self.w, y: self.y, w: 16, h: 16,
    color: '#ff9340', body: 'dynamic', bounce: 0.7,
    behaviors: [{ type: 'collectible' }],
  })
}`,

  'Animate when moving': `// For a sprite sheet: set Frames in the Inspector and fps to 0, then pick frames here.
function update(self, game, dt) {
  const moving = Math.abs(self.vx || 0) > 5
  self.frame = moving ? 1 + Math.floor(game.time * 10) % (self.frames - 1) : 0
}`,

  'Day and night': `// Put this on any one object: the world slowly turns to night and back (a full day every 60 seconds).
function update(self, game, dt) {
  const day = (game.time / 60) * Math.PI * 2
  game.world.darkness = 0.45 - 0.45 * Math.cos(day) // 0 at noon, 0.9 at midnight
}`,

  'Lamp that lights up near the player': `// Give this object a light radius in the Inspector. It fades in when the player comes close.
function update(self, game, dt) {
  const player = game.find('player')
  if (!player) return
  const near = Math.hypot(player.x - self.x, player.y - self.y) < 150
  self.lightBrightness = Math.max(0, Math.min(1, (self.lightBrightness ?? 0) + (near ? 2 : -2) * dt))
}`,

  'Door that needs a key': `// On a door (static body). Opens when the player touches it carrying an item named Key, and uses the key up.
// The player needs the Inventory preset; the key needs the Pick up preset.
function update(self, game, dt) {
  const player = self.touches('player')
  if (!player?.inventory?.has('Key')) return
  player.inventory.remove('Key')
  game.sound.play('powerup')
  game.destroy(self)
}`,

  'Drink a potion': `// On the player (with the Inventory preset). Press H while holding an item tagged potion: +1 hp, and it is gone.
function update(self, game, dt) {
  const held = self.inventory?.held
  if (game.input.pressed('KeyH') && held?.tag === 'potion') {
    self.hp = (self.hp ?? 3) + 1
    self.inventory.remove(held)
    game.sound.play('powerup')
  }
}`,

  'Attack animation on a key': `// For a drawing with an "attack" animation: plays it once, then back to walking and standing.
function update(self, game, dt) {
  if (game.input.pressed('KeyX') && self.anim !== 'attack') {
    self.play('attack')
    game.sound.play('swing')
  }
}`,
}

// Shown next to scripts as a reminder of what is available.
export const quickReference = `self.x, y, w, h, angle, color, text
self.vx, vy        velocity (px/s)
self.grounded      standing on something
self.touches(tag)  touching object or null
self.frame         sprite sheet frame
self.animation     drawing's animation: 'auto' or a name
self.play('attack') play an animation once
self.light, glow   light radius, halo 0..1
self.inventory.held / has('Key') / drop()
self.clicked()     clicked this frame (buttons)
function onClick(self, game)  runs when clicked
self.hidden        hide or show it
text "Score: {score}"  shows game.vars.score

game.input.down('KeyA') / pressed('Space')
game.input.mouse.x / y / down / clicked
game.sound.play('jump', { volume, pitch })
game.sound.music('name')
game.find(tag) / findAll(tag) / byName(n)
game.spawn({...}) / destroy(obj)
game.attach(child, parent) / detach(child)
game.vars  game.camera  game.world.gravity / darkness
game.restart()  game.pause() / resume()`
