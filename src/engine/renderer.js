import { characterCanvas, characterFor, characterFrame } from './characters.js'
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
 *   o.flipX   mirror horizontally
 *   o.pivotX / o.pivotY  the point it rotates around, 0..1 across the box (default 0.5, the center)
 *   o.pinned  drawn on the screen (HUD) instead of in the world, so the camera does not move it
 * The canvas fills `host` and follows its size. onTextureReady and onResize tell the caller to redraw.
 *
 * A view says which part of the world is shown: { x, y } is the world point at the canvas top-left,
 * zoom is screen pixels per world pixel.
 */
export async function createRenderer({ host, onTextureReady, onResize } = {}) {
  const app = new Application()
  await app.init({ width: host.clientWidth || WIDTH, height: host.clientHeight || HEIGHT, background: '#1b2130', antialias: false })
  const grid = new Graphics() // behind objects, in world space
  const world = new Container()
  const hud = new Container() // pinned objects, in game-screen space, always above the world
  const overlay = new Graphics() // selection and game-screen frame, in world space
  const bars = new Graphics() // letterbox bars while playing, in canvas space
  app.stage.addChild(grid, world, hud, overlay, bars)

  // Follow the size of the host element (panels can change it, not just the window).
  const observer = new ResizeObserver(() => {
    const w = Math.max(1, Math.floor(host.clientWidth)), h = Math.max(1, Math.floor(host.clientHeight))
    if (w === app.screen.width && h === app.screen.height) return
    app.renderer.resize(w, h)
    onResize?.()
  })
  observer.observe(host)
  const nodes = new Map()
  const images = new Map() // src -> Texture | null while loading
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

  function imageTexture(src) {
    if (!src) return null
    if (!images.has(src)) {
      images.set(src, null)
      const img = new Image()
      img.onload = () => {
        const t = Texture.from(img)
        t.source.scaleMode = scaleMode()
        images.set(src, t)
        onTextureReady?.()
      }
      img.onerror = () => images.delete(src)
      img.src = src
    }
    return images.get(src)
  }

  function frameTexture(src, count, index) {
    const base = imageTexture(src)
    if (!base || count <= 1) return base
    const i = ((Math.floor(index) % count) + count) % count
    const key = `${src}|${count}|${i}`
    if (!frames.has(key)) {
      const w = base.source.width / count
      frames.set(key, new Texture({ source: base.source, frame: new Rectangle(i * w, 0, w, base.source.height) }))
    }
    return frames.get(key)
  }

  function makeNode() {
    const node = {
      box: new Container(),
      sprite: new Sprite(),
      tiles: new TilingSprite({ texture: Texture.WHITE }),
      label: new Text({ style: { fontSize: 20, fill: '#ffffff' } }),
    }
    node.sprite.anchor.set(0.5)
    node.tiles.anchor.set(0.5)
    node.label.anchor.set(0.5)
    node.box.addChild(node.sprite, node.tiles, node.label)
    return node
  }

  /**
   * view: { x, y, zoom } (see above)
   * editing: draw the grid, the game-screen frame and the selection
   * assets: the project's image assets, { id: { src } }
   * screenRect: while playing, the canvas area the game fills; everything outside is covered
   */
  function draw(objects, { view = { x: 0, y: 0, zoom: 1 }, selectedId, assets = {}, editing = false, screenRect } = {}) {
    const alive = new Set()
    const time = performance.now() / 1000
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
      const px = o.pivotX ?? 0.5, py = o.pivotY ?? 0.5
      node.box.position.set(o.x + o.w * px, o.y + o.h * py)
      const ox = o.w * (0.5 - px), oy = o.h * (0.5 - py)
      node.sprite.position.set(ox, oy)
      node.tiles.position.set(ox, oy)
      node.label.position.set(ox, oy)
      node.box.angle = o.angle || 0
      node.box.alpha = o.opacity ?? 1
      node.box.visible = !o.hidden

      const src = assets[o.image]?.src
      const frameCount = Math.max(1, Math.floor(o.frames || 1))
      const texture = src ? frameTexture(src, frameCount, o.frame || 0) : null
      const tiled = !!(o.tile && texture && frameCount === 1)
      const flip = o.flipX ? -1 : 1

      node.label.visible = !!o.text
      node.sprite.visible = !o.text && !tiled
      node.tiles.visible = !o.text && tiled

      if (o.text) {
        node.label.text = o.text
        node.label.style.fill = o.color
        node.label.style.fontSize = o.fontSize || 20
        node.label.scale.x = flip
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
        node.sprite.roundPixels = pixelArt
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

    grid.clear()
    overlay.clear()
    bars.clear()
    if (editing) {
      drawGrid(view)
      overlay.rect(0, 0, WIDTH, HEIGHT).stroke({ width: 2 / z, color: 0xffffff, alpha: 0.35 })
      const s = objects.find((o) => o.id === selectedId)
      if (s?.locked) {
        // Locked: outline only, no handles.
        overlay.rect(s.x, s.y, s.w, s.h).stroke({ width: 2 / z, color: 0x9aa4b5, alpha: 0.8 })
      } else if (s) {
        const orange = 0xff9340
        overlay.rect(s.x, s.y, s.w, s.h).stroke({ width: 2 / z, color: orange })
        // The pivot: a small ring where it rotates around.
        const pivot = { x: s.x + s.w * (s.pivotX ?? 0.5), y: s.y + s.h * (s.pivotY ?? 0.5) }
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
      for (const t of images.values()) if (t) t.source.scaleMode = scaleMode()
    }
  }

  return {
    canvas: app.canvas,
    size: () => ({ width: app.screen.width, height: app.screen.height }),
    draw,
    setWorld,
    destroy: () => {
      observer.disconnect()
      for (const t of frames.values()) t.destroy(false)
      for (const t of characters.values()) t.destroy(true)
      for (const t of images.values()) t?.destroy(true)
      app.destroy(true, { children: true })
    },
  }
}
