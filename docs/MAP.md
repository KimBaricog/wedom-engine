# Maps

A map is a panel on the screen that shows the level from above: the areas you mark, a dot for the player, and a frame
around what the game screen shows right now.

## Adding a map

Click **UI** in the top bar and pick one:

| Map | What you get |
|---|---|
| Mini map | A small map in the top-right corner, always shown |
| Full map (press M) | A big map in the middle of the screen. It starts closed; M opens and closes it |

A map is a panel like any other: move it, resize it, and change its **box color**, **border** and **corner radius** in the
Inspector. Its own settings are under **Map** in the Inspector.

## Marking what shows on the map

Give the objects you want on the map the tag `map`: floors, walls, platforms, rooms. Each one is drawn on the map as a box
in its own color, and the map zooms to fit them all, plus the screen where the game starts.

Until any object has the tag, the map shows floors and walls (static bodies), so a new map is never empty. The Inspector
says which one you are getting: *No object has the tag map yet...* or *Shows 5 objects tagged map*.

**Areas without an object.** To mark a room, a cave or a region that has no single object, add a box that covers it, set its
**opacity** to 0 (so it can't be seen in the game) and tag it `map`. Give it the color the area should have on the map.

**Using other tags.** **area tags** can list several tags, separated by commas: `map, ground, door`. Objects with any of them
are drawn. Note that an object has one tag, so tagging a platform `map` replaces its old tag; list the old tag in area tags
instead if scripts or presets use it.

## The player and other dots

Objects tagged `player` are dots on the map, in their own color, and move as they move. **marker tags** sets which tags are
dots: `player, enemy` also shows enemies; `player, key` shows keys to find. A dot that goes beyond the map's edge stays on the
edge, on the side where it went.

Hidden objects are not shown as dots.

## Map settings

| Setting | Default | What it does |
|---|---|---|
| area tags | map | Objects with these tags are drawn as areas |
| marker tags | player | Objects with these tags are moving dots |
| show view | on | A white frame around the part of the level on the screen now |
| reveal as you explore | off | Areas appear only once the player has been near them, like an unexplored map |
| reveal distance | 200 | How near (in pixels) the player must come for an area to appear |
| open with key | Always shown | A key that opens and closes the map: M, Tab, N or Enter |

With **reveal as you explore**, the editor still shows every area, so you can see what the map will hold. In the game, the map
starts empty around the player and fills in. Restarting the game hides the areas again.

With **open with key**, tick **hidden at start** if the map should start closed. The Full map has both set already.

## From scripts

A map is an ordinary object, so scripts can open and close it, and change what it shows:

```js
// open the full map while Tab is held
function update(self, game, dt) {
  game.byName('Full map').hidden = !game.input.down('Tab')
}
```

```js
// on a secret switch: the secret room appears on the map once the player touches the switch
function update(self, game, dt) {
  if (self.touches('player')) game.byName('Secret room').mapSeen = true
}
```

| In scripts | What it is |
|---|---|
| `map.hidden` | `true` closes the map, `false` opens it |
| `map.mapTags`, `map.markerTags` | The tags it shows, like `'map, door'` |
| `map.reveal` | Reveal as you explore |
| `area.mapSeen` | `true` once the area shows on maps that reveal as you explore |

## Fixing problems

| Problem | Try |
|---|---|
| The map shows only the ground | Nothing has the `map` tag yet, so it shows static bodies. Tag what you want on the map. |
| The map is empty | With reveal as you explore, areas appear once the player gets near. Check the area tags match the objects' tags. |
| No dot for the player | Check the player's tag is `player`, or add its tag to marker tags. |
| The map is tiny or squashed | The map keeps the level's shape. A long level fits a wide map; resize the panel. |
| M does nothing | Set **open with key** to KeyM. Keys do nothing while you are typing in a text box. |
| The player's old tag stopped working | Tagging an object `map` replaced its tag. Put the old tag back and add it to area tags. |

## Under the hood

This part is for people changing the engine itself. Maps live in `src/engine/minimap.js`.

- **A map object** is a pinned panel with `minimap: true`. The renderer draws its contents into a `Graphics` inside the panel
  each frame (`drawMinimap`), after its background.
- **Fitting.** The map takes the box around every area (seen or not, so it does not jump as it fills in) and the starting game
  screen, adds 4% margin, and scales that to fit inside the panel, keeping its shape and centering it.
- **Areas** come from `mapAreas`: objects with one of the area tags, or static bodies when none have one. Pinned objects are
  never areas.
- **Each game step**, `updateMaps` (called by the runtime) toggles maps whose key was pressed and sets `mapSeen` on areas
  within the reveal distance of a marker.
- **The view frame** is the part of the world on the game screen: the camera while playing, the game-screen frame while
  editing.
