// Inventories: a character (usually the player) carries several items and holds one of them.
//
// The Inventory preset gives its object `self.inventory` (made by createInventory below). Items are ordinary
// objects, usually with the Pick up preset: touching one puts it in a free slot. Every carried item is attached
// to its owner, at the hand; the one in the selected slot is held (shown, and its presets and script run), the
// others are put away: `stored`, hidden, frozen (no updates, no physics, not touched by anything).
//
// An inventory bar (a pinned panel with `inventoryBar: true`) shows the slots on screen; drawInventoryBar draws it.

import { pivotX } from './pivot.js'

export const INVENTORY_DEFAULTS = { slots: 5, switchKey: 'KeyE', dropKey: 'KeyQ', numberKeys: true }
export const SWITCH_KEYS = ['KeyE', 'Tab', 'KeyC', 'KeyR', 'KeyF', 'none']
export const DROP_KEYS = ['KeyQ', 'KeyG', 'KeyR', 'KeyF', 'none']
export const DEFAULT_HAND = { x: 12, y: 4 }
const NUMBER_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9']

const center = (o) => ({ x: o.x + o.w / 2, y: o.y + o.h / 2 })
// An item matches a word by its name or its tag.
const matches = (item, what) => !!item && (item === what || item.name === what || item.tag === what)

/**
 * Put `item` in `holder`'s hand and attach it there. hand: { x, y } from the holder's middle to the item's
 * pivot, as when facing right (the Pick up preset's handX, handY); mirrored when the holder faces left.
 */
export function holdInHand(item, holder, game, hand = item.hand ?? DEFAULT_HAND) {
  const face = holder.flipX ? -1 : 1
  item.flipX = holder.flipX
  item.angle = 0
  const c = center(holder)
  item.x = c.x + hand.x * face - item.w * pivotX(item)
  item.y = c.y + hand.y - item.h * (item.pivotY ?? 0.5)
  item.vx = item.vy = 0
  game.attach(item, holder)
}

/**
 * Put a held item down just in front of the holder's feet, lying flat (not inside them: a solid item would shove
 * them). The holder does not pick it up again for a second, nor while still touching it (see canPickUp).
 */
export function putDown(item, holder, game) {
  game.detach(item)
  item.angle = 0
  item.vx = item.vy = 0
  if (holder) {
    item.x = holder.flipX ? holder.x - item.w - 2 : holder.x + holder.w + 2
    item.y = holder.y + holder.h - item.h
  }
  // Where it is now is where it was: physics must not see a jump from the hand as movement.
  item.prevX = item.x
  item.prevY = item.y
  item.droppedBy = holder ?? null
  item.droppedAt = game.time
}

/**
 * May `holder` pick up `item`? Not the one who just dropped it, for a second and until they have stepped off it.
 * Call every step (it notices when they have stepped off).
 */
export function canPickUp(item, holder, game) {
  const by = item.droppedBy
  if (by && (by.dead || (game.time - (item.droppedAt ?? 0) >= 1 && !item.touching().includes(by)))) item.droppedBy = null
  return !holder || item.droppedBy !== holder
}

export function createInventory(owner, game, options = {}) {
  const size = Math.max(1, Math.min(9, Math.round(options.slots ?? INVENTORY_DEFAULTS.slots)))
  const show = (item, held) => {
    item.stored = !held
    item.hidden = !held
  }
  const inv = {
    owner,
    size,
    items: Array(size).fill(null), // one per slot, null when empty
    selected: 0,
    /** The item in the selected slot (null for an empty hand). */
    get held() { return inv.items[inv.selected] ?? null },
    get full() { return inv.items.every(Boolean) },
    /** Put an item in a free slot (the selected one first). False when it is full. */
    add(item) {
      if (!item || item.dead) return false
      if (inv.items.includes(item)) return true
      const slot = inv.items[inv.selected] ? inv.items.indexOf(null) : inv.selected
      if (slot < 0) return false
      inv.items[slot] = item
      item.droppedBy = null
      // Already in their hand (attached in the scene): it stays where it was put.
      if (item.attach?.to !== owner) holdInHand(item, owner, game)
      show(item, slot === inv.selected)
      return true
    },
    /** Hold the item in slot i (0 is the first slot); the one held before is put away. */
    select(i) {
      if (!Number.isInteger(i) || i < 0 || i >= size || i === inv.selected) return
      const before = inv.held
      if (before) show(before, false)
      inv.selected = i
      const now = inv.held
      if (now) show(now, true)
    },
    /** The next slot (step -1: the one before), wrapping around. */
    next(step = 1) {
      inv.select(((inv.selected + step) % size + size) % size)
    },
    /** Put an item (the held one by default) down in the world. Returns it, or null. */
    drop(item = inv.held) {
      const i = inv.items.indexOf(item)
      if (!item || i < 0) return null
      inv.items[i] = null
      show(item, true)
      putDown(item, owner, game)
      return item
    },
    /** Take an item out of the inventory and out of the game (it was used up). Returns it, or null. */
    remove(item = inv.held) {
      const found = typeof item === 'string' ? inv.find(item) : item
      const i = inv.items.indexOf(found)
      if (!found || i < 0) return null
      inv.items[i] = null
      game.destroy(found)
      return found
    },
    /** The first item with this name or tag, or null. */
    find: (what) => inv.items.find((item) => matches(item, what)) ?? null,
    has: (what) => inv.items.some((item) => matches(item, what)),
    count: (what) => inv.items.filter((item) => matches(item, what)).length,
    /** Tidy up after items were destroyed by a script or with their holder. */
    clean() {
      inv.items = inv.items.map((item) => {
        if (!item || item.dead) return null
        if (item.attach?.to === owner) return item
        show(item, true) // a script detached it: back in the world
        return null
      })
    },
  }
  return inv
}

/** Runtime, each step for an object with the Inventory preset: the slot keys and the drop key. */
export function inventoryKeys(inv, game, options) {
  inv.clean()
  const o = { ...INVENTORY_DEFAULTS, ...options }
  if (o.numberKeys) {
    const i = NUMBER_KEYS.findIndex((k, n) => n < inv.size && game.input.pressed(k))
    if (i >= 0) inv.select(i)
  }
  if (o.switchKey !== 'none' && game.input.pressed(o.switchKey)) inv.next()
  if (o.dropKey !== 'none' && game.input.pressed(o.dropKey)) inv.drop()
}

// ---- The inventory bar ------------------------------------------------------------

const hasInventoryPreset = (o) => (o.behaviors || []).some((b) => b.type === 'inventory')

/** Whose inventory a bar shows: the first object with the Inventory preset whose tag or name is `inventoryOf`, else the first one. */
export function barOwner(bar, objects) {
  const who = String(bar.inventoryOf ?? 'player').trim()
  const carriers = objects.filter((o) => !o.dead && (o.inventory || hasInventoryPreset(o)))
  return carriers.find((o) => o.tag === who || o.name === who) ?? carriers[0] ?? null
}

/**
 * The slots a bar shows. While playing: the owner's inventory. In the editor (no inventory yet): as many empty
 * slots as the owner's preset has, with the items attached to the owner in the scene, which it starts with.
 */
export function barSlots(bar, objects) {
  const owner = barOwner(bar, objects)
  if (owner?.inventory) return { owner, items: owner.inventory.items, selected: owner.inventory.selected }
  const preset = owner?.behaviors?.find((b) => b.type === 'inventory')
  const size = Math.max(1, Math.min(9, Math.round(preset?.slots ?? INVENTORY_DEFAULTS.slots)))
  const items = Array(size).fill(null)
  if (owner) {
    const carried = objects.filter((o) => (o.parent === owner.id || o.parent === owner.name) && (o.behaviors || []).some((b) => b.type === 'pickup'))
    carried.slice(0, size).forEach((item, i) => { items[i] = item })
  }
  return { owner, items, selected: 0 }
}

/**
 * Where each slot of a bar goes, in the bar's own coordinates (its middle at ox, oy). A bar taller than it is
 * wide stacks its slots top to bottom.
 */
export function slotBoxes(bar, count, ox, oy) {
  const pad = 8, gap = 6
  const left = ox - bar.w / 2 + pad, top = oy - bar.h / 2 + pad
  const iw = Math.max(1, bar.w - pad * 2), ih = Math.max(1, bar.h - pad * 2)
  const across = bar.w >= bar.h
  const size = Math.max(4, across ? Math.min(ih, (iw - gap * (count - 1)) / count) : Math.min(iw, (ih - gap * (count - 1)) / count))
  const length = size * count + gap * (count - 1)
  const x0 = across ? left + (iw - length) / 2 : left + (iw - size) / 2
  const y0 = across ? top + (ih - size) / 2 : top + (ih - length) / 2
  return Array.from({ length: count }, (_, i) => ({
    x: across ? x0 + i * (size + gap) : x0, y: across ? y0 : y0 + i * (size + gap), size,
  }))
}
