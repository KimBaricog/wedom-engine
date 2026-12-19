# Inventory

An inventory lets a character carry several items and hold one of them in the hand: a sword, a torch, a key. The
player picks items up by touching them, switches between them with the number keys, and drops them with Q. An inventory
bar on the screen shows what they carry and which item is in the hand.

## Setting it up

1. **Give the player an inventory.** Select the player and add the preset **Inventory (carry items)**.
2. **Make items to pick up.** Give each item the preset **Pick up (held item)**. A weapon also gets **Swing weapon**.
3. **Show it on the screen.** Click **UI** in the top bar and pick **Inventory bar**. It sits at the bottom of the screen
   and shows the player's slots.

That's it: play the game, walk into an item and it goes into the inventory.

## Playing

| Key | What it does |
|---|---|
| 1 to 9 | Hold the item in that slot |
| E | Next slot (wraps around to the first) |
| Q | Drop the item in your hand, just in front of you |

The item in the selected slot is **held**: it is in the hand, it turns with the player, and its presets and script run (a
sword swings, a torch gives light). The other items are **put away**: hidden, and they do nothing until they are held
again.

**Picking up:** touching an item puts it in a free slot. If the slot you have selected is empty, the item goes there and
is in your hand at once; otherwise it goes into the first empty slot. When every slot is full, items stay on the ground.

**Dropping:** a dropped item lies on the ground just in front of you. You don't pick it up again for a second, and not
until you have stepped off it, so walking on doesn't grab it straight back.

## Inventory settings

On the player, in the Inventory preset:

| Setting | What it does |
|---|---|
| slots | How many items it can carry, 1 to 9 (default 5) |
| switch key | Goes to the next slot (E, Tab, C, R, F, or none) |
| drop key | Drops the held item (Q, G, R, F, or none) |
| number keys | Keys 1 to 9 pick a slot (on by default) |

## Item settings

On each item, in the Pick up preset:

| Setting | What it does |
|---|---|
| by tag | Who can pick it up (default `player`) |
| hand x, hand y | Where the hand is: from the middle of the holder to the item's pivot, as if facing right. Put the item's pivot on its handle |
| pick sound | Plays when it is picked up |

The Pick up preset's own **drop key** only matters for a holder without an inventory. With an inventory, the inventory's
drop key is used.

**Body type.** Give items the body *none*: they stay where they are put and never get in the way. A *dynamic* item falls
and lands when dropped, but it is solid like a crate, so the player bumps into it. An item in a character's hand always follows the hand, whatever its body, and never blocks or pushes its
holder.

## Starting with items

To have the player start with an item, attach the item to the player in the editor: select the item and pick the player
under **parent** in the Inspector. Place it where it should be held. Every attached item with the Pick up preset is in the
inventory from the start, in the order they were added to the scene. The first one is in the hand.

The inventory bar shows the starting items in the editor too, so you can check them.

## The inventory bar

**UI → Inventory bar** adds it. It is a panel like any other: move it, resize it and change its box color and border. A
bar taller than it is wide shows its slots from top to bottom.

| Setting | What it does |
|---|---|
| show inventory of | The tag or name of the character whose items it shows (default `player`) |
| selected color | The outline of the slot whose item is in the hand |

If nothing has the Inventory preset yet, the Inspector offers to add it to the player for you.

## From scripts

A character with the Inventory preset has `self.inventory`:

| Script | What it does |
|---|---|
| `self.inventory.held` | The item in the hand, or `null` |
| `self.inventory.items` | One entry per slot, `null` for an empty slot |
| `self.inventory.selected` | Which slot is in use (0 is the first) |
| `self.inventory.size` | How many slots |
| `self.inventory.full` | `true` when every slot is taken |
| `self.inventory.has('Key')` | Carries an item with this name or tag |
| `self.inventory.count('coin')` | How many items with this name or tag |
| `self.inventory.find('Key')` | The first item with this name or tag, or `null` |
| `self.inventory.add(item)` | Put an object in a free slot; `false` when full |
| `self.inventory.select(2)` | Hold the item in the third slot |
| `self.inventory.next()` | Next slot (`next(-1)`: the one before) |
| `self.inventory.drop()` | Drop the held item (or `drop(item)`) |
| `self.inventory.remove('Key')` | Use an item up: out of the inventory and out of the game |

An item that is put away has `stored` set to `true`.

A door that opens for a key (put this on the door, a static body; the key is an item named Key):

```js
function update(self, game, dt) {
  const player = self.touches('player')
  if (!player?.inventory?.has('Key')) return
  player.inventory.remove('Key')
  game.sound.play('powerup')
  game.destroy(self)
}
```

Give the player a sword when the game starts (the sword has the Pick up preset):

```js
function update(self, game, dt) {
  if (!self.gotSword) {
    self.gotSword = true
    self.inventory.add(game.byName('Sword'))
  }
}
```

More examples are under **Templates** in the script editor: *Door that needs a key* and *Drink a potion*.

## Fixing problems

| Problem | Why, and what to do |
|---|---|
| Touching an item does nothing | The item needs the Pick up preset, and its **by tag** must be the player's tag. If the inventory is full, drop something first |
| The item goes into my hand but there's no inventory | The player has no Inventory preset: it holds one item at a time. Add the preset |
| The bar is empty | Nothing has the Inventory preset, or **show inventory of** names another tag. The Inspector says whose inventory it shows |
| The sword is held at the wrong place | Change **hand x** and **hand y** in the item's Pick up preset, and put its pivot on the handle |
| Q drops and picks up at once | It shouldn't: a dropped item waits a second and until you step off it. If two players share keys, give them different drop keys |
| A dropped item blocks the player | Its body is *dynamic* or *static*, so it is solid like a crate. Give items the body *none* |
| Number keys change something else too | Turn off **number keys** in the Inventory preset and use the switch key |

## Under the hood

The code is in `src/engine/inventory.js`; the presets are in `src/engine/behaviors.js`.

Every carried item is attached to its holder (`game.attach`), whether it is held or put away, so it always follows the
hand and turns with the holder. Physics leaves anything carried by a dynamic body alone: it does not fall or block, it only
reports what it touches. Put-away items get `stored = true` and `hidden = true`. The runtime skips their presets
and scripts, physics ignores them, and `touches()` never finds them. A put-away torch gives no light, because hidden
objects give none. When an item is selected, `stored` and `hidden` are cleared and it carries on where it was.

The inventory tidies itself every step: items destroyed by a script or detached with `game.detach` leave their slot (a
detached item comes back into view). When the holder is destroyed, everything it carries goes with it, like any
attached object.

The inventory bar is drawn by the renderer (`drawInventoryBar` in `src/engine/renderer.js`). Each slot shows the first
frame of the item's idle (or chosen) animation, fitted into the slot.
