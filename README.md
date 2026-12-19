# Wedom Engine

A small browser-based 2D game engine and editor (React + Pixi.js).

The editor is for computers (keyboard and mouse): on phones and tablets it shows a notice instead
(`src/device.js`). Games exported from it still play on phones.

```
npm install
npm run dev
```

## Features

- **Textures**: import images in the left panel, then pick one per object. Sprites stay sharp
  (pixel art mode). Images can stretch, **tile**, or be a **sprite sheet strip** (`frames` + `fps`). Objects can be flipped.
- **Pixel editor and animation**: draw characters, weapons and items, with named animations (`idle`, `walk`, `jump`...)
  that switch by themselves as the object moves, and held weapons that swing. See [docs/ANIMATION.md](docs/ANIMATION.md).
- **Lighting**: make the world dark, give objects lights (radius, color, flicker) and glows. See [docs/LIGHTING.md](docs/LIGHTING.md).
- **Maps**: a mini map or a full map (opened with a key) that shows tagged areas, the player and what is on screen,
  optionally revealed as you explore. See [docs/MAP.md](docs/MAP.md).
- **Inventory**: characters carry several items, hold one in the hand and switch with 1-9 or E; an inventory bar shows
  the slots. See [docs/INVENTORY.md](docs/INVENTORY.md).
- **Sound**: built-in retro effects (`jump`, `coin`, `hit`, `shoot`, `explosion`, `powerup`, `blip`, `lose`) plus imported sound files.
  `game.sound.play('name', { volume, pitch })`, `game.sound.music('name')`.
- **Physics**: box collisions with `static`, `kinematic` and `dynamic` bodies, gravity, bounce, friction,
  sensors, moving platforms that carry riders, and `onCollide` events.
- **Scripts**: give each object any number of **preset scripts** (platformer, top-down, patrol, follow,
  collectible, hazard, camera follow, shooter, spin, bob) and/or a **custom script**.

## Custom scripts

```js
function start(self, game) {}                // once, when the game starts
function update(self, game, dt) {}           // 60 times a second
function onCollide(self, other, game) {}     // when a physics contact begins
```

| On `self` | |
|---|---|
| `x y w h angle color opacity text` | look and position |
| `vx vy` | velocity in px/s (moved by physics if the object has a body) |
| `grounded`, `ground` | standing on something, and what |
| `touches(tag)`, `touching()` | overlapping / pressed-against objects |
| `frame`, `flipX` | sprite sheet frame, mirroring |

| On `game` | |
|---|---|
| `input.down(code)`, `input.pressed(code)`, `input.mouse` | keyboard (`KeyA`, `Space`, `ArrowLeft`…) and mouse |
| `sound.play(name, opts)`, `sound.music(name)` | audio |
| `find(tag)`, `findAll(tag)`, `byName(name)` | look up objects |
| `spawn(props)`, `destroy(obj)`, `restart()` | create and remove |
| `vars`, `camera`, `world.gravity`, `time`, `screen` | shared state |

## Code layout

- `src/engine/physics.js`: collision and bodies
- `src/engine/audio.js`: Web Audio sound effects and files
- `src/engine/renderer.js`: Pixi drawing, textures, tiling, sprite sheets
- `src/engine/minimap.js`: maps (see [docs/MAP.md](docs/MAP.md))
- `src/device.js`, `src/MobileNotice.jsx`: phones and tablets get a notice instead of the editor
- `src/engine/inventory.js`: inventories and the inventory bar (see [docs/INVENTORY.md](docs/INVENTORY.md))
- `src/engine/lighting.js`: darkness, lights and glows (see [docs/LIGHTING.md](docs/LIGHTING.md))
- `src/engine/sheets.js`: named animations of drawings (see [docs/ANIMATION.md](docs/ANIMATION.md))
- `src/PixelEditor.jsx`, `src/pixels.js`: the pixel editor and how drawings are saved
- `docs/`: guides; `docs/ANIMATION.md`, `docs/LIGHTING.md` and `docs/MAP.md` are also shown on the in-app Docs page
- `src/engine/behaviors.js`: preset scripts (add new presets here)
- `src/engine/runtime.js`: runs scripts, presets and physics each step
- `src/engine/templates.js`: custom-script starting points
- `src/project.js`: saving, loading and the demo level
- `src/App.jsx`, `Stage.jsx`, `Inspector.jsx`, `AssetPanel.jsx`: the editor UI
