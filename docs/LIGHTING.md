# Lighting

Make your game dark, then light it up: a lantern the player carries, torches on the walls, a glowing coin.

There are two parts:

| Part | Where | What it does |
|---|---|---|
| Darkness | **World** in the left panel | Darkens the whole level, in the color you pick |
| Lights and glow | **Light** in the Inspector of any object | Lights up the dark around the object, or gives it a soft halo |

## Making the game dark

Under **World** in the left panel, drag **darkness**:

- 0% is normal daylight (no darkness at all).
- 50% is dusk: everything is still easy to see.
- 85% is night: only lit places are clear.
- 100% is pitch dark: anything without light is black.

**dark color** sets the color of the dark. Night blue (the default) feels like moonlight; dark purple feels magical; dark
brown feels like a cave or a dungeon; black is plain darkness.

Things on the screen, like the score, buttons and banners, are never darkened, as long as they are pinned to the screen
(everything from the **UI** menu is).

## Giving an object light

Select the object and find **Light** in the Inspector.

| Setting | What it does |
|---|---|
| light radius | How far the light reaches, in pixels. 0 means no light. 150 lights up a room around a player; 60 is a candle. |
| light color | The color of the light. Warm yellow for torches and lamps, white for flashlights, blue or green for magic. |
| brightness | 0 to 1. 1 is full light; lower is dimmer. |
| glow | 0 to 1. A soft halo around the object itself. |
| flicker | The light and glow waver like a flame. Good for torches, candles and fire. |

Lights move with their object. Give the player a light and it lights its way wherever it goes; attach a torch to the player
and the torch carries the light.

Lights only show where it is dark: with darkness at 0%, a light radius does nothing you can see. Colored light tints what it
shines on, so a red light in the dark makes things around it reddish. Where two lights overlap, they add up.

## Making an object glow

**glow** puts a soft, bright halo around an object. Unlike a light, a glow shows even in daylight, so it works for things
that should catch the eye: coins, gems, power-ups, magic orbs, a door that is open.

The halo takes the **light color** (or the object's own color if it has none) and is about twice the object's size. Use glow
with a light radius for something that shines and lights up its surroundings, like a lamp, or alone for something that just
sparkles.

## Ideas

| You want | Try |
|---|---|
| A player with a lantern | darkness 85%; player light radius 170, light color warm white |
| Torches on a dungeon wall | dark color dark brown, darkness 90%; torches with light radius 120, orange light, glow 0.5, flicker |
| A glowing coin | glow 0.7, light color gold. Add light radius 80 in dark levels |
| Fireflies | small objects with glow 1, light color pale green, the Float up and down preset |
| A spooky forest | dark color dark green, darkness 75% |
| A light where there is no object | a small object with opacity 0 and a light radius: it lights up the dark but is not seen |

## Changing light from scripts

All the settings can change while the game runs. For objects:

```js
function update(self, game, dt) {
  // pulse: the light grows and shrinks once a second
  self.light = 120 + 30 * Math.sin(game.time * Math.PI * 2)
}
```

| In scripts | What it is |
|---|---|
| `self.light` | Light radius in pixels (0: no light) |
| `self.lightColor` | Light color, like `'#ffcc40'` |
| `self.lightBrightness` | 0 to 1 |
| `self.glow` | Halo, 0 to 1 |
| `self.flicker` | `true` to waver like a flame |
| `game.world.darkness` | How dark the world is, 0 to 1 |
| `game.world.darkColor` | The color of the dark |

A day that turns into night and back:

```js
// on any one object
function update(self, game, dt) {
  const day = (game.time / 60) * Math.PI * 2 // one day every 60 seconds
  game.world.darkness = 0.45 - 0.45 * Math.cos(day)
}
```

A lamp that switches on when the player gets close (give it a light radius first):

```js
function update(self, game, dt) {
  const player = game.find('player')
  if (!player) return
  const near = Math.hypot(player.x - self.x, player.y - self.y) < 150
  self.lightBrightness = near ? 1 : 0
}
```

Both are in the script templates too: **Day and night** and **Lamp that lights up near the player**.

## Building in the dark

When the world is dark, the editor shows it as the game will look. To light everything up while you place things, click the
**moon** button in the zoom bar at the bottom of the scene; click the **sun** to see the darkness again. It only changes the
editor, not the game.

## Fixing problems

| Problem | Try |
|---|---|
| My light does nothing | Turn up **darkness** under World: lights only show in the dark. Check the light radius is more than 0. |
| Everything is black | Darkness is at 100% and nothing has light. Lower darkness or add lights. |
| The score went dark | Pin it to the screen (**pin to screen** under Anchor in the Inspector). |
| The light is in the wrong place | It shines from the middle of the object. Use a small invisible object (opacity 0) attached to the character as a light, and place that where you want. |
| The glow is too big | Glow is about twice the object's size. Make the object smaller, or lower glow. |
| Hidden objects don't shine | Hidden objects give no light or glow. Use opacity 0 for an invisible light. |

## Under the hood

This part is for people changing the engine itself. Lighting lives in `src/engine/lighting.js`.

- **The light map.** Every frame, a picture the size of the canvas is filled with the darkness color (white mixed with
  `darkColor` by `darkness`). Each light adds a soft circle of its color to it, with additive blending. The picture is laid
  over the world with **multiply** blending: white leaves the world as it is, dark colors darken it, colored light tints it.
- **Glows** are soft circles added on top of the light map (additive blending), so they shine in the dark and in daylight.
- **Layers.** The renderer stacks: grid, world, light map, glows, screen (pinned) objects, editor overlay. Pinned objects are
  above the light map, so they are never darkened.
- **Where lights are.** Each light sits at its object's middle on the canvas, taken from the drawn sprite, so turned, attached
  and pinned objects are placed right. Opacity scales the glow but not the light, so an invisible object (opacity 0) can still be a light. Flicker multiplies both by a small wobble that is
  different for every object.
- **Settings.** `world.darkness` and `world.darkColor` are saved with the project (defaults in `src/project.js`). While
  playing, the renderer reads `game.world`, so scripts can change them. Object settings are ordinary object fields.
- **Thumbnails.** The main menu draws the same idea in SVG: a darkness rectangle with a mask that has soft holes at the lights.
