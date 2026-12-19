# Animation

Wedom Engine can animate objects in three ways:

| Way | What you make | How it moves |
|---|---|---|
| Built-in characters | Nothing: pick a look in the Inspector | Switches pictures by itself from what the object is doing |
| Drawings | Draw frames in the pixel editor, grouped into named animations | Picks `idle`, `walk`, `jump`... by itself, or plays the one you choose |
| Sprite sheets | Import an image with every frame side by side in one row | Loops all the frames, or a script picks the frame |

Drawings are the most flexible, so most of this page is about them.

## Frames and animations

An animation is a few pictures shown one after another, like a flip book. Each picture is a **frame**. A walk can be as
little as 2 frames (legs apart, legs together); 4 to 6 frames look smoother.

A drawing can hold several animations, each with its own name and frames. A character drawing might have:

| Animation | Frames | Speed | Repeat |
|---|---|---|---|
| `idle` | 2: breathing in and out | 4 fps | on |
| `walk` | 4: a step with each leg | 10 fps | on |
| `jump` | 1: legs tucked up | 8 fps | off |
| `attack` | 3: raise, swing, follow through | 12 fps | off |

**Speed** is in frames per second (fps): at 10 fps each frame shows for a tenth of a second. **Repeat** on loops the
animation; off plays it once and stays on the last frame.

## Drawing an animation

1. Under **Images** in the left panel, click **New drawing**. It starts with one animation called `idle`, with one frame.
2. Draw the first frame. Draw characters **facing right**: the game mirrors them when they walk left.
3. Click **Duplicate** under the frames to copy the frame, then change the copy a little: move a leg, blink an eye.
   Click **＋** (or press N) instead for an empty frame.
4. Keep **onion skin** on (O): it shows the previous frame faintly under the one you are drawing, so things line up.
5. Watch the **preview** on the right. Set the **Speed** until it feels right.
6. Click **＋ Animation** above the frames to start the next animation. It is named after the next useful name (`walk`,
   `run`, `jump`...) and starts from a copy of the frame on screen, so the character looks the same. Rename it in the
   **Name** field.
7. **Save** (Ctrl+S). The drawing appears under Images. Pick it under **Texture** in the Inspector of any object.

To change a drawing later, click the pencil next to it under Images. Objects that use it show the new version.

| Key | Does |
|---|---|
| Left / Right | Previous / next frame |
| Up / Down | Previous / next animation |
| N | New empty frame after this one |
| O | Onion skin on or off |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Ctrl+S | Save |
| Esc | Close (asks first if there are unsaved changes) |

Names ignore capitals and spaces around them: `Walk` and `walk` are the same. New animations called `jump`, `attack`,
`hurt` or `die` start with Repeat off, because those usually play once. If two animations share a name, the editor warns
you and only the first one plays.

## Automatic switching

With **animation** on *Auto* in the Inspector (the default), an object picks its animation from what it is doing, every frame:

| The object is | It plays |
|---|---|
| In the air, going up | `jump` (or `fall` if there is no `jump`) |
| In the air, coming down | `fall` (or `jump` if there is no `fall`) |
| Moving | the first of `walk`, `run`, `move`, `fly` that the drawing has |
| Standing still | `idle`, or the first animation if there is no `idle` |

- **In the air** only counts for objects with a **dynamic** body that gravity pulls on. Platformer controls make the
  object dynamic for you.
- **Moving** means going sideways faster than 15 pixels per second. Objects that don't fall (top-down players, flyers) also
  count moving up or down.
- An animation always **starts from its first frame** when the object switches to it.
- Movement presets (Platformer, Top-down, Patrol, Follow) turn the object to face the way it moves, by setting `flipX`.

A drawing doesn't need all the names. With only `idle` and `walk`, the character walks when moving and stands otherwise,
in the air too.

In the editor, objects show the first frame of the animation they start with: `idle`, or the one picked in the Inspector.

## Choosing the animation yourself

**In the Inspector:** set **animation** to a name to play that one all the time, whatever the object does. *Auto* goes back
to switching by itself.

**In a script**, the same setting is `self.animation`:

```js
function update(self, game, dt) {
  // show "crouch" while Down is held, otherwise switch automatically
  self.animation = game.input.down('ArrowDown') ? 'crouch' : 'auto'
}
```

A name the drawing doesn't have counts as `'auto'`.

**To play an animation once**, use `self.play(name)`. It plays from the first frame to the last (even if Repeat is on),
then goes back to whatever `self.animation` says:

```js
function update(self, game, dt) {
  if (game.input.pressed('KeyX') && self.anim !== 'attack') {
    self.play('attack')
    game.sound.play('swing')
  }
}
```

`self.play` returns `false` if the drawing has no animation with that name. Calling it again restarts the animation.

**To find out what is playing**, read `self.anim`: the name of the animation on screen now, in small letters.

```js
function update(self, game, dt) {
  // the attack only hurts enemies while it is playing
  if (self.anim === 'attack') {
    const enemy = self.touches('enemy')
    if (enemy) game.destroy(enemy)
  }
}
```

| In scripts | What it is |
|---|---|
| `self.animation` | The chosen animation: `'auto'` or a name. Set it to switch. |
| `self.anim` | The animation playing now (read it, don't set it) |
| `self.play('name')` | Play an animation once, then go back to the chosen one |
| `self.frame` | The frame on screen, counted across the whole drawing |

## Weapons and held items

A weapon is a drawing too, held by a character.

1. **Draw the item** facing right, like a sword pointing to the right. Make a box for it and pick the drawing under Texture.
2. **Put it in the hand.** Place it where the character's hand is and set **Attach To** to the character. Put the item's
   **pivot** on its handle: for a sword pointing right, the left-middle square of the pivot grid.
3. **Make it swing.** Add the preset **Swing weapon** to the item. Pressing X swings it in an arc around the pivot.

When the character turns around, the items it holds move to its other side and are mirrored, tilt included: a sword in the
right hand ends up in the left. Untick **turn with parent** on things that should stay as they are, like a health bar above
the head. Text is never mirrored.

**Swing weapon** options:

| Option | Default | Does |
|---|---|---|
| `key` | KeyX | The key that swings (or *mouse click*) |
| `arc` | 120 | How far it swings, in degrees: from raised behind to down in front |
| `time` | 0.25 | How long one swing takes, in seconds |
| `hitTag` | enemy | What it hits |
| `damage` | 1 | Taken from the hit object's `hp`. Objects without `hp` have 1, so one hit destroys them |
| `knockback` | 300 | How hard hit objects are pushed away (pixels per second) |
| `holderAnimation` | attack | The holder plays this animation once per swing, if its drawing has it |
| `swingSound`, `hitSound` | swing, hit | Sounds for the swing and each hit |

Each swing hits each object once. An object that survives a hit plays its `hurt` animation, if it has one. The weapon only
swings while something holds it.

To give an enemy more hit points, set them in its script:

```js
function start(self, game) {
  self.hp = 3
}
```

**Items to find:** instead of attaching the item, leave it in the level and give it **Pick up (held item)** as well as Swing
weapon. Touching it puts it in the hand of whatever touched it (tag `player` by default). `handX` and `handY` say where the
hand is: from the middle of the holder to the item's pivot, as if facing right. Press Q to drop it in front of the holder. To carry
several items and switch between them, give the player the **Inventory** preset (see **Inventory** in the Docs).

## Built-in characters

Objects without an image can use a built-in pixel-art character (pick one under **Texture**, or tag an object `player` or
`enemy` with look on *Auto*). They follow the same idea as drawings, with their own pictures:

| Characters | Animation |
|---|---|
| hero, heroine, knight, ninja, robot | Stand and blink, run while moving, tuck their legs in the air |
| slime, frog | Squish slowly, faster while moving; hop in the air |
| bat, ghost | Flap or ripple all the time |

Picking an image or drawing replaces the character.

## Sprite sheets

A sprite sheet is an imported image with every frame side by side in one row, all the same size. For 4 frames of 16×16,
the image is 64×16. Set **frames** to 4 and **fps** to 8 in the Inspector to loop it.

Sprite sheets have no names, so they don't switch by themselves. Set **fps** to 0 and pick the frame in a script:

```js
// frame 0 = standing, frames 1-3 = walking
function update(self, game, dt) {
  const walking = Math.abs(self.vx) > 5
  self.frame = walking ? 1 + Math.floor(game.time * 10) % 3 : 0
}
```

## Fixing problems

| Problem | Try |
|---|---|
| The character never plays `jump` | It needs a dynamic body (Platformer controls give it one) and animation on *Auto*. Check the spelling of the name. |
| An animation plays once and stops | Its Repeat is off. Turn it on in the pixel editor. |
| The character stays on one animation | The Inspector's animation is set to a name, or a script sets `self.animation` every frame. Set it to *Auto*. |
| `self.play` does nothing | The object's image is an imported picture or sprite sheet, not a drawing with that animation name. |
| The character walks backwards | It was drawn facing left. Flip each frame (the flip button in the pixel editor) and save. |
| The sword turns around the wrong point | Put the sword's pivot on its handle. |
| The sword stays on the same side when turning | Turn on **turn with parent** for the sword. |
| Pixels look blurry | Drawings are always drawn sharp, at your screen's full resolution. For imported images, turn on **pixel art (sharp)** under World. Pixels can look slightly uneven when the game is shown smaller than its real size; the full-screen button gives it more room. |

## Under the hood

This part is for people changing the engine itself.

**How a drawing is stored.** A drawing is an ordinary image asset: one PNG with every frame of every animation side by
side, animations one after another. Next to it, a `pixel` note says where each animation sits:

```js
{
  w: 32, h: 32,   // one frame, in pixels
  frames: 9,      // frames in the whole strip
  fps: 4,         // speed of the first animation
  anims: [
    { name: 'idle',   start: 0, count: 2, fps: 4,  loop: true },
    { name: 'walk',   start: 2, count: 4, fps: 10, loop: true },
    { name: 'attack', start: 6, count: 3, fps: 12, loop: false },
  ],
}
```

Drawings saved before animations had names have no `anims`; they count as one looping `idle` over all their frames. The
pixel editor (`src/PixelEditor.jsx`) splits the strip back into animations when it opens one, and `src/pixels.js` packs it
again on save. A saved edit gets a new asset id, because image files are never changed once stored (that keeps cloud sync
simple); objects using the old id are switched to the new one.

**Where the rules live.** `src/engine/sheets.js` holds everything about named animations, and the editor, renderer, runtime,
Inspector and menu thumbnails all use it:

| Function | Does |
|---|---|
| `sheetOf(pixel)` | Reads a `pixel` note into `{ total, anims, byName }` (cached) |
| `sheetsFor(images)` | Image id to sheet, for every drawing in a project |
| `autoAnimation(o, sheet)` | The automatic choice from the table above |
| `currentAnimation(o, sheet)` | `o.animation` if the drawing has it, otherwise the automatic one |
| `animationFrame(sheet, name, t)` | The frame of the strip to show `t` seconds after the animation started |

**When it runs.** Each game step runs the presets and scripts, then physics, then animation (`simulate` in
`src/engine/runtime.js`). So a script that sets `self.animation` or calls `self.play` sees the result in the same frame.
For each object showing a drawing, the runtime:

1. plays the `self.play` animation if one is running, until its last frame has had its time;
2. otherwise asks `currentAnimation`, and notes the time when the name changes (`o.animStart`), so it starts at frame 1;
3. writes the strip frame to `o.frame` and the strip length to `o.frames`.

The renderer (`src/engine/renderer.js`) cuts frame `o.frame` out of the strip. While editing, it shows the first frame of the
animation the object starts with. While the game is paused, game time stops, so animations stop too.

**Turning and holding.** `src/engine/pivot.js` mirrors the pivot of flipped objects, so a held sword keeps its handle in the
hand. When an attached object's parent flips, `followParents` in the runtime mirrors the object's offset and `flipX` and
negates its angle. The Swing weapon and Pick up presets are in `src/engine/behaviors.js`.
