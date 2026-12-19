import { characterCanvas, characterFor, characterFrame } from './characters.js'
import { animationFrame, currentAnimation, sheetOf } from './sheets.js'
import { pivotPoint, pivotX, pivotY } from './pivot.js'
import { createLighting, isLight } from './lighting.js'
import { drawMinimap } from './minimap.js'
import { barSlots, slotBoxes } from './inventory.js'
import { Application, Container, Graphics, Rectangle, Sprite, Text, Texture, TilingSprite } from 'pixi.js'

export const WIDTH = 880
export const HEIGHT = 560

// Resize handles around a selected object, in world coordinates. sx / sy say which edges a handle moves
// (-1 left/top, 1 right/bottom, 0 neither). The 'rotate' handle sits above the top edge.
export const ROTATE_GAP = 26 // screen pixels between the top edge and the rotate handle
export function handlesFor(o, zoom) {
  const list = []
  for (const sy of [-1, 0, 1]) {
    for (const sx of [-1, 0, 1]) {
      if (!sx && !sy) continue
      list.push({ sx, sy, x: o.x + (o.w * (sx + 1)) / 2, y: o.y + (o.h * (sy + 1)) / 2 })
    }
  }
  list.push({ rotate: true, x: o.x + o.w / 2, y: o.y - ROTATE_GAP / zoom })
  return list
}

/**
 * Draws objects with Pixi. Textures come from the project's image assets:
 *   o.image   asset id
 *   o.tile    repeat the image across the box instead of stretching it (tileScale sets its size)
 *   o.frames  number of equal frames side by side in the image (a sprite sheet strip)
 *   o.frame   which frame to show
 *   Drawings from the pixel editor say their own frame count (asset.pixel); in the editor they show the
 *   first frame of the animation the object would start with (see sheets.js).
 *   o.flipX   mirror horizontally
 *   o.pivotX / o.pivotY  the point it rotates around, 0..1 across the box (default 0.5, the center)
 *   o.pinned  drawn on the screen (HUD) instead of in the world, so the camera does not move it
 * Text and UI (banners, buttons):
 *   o.text, o.fontSize, o.bold, o.align ('left' | 'center' | 'right'); o.color is the text color
 *   o.background  box color behind the text ('' for none), o.radius rounded corners, o.border outline color
 *   o.button  lighter while the mouse is over it (o.hover), darker while pressed (o.pressed)
 * The canvas fills `host` and follows its size. onTextureReady and onResize tell the caller to redraw.
 *
 * A view says which part of the world is shown: { x, y } is the world point at the canvas top-left,
 * zoom is screen pixels per world pixel.
 */
/** A '#rrggbb' color made lighter (amount > 0) or darker (amount < 0). */
export function shade(hex, amount) {
  const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16)
  if (Number.isNaN(n) || !amount) return hex
  const mix = (c) => Math.round(amount > 0 ? c + (255 - c) * amount : c * (1 + amount))
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix)
  return '#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join('')
}

export async function createRenderer({ host, onTextureReady, onResize } = {}) {
  const app = new Application()
  // Draw at the screen's real pixel density (125%, 150%... display scaling, browser zoom). Otherwise the browser
  // stretches the canvas to fit and every edge, pixel art most of all, comes out soft.
  const density = () => window.devicePixelRatio || 1
  await app.init({ width: host.clientWidth || WIDTH, height: host.clientHeight || HEIGHT, background: '#1b2130', antialias: false, resolution: density(), autoDensity: true })
  const grid = new Graphics() // behind objects, in world space
  const world = new Container()
  const hud = new Container() // pinned objects, in game-screen space, always above the world
  const overlay = new Graphics() // selection and game-screen frame, in world space
  const bars = new Graphics() // letterbox bars while playing, in canvas space
  const lighting = createLighting(app) // darkness over the world, glows above it; the HUD stays bright
  app.stage.addChild(grid, world, lighting.layer, lighting.glows, hud, overlay, bars)

  // Follow the size of the host element (panels can change it, not just the window), and the pixel density
  // (browser zoom, or moving the window to another screen).
  const fit = () => {
    const w = Math.max(1, Math.floor(host.clientWidth)), h = Math.max(1, Math.floor(host.clientHeight))
    if (w === app.screen.width && h === app.screen.height && density() === app.renderer.resolution) return
    app.renderer.resize(w, h, density())
    onResize?.()
  }
  const observer = new ResizeObserver(fit)
  observer.observe(host)
  let densityQuery = null
  const densityChanged = () => {
    fit()
    watchDensity()
  }
  function watchDensity() {
    densityQuery?.removeEventListener('change', densityChanged)
    densityQuery = window.matchMedia(`(resolution: ${density()}dppx)`)
    densityQuery.addEventListener('change', densityChanged)
  }
  watchDensity()
  const nodes = new Map()
  const images = new Map() // src -> Texture | null while loading
  const alwaysSharp = new Set() // srcs of drawings from the pixel editor: pixel art whatever the World setting says
  const frames = new Map() // "src|count|index" -> Texture
  const characters = new Map() // "kind|frame|color" -> Texture
  let pixelArt = true

  const scaleMode = () => (pixelArt ? 'nearest' : 'linear')

  // Built-in characters are pixel art: always drawn sharp.
  function characterTexture(kind, frame, color) {
    const key = `${kind}|${frame}|${color}`
    if (!characters.has(key)) {
      // skipCache: this renderer owns (and later frees) the texture; the canvas itself is shared.
      const t = Texture.from(characterCanvas(kind, frame, color), true)
      t.source.scaleMode = 'nearest'
      characters.set(key, t)
    }
    return characters.get(key)
  }

  function imageTexture(src, sharp = false) {
    if (!src) return null
    if (sharp && !alwaysSharp.has(src)) {
      alwaysSharp.add(src)
      const t = images.get(src)
      if (t) t.source.scaleMode = 'nearest'
    }
    if (!images.has(src)) {
      images.set(src, null)
      const img = new Image()
      img.onload = () => {
        const t = Texture.from(img)
        t.source.scaleMode = alwaysSharp.has(src) ? 'nearest' : scaleMode()
        images.set(src, t)
        onTextureReady?.()
      }
      img.onerror = () => images.delete(src)
      img.src = src
    }
    return images.get(src)
  }

  function frameTexture(src, count, index, sharp) {
    const base = imageTexture(src, sharp)
    if (!base || count <= 1) return base
    const i = ((Math.floor(index) % count) + count) % count
    const key = `${src}|${count}|${i}`
    if (!frames.has(key)) {
      const w = base.source.width / count
      frames.set(key, new Texture({ source: base.source, frame: new Rectangle(i * w, 0, w, base.source.height) }))
    }
    return frames.get(key)
  }

  // The box behind text: rounded corners, an outline, and a lighter or darker shade for buttons.
  function drawPanel(g, o, ox, oy) {
    const x = ox - o.w / 2, y = oy - o.h / 2
    const r = Math.max(0, Math.min(o.radius ?? 0, o.w / 2, o.h / 2))
    g.clear().roundRect(x, y, o.w, o.h, r)
    if (o.background) g.fill(shade(o.background, o.pressed ? -0.18 : o.hover ? 0.14 : 0))
    if (o.border) g.stroke({ width: o.borderWidth ?? 2, color: o.border })
  }

  // An item's picture for an inventory slot: the first frame of its idle (or chosen) animation, or its built-in
  // character; null for a plain colored box.
  function itemLook(o, assets) {
    const asset = assets[o.image], sheet = sheetOf(asset?.pixel)
    const count = sheet ? sheet.total : Math.max(1, Math.floor(o.frames || 1))
    const index = sheet ? animationFrame(sheet, currentAnimation(o, sheet), 0) : 0
    const texture = asset?.src ? frameTexture(asset.src, count, index, !!sheet) : null
    if (texture) return texture
    const kind = characterFor(o)
    return kind ? characterTexture(kind, 0, o.color) : null
  }

  // An inventory bar (o.inventoryBar): a slot per item place, each with the item's picture and its number key;
  // the selected slot is outlined in o.selectColor.
  function drawInventoryBar(parts, bar, objects, ox, oy, assets) {
    const { items, selected } = barSlots(bar, objects)
    const boxes = slotBoxes(bar, items.length, ox, oy)
    const g = parts.g.clear()
    const pick = bar.selectColor || '#ffd166'
    boxes.forEach((b, i) => {
      const on = i === selected, r = Math.min(8, b.size / 5)
      g.roundRect(b.x, b.y, b.size, b.size, r).fill({ color: 0xffffff, alpha: on ? 0.16 : 0.07 })
        .stroke(on ? { width: 3, color: pick } : { width: 1.5, color: 0xffffff, alpha: 0.25 })

      let icon = parts.icons[i]
      if (!icon) {
        parts.root.addChild((icon = parts.icons[i] = new Sprite()))
        icon.anchor.set(0.5)
      }
      const item = items[i]
      icon.visible = !!item
      if (item) {
        const look = itemLook(item, assets)
        icon.texture = look || Texture.WHITE
        icon.tint = look ? 0xffffff : item.color || '#ffffff'
        const fit = (b.size * 0.72) / Math.max(1, item.w, item.h) // keeps the item's shape
        icon.setSize(Math.max(1, item.w * fit), Math.max(1, item.h * fit))
        icon.position.set(b.x + b.size / 2, b.y + b.size / 2)
        icon.roundPixels = true
      }

      let num = parts.nums[i]
      if (!num) {
        parts.root.addChild((num = parts.nums[i] = new Text({ text: '', style: { fontSize: 11, fill: '#ffffff', fontWeight: 'bold' } })))
        num.alpha = 0.75
      }
      num.visible = items.length <= 9
      num.text = String(i + 1)
      num.style.fontSize = Math.round(Math.max(8, Math.min(14, b.size * 0.22)))
      num.position.set(b.x + 4, b.y + 2)
    })
    for (let i = items.length; i < parts.icons.length; i++) parts.icons[i].visible = false
    for (let i = items.length; i < parts.nums.length; i++) parts.nums[i].visible = false
  }

  function makeNode() {
    const node = {
      box: new Container(),
      sprite: new Sprite(),
      tiles: new TilingSprite({ texture: Texture.WHITE }),
      label: new Text({ style: { fontSize: 20, fill: '#ffffff' } }),
      bg: new Graphics(),
    }
    node.sprite.anchor.set(0.5)
    node.tiles.anchor.set(0.5)
    node.label.anchor.set(0.5)
    node.box.addChild(node.bg, node.sprite, node.tiles, node.label)
    return node
  }

  /**
   * view: { x, y, zoom } (see above)
   * editing: draw the grid, the game-screen frame and the selection
   * selectedIds: everything selected (outlined); selectedId: the main one (handles, when it is the only one)
   * marquee: { x, y, w, h } in world space, the box being dragged to select objects
   * assets: the project's image assets, { id: { src } }
   * screenRect: while playing, the canvas area the game fills; everything outside is covered
   * world: darkness settings (see lighting.js); lighting: false hides the darkness (the editor's preview switch)
   */
  function draw(objects, { view = { x: 0, y: 0, zoom: 1 }, selectedId, selectedIds = [], marquee, assets = {}, editing = false, screenRect, world: settings = {}, lighting: darken = true } = {}) {
    const alive = new Set()
    const time = performance.now() / 1000
    // The part of the world on the game screen (what a map outlines): the camera while playing, the frame while editing.
    const shownArea = !editing && screenRect
      ? { x: view.x + screenRect.x / view.zoom, y: view.y + screenRect.y / view.zoom, w: WIDTH, h: HEIGHT }
      : { x: 0, y: 0, w: WIDTH, h: HEIGHT }
    const order = new Map([[world, 0], [hud, 0]])
    for (const o of objects) {
      alive.add(o.id)
      let node = nodes.get(o.id)
      if (!node) nodes.set(o.id, (node = makeNode()))
      const layer = o.pinned ? hud : world
      if (node.box.parent !== layer) layer.addChild(node.box)
      const index = order.get(layer)
      order.set(layer, index + 1)
      if (layer.getChildIndex(node.box) !== index) layer.setChildIndex(node.box, Math.min(index, layer.children.length - 1))

      // The box is placed at its pivot (and rotates around it); the pictures are offset back to the box.
      const px = pivotX(o), py = pivotY(o) // mirrored when flipped (see pivot.js)
      node.box.position.set(o.x + o.w * px, o.y + o.h * py)
      const ox = o.w * (0.5 - px), oy = o.h * (0.5 - py)
      node.sprite.position.set(ox, oy)
      node.tiles.position.set(ox, oy)
      node.box.angle = o.angle || 0
      // Hidden objects stay faintly visible in the editor, so they can still be found and changed.
      node.box.alpha = (o.opacity ?? 1) * (o.hidden && editing ? 0.3 : 1)
      node.box.visible = editing ? !o.editorHidden : !o.hidden // the Scene list eye hides it in the editor only

      const asset = assets[o.image]
      const src = asset?.src
      const sheet = sheetOf(asset?.pixel)
      const frameCount = sheet ? sheet.total : Math.max(1, Math.floor(o.frames || 1))
      const frameIndex = sheet && editing ? animationFrame(sheet, currentAnimation(o, sheet), 0) : o.frame || 0
      const texture = src ? frameTexture(src, frameCount, frameIndex, !!sheet) : null
      const tiled = !!(o.tile && texture && frameCount === 1)
      const flip = o.flipX ? -1 : 1

      const panel = !!(o.background || o.border)
      node.label.visible = !!o.text
      node.sprite.visible = !o.text && !panel && !tiled
      node.tiles.visible = !o.text && !panel && tiled
      node.bg.visible = panel
      if (panel) drawPanel(node.bg, o, ox, oy)
      if (o.minimap) {
        if (!node.map) node.box.addChild((node.map = new Graphics()))
        node.map.visible = true
        drawMinimap(node.map, o, objects, { ox, oy, view: shownArea, editing, screen: { w: WIDTH, h: HEIGHT } })
      } else if (node.map) node.map.visible = false
      if (o.inventoryBar) {
        if (!node.inv) {
          node.inv = { root: new Container(), g: new Graphics(), icons: [], nums: [] }
          node.inv.root.addChild(node.inv.g)
          node.box.addChild(node.inv.root)
        }
        node.inv.root.visible = true
        drawInventoryBar(node.inv, o, objects, ox, oy, assets)
      } else if (node.inv) node.inv.root.visible = false

      if (o.text) {
        const label = node.label, style = label.style
        const align = o.align || 'center'
        const pad = panel ? Math.min(12, o.w / 4) : 0
        label.text = String(o.text)
        style.fill = o.color
        style.fontSize = o.fontSize || 20
        style.fontWeight = o.bold ? 'bold' : 'normal'
        style.align = align
        // Text in a banner or button wraps to fit inside it.
        style.wordWrap = panel
        style.wordWrapWidth = Math.max(1, o.w - pad * 2)
        const ax = align === 'left' ? 0 : align === 'right' ? 1 : 0.5
        label.anchor.set(ax, 0.5)
        label.position.set(ox + (ax - 0.5) * (o.w - pad * 2), oy + (o.pressed ? 1 : 0))
        label.scale.x = flip
      } else if (tiled) {
        node.tiles.texture = texture
        node.tiles.width = o.w
        node.tiles.height = o.h
        const s = o.tileScale || 1
        node.tiles.tileScale.set(s * flip, s)
        node.tiles.tint = 0xffffff
        node.tiles.roundPixels = pixelArt
      } else {
        const kind = !texture && characterFor(o)
        const look = kind ? characterTexture(kind, characterFrame(kind, o, time, editing), o.color) : texture
        node.sprite.texture = look || Texture.WHITE
        node.sprite.tint = look ? 0xffffff : o.color
        node.sprite.setSize(o.w, o.h)
        node.sprite.scale.x = Math.abs(node.sprite.scale.x) * flip
        node.sprite.roundPixels = pixelArt || !!sheet
      }
    }
    for (const [id, node] of nodes) {
      if (alive.has(id)) continue
      node.box.destroy({ children: true })
      nodes.delete(id)
    }
    const z = view.zoom
    for (const layer of [grid, world, overlay]) {
      layer.scale.set(z)
      layer.position.set(Math.round(-view.x * z), Math.round(-view.y * z))
    }
    // While editing, pinned objects sit inside the game-screen frame (world 0,0). While playing they
    // stay on the game screen whatever the camera does.
    hud.scale.set(z)
    if (editing || !screenRect) hud.position.copyFrom(world.position)
    else hud.position.set(Math.round(screenRect.x), Math.round(screenRect.y))

    // Lights and glows sit at each object's middle on the canvas (turned and pinned objects included).
    const sources = []
    for (const o of objects) {
      const node = nodes.get(o.id)
      if (!isLight(o) || !node?.box.visible) continue
      const p = node.sprite.getGlobalPosition()
      sources.push({ o, x: p.x, y: p.y })
    }
    lighting.update(sources, { zoom: z, world: settings, time, darken })

    grid.clear()
    overlay.clear()
    bars.clear()
    if (editing) {
      drawGrid(view)
      overlay.rect(0, 0, WIDTH, HEIGHT).stroke({ width: 2 / z, color: 0xffffff, alpha: 0.35 })
      const orange = 0xff9340
      const many = selectedIds.length > 1
      // Several selected: an outline on each, no handles (they move together).
      if (many) {
        const ids = new Set(selectedIds)
        for (const o of objects) {
          if (!ids.has(o.id)) continue
          const gap = 3 / z // just outside the object, so it shows on any color
          overlay.rect(o.x - gap, o.y - gap, o.w + gap * 2, o.h + gap * 2)
            .stroke({ width: (o.id === selectedId ? 2.5 : 1.5) / z, color: o.locked ? 0x9aa4b5 : orange })
        }
      }
      if (marquee) {
        overlay.rect(marquee.x, marquee.y, marquee.w, marquee.h).fill({ color: 0x4c9bf5, alpha: 0.12 }).stroke({ width: 1 / z, color: 0x4c9bf5 })
      }
      const s = !many && objects.find((o) => o.id === selectedId)
      if (s?.locked) {
        // Locked: outline only, no handles.
        overlay.rect(s.x, s.y, s.w, s.h).stroke({ width: 2 / z, color: 0x9aa4b5, alpha: 0.8 })
      } else if (s) {
        overlay.rect(s.x, s.y, s.w, s.h).stroke({ width: 2 / z, color: orange })
        // The pivot: a small ring where it rotates around.
        const pivot = pivotPoint(s)
        overlay.circle(pivot.x, pivot.y, 4 / z).stroke({ width: 1.5 / z, color: 0x4c9bf5 })
          .moveTo(pivot.x - 7 / z, pivot.y).lineTo(pivot.x + 7 / z, pivot.y)
          .moveTo(pivot.x, pivot.y - 7 / z).lineTo(pivot.x, pivot.y + 7 / z).stroke({ width: 1 / z, color: 0x4c9bf5 })
        const handles = handlesFor(s, z)
        const top = handles.find((h) => h.rotate)
        overlay.moveTo(s.x + s.w / 2, s.y).lineTo(top.x, top.y).stroke({ width: 1.5 / z, color: orange })
        overlay.circle(top.x, top.y, 5 / z).fill(0xffffff).stroke({ width: 1.5 / z, color: orange })
        const size = 8 / z
        for (const h of handles) {
          if (!h.rotate) overlay.rect(h.x - size / 2, h.y - size / 2, size, size).fill(0xffffff).stroke({ width: 1.5 / z, color: orange })
        }
      }
    } else if (screenRect) {
      const { width: cw, height: ch } = app.screen
      const r = screenRect
      bars.rect(0, 0, cw, r.y).rect(0, r.y + r.h, cw, ch - r.y - r.h)
        .rect(0, r.y, r.x, r.h).rect(r.x + r.w, r.y, cw - r.x - r.w, r.h).fill(0x0b0d12)
    }
  }

  // Lines every 50 world px, or every 100, 200... when zoomed out far enough that 50 would be too dense.
  function drawGrid(view) {
    const z = view.zoom
    let step = 50
    while (step * z < 16) step *= 2
    const { width: cw, height: ch } = app.screen
    const x0 = Math.floor(view.x / step) * step, x1 = view.x + cw / z
    const y0 = Math.floor(view.y / step) * step, y1 = view.y + ch / z
    for (let x = x0; x <= x1; x += step) grid.moveTo(x, y0).lineTo(x, y1)
    for (let y = y0; y <= y1; y += step) grid.moveTo(x0, y).lineTo(x1, y)
    grid.stroke({ width: 1 / z, color: 0xffffff, alpha: 0.06 })
    // The world origin axes, a little stronger.
    grid.moveTo(0, y0).lineTo(0, y1).moveTo(x0, 0).lineTo(x1, 0).stroke({ width: 1 / z, color: 0xffffff, alpha: 0.15 })
  }

  function setWorld({ background, pixelArt: sharp }) {
    if (background) app.renderer.background.color = background
    if (sharp !== undefined && sharp !== pixelArt) {
      pixelArt = sharp
      for (const [src, t] of images) if (t && !alwaysSharp.has(src)) t.source.scaleMode = scaleMode()
    }
  }

  return {
    canvas: app.canvas,
    size: () => ({ width: app.screen.width, height: app.screen.height }),
    draw,
    setWorld,
    destroy: () => {
      observer.disconnect()
      lighting.destroy()
      densityQuery?.removeEventListener('change', densityChanged)
      for (const t of frames.values()) t.destroy(false)
      for (const t of characters.values()) t.destroy(true)
      for (const t of images.values()) t?.destroy(true)
      app.destroy(true, { children: true })
    },
  }
}
