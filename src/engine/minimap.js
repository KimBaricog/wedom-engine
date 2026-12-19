// Maps: a panel on the screen that shows the level from above.
//
// A map is a pinned object with a background (a panel) and `minimap: true`. Its settings:
//   mapTags         objects with these tags are drawn as areas (comma-separated, default "map")
//   markerTags      objects with these tags are dots that move (default "player")
//   showView        outline what the game screen shows right now (default on)
//   reveal          areas appear only once a marker has been within revealDistance px of them
//   revealDistance  default 200
//   mapKey          key that opens and closes the map ('none' for always shown)
// With no object carrying a map tag yet, floors and walls (static bodies) are shown instead, so a new map is
// never empty. The map fits everything it shows plus the starting game screen; markers that wander off it stay
// pinned to its edge.

export const MAP_DEFAULTS = { mapTags: 'map', markerTags: 'player', showView: true, reveal: false, revealDistance: 200, mapKey: 'none' }
export const MAP_KEYS = ['none', 'KeyM', 'Tab', 'KeyN', 'Enter']
const PAD = 8 // inside the panel's edge

export const tagList = (text) => String(text ?? '').split(',').map((t) => t.trim()).filter(Boolean)
const setting = (map, key) => map[key] ?? MAP_DEFAULTS[key]

/** The objects a map shows as areas: { list, fallback } (fallback: nothing has a map tag, so static bodies). */
export function mapAreas(map, objects) {
  const tags = tagList(setting(map, 'mapTags'))
  const tagged = objects.filter((o) => o !== map && !o.dead && !o.pinned && tags.includes(o.tag))
  if (tagged.length) return { list: tagged, fallback: false }
  return { list: objects.filter((o) => o !== map && !o.dead && !o.pinned && o.body === 'static'), fallback: true }
}

const distanceToBox = (x, y, b) => Math.hypot(Math.max(b.x - x, 0, x - (b.x + b.w)), Math.max(b.y - y, 0, y - (b.y + b.h)))

/** Runtime, every step: the open/close key, and marking areas seen for maps that reveal as you explore. */
export function updateMaps(objects, pressed) {
  for (const map of objects) {
    if (!map.minimap || map.dead) continue
    const key = setting(map, 'mapKey')
    if (key && key !== 'none' && pressed(key)) map.hidden = !map.hidden
    if (!setting(map, 'reveal')) continue
    const marks = tagList(setting(map, 'markerTags'))
    const near = setting(map, 'revealDistance')
    const markers = objects.filter((o) => !o.dead && marks.includes(o.tag))
    for (const a of mapAreas(map, objects).list) {
      if (a.mapSeen) continue
      if (markers.some((m) => distanceToBox(m.x + m.w / 2, m.y + m.h / 2, a) <= near)) a.mapSeen = true
    }
  }
}

/**
 * Draws the inside of a map into Graphics `g`, in the map's own coordinates (its middle at ox, oy).
 * view: the part of the world on the game screen now, { x, y, w, h }; screen: the game screen size { w, h }.
 */
export function drawMinimap(g, map, objects, { ox, oy, view, editing, screen = { w: view.w, h: view.h } }) {
  g.clear()
  const left = ox - map.w / 2 + PAD, top = oy - map.h / 2 + PAD
  const iw = Math.max(1, map.w - PAD * 2), ih = Math.max(1, map.h - PAD * 2)
  const { list } = mapAreas(map, objects)

  // Fit every area (seen or not, so the map does not jump as it fills in) and the game screen where the game
  // starts, so a level that fits on one screen shows whole, with room for the view outline.
  let [x0, y0, x1, y1] = [0, 0, screen.w, screen.h]
  for (const a of list) {
    x0 = Math.min(x0, a.x); y0 = Math.min(y0, a.y)
    x1 = Math.max(x1, a.x + a.w); y1 = Math.max(y1, a.y + a.h)
  }
  const margin = Math.max(x1 - x0, y1 - y0) * 0.04
  x0 -= margin; y0 -= margin; x1 += margin; y1 += margin
  const scale = Math.min(iw / Math.max(1, x1 - x0), ih / Math.max(1, y1 - y0))
  const mx = left + (iw - (x1 - x0) * scale) / 2, my = top + (ih - (y1 - y0) * scale) / 2
  const toX = (x) => mx + (x - x0) * scale, toY = (y) => my + (y - y0) * scale
  const clampX = (x) => Math.max(left, Math.min(left + iw, x)), clampY = (y) => Math.max(top, Math.min(top + ih, y))

  // In the editor every area shows, so you can see what the map will hold.
  const reveal = setting(map, 'reveal') && !editing
  for (const a of list) {
    if (reveal && !a.mapSeen) continue
    g.rect(toX(a.x), toY(a.y), Math.max(1.5, a.w * scale), Math.max(1.5, a.h * scale)).fill({ color: a.color || '#8b95a7', alpha: 0.9 })
  }

  if (setting(map, 'showView')) {
    const vx0 = clampX(toX(view.x)), vy0 = clampY(toY(view.y))
    const vx1 = clampX(toX(view.x + view.w)), vy1 = clampY(toY(view.y + view.h))
    if (vx1 - vx0 > 1 && vy1 - vy0 > 1) g.rect(vx0, vy0, vx1 - vx0, vy1 - vy0).stroke({ width: 2, color: 0xffffff, alpha: 0.5 }) // 2: still a whole pixel when the game is shown smaller
  }

  const marks = tagList(setting(map, 'markerTags'))
  const r = Math.max(3, Math.min(6, Math.min(iw, ih) / 30))
  for (const m of objects) {
    if (m.dead || m.hidden || m.pinned || !marks.includes(m.tag)) continue
    const x = clampX(toX(m.x + m.w / 2)), y = clampY(toY(m.y + m.h / 2))
    g.circle(x, y, r).fill(m.color || '#ffffff').stroke({ width: 1.5, color: 0xffffff })
  }
}
