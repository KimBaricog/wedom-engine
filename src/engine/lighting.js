// Light and darkness, drawn by the renderer on top of the world (the HUD stays above, so it is never dark).
//
// World settings:
//   world.darkness   0 (off, normal daylight) .. 1 (pitch dark)
//   world.darkColor  the color of the dark, e.g. night blue
// Object settings:
//   o.light            radius of the light it gives off, in world pixels (0 or empty: no light)
//   o.lightColor       its color (default warm white)
//   o.lightBrightness  0..1 (default 1)
//   o.glow             0..1: a soft halo around the object, seen even without darkness
//   o.flicker          light and glow waver like a flame
//
// How it works: a "light map" the size of the canvas is filled with the darkness color, every light adds a soft
// circle of its color to it, and the map is laid over the world with multiply blending: white leaves the world as
// it is, dark colors darken it, colored light tints it. Glows are soft circles added on top, so they shine in the dark.
import { Container, Graphics, RenderTexture, Sprite, Texture } from 'pixi.js'

export const LIGHT_DEFAULTS = { lightColor: '#ffd890', lightBrightness: 1, darkColor: '#0a0f24' }
const SIZE = 256 // of the soft circle texture

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0))
const hex = (c) => parseInt(String(c || '#ffffff').replace('#', '').padEnd(6, '0').slice(0, 6), 16) || 0
const mix = (a, b, t) => {
  const ch = (n, s) => (n >> s) & 255
  return [16, 8, 0].reduce((out, s) => out | (Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s), 0)
}

/** Whether an object gives off light or glows. */
export const isLight = (o) => Number(o.light) > 0 || Number(o.glow) > 0

/** Brightness wobble for flickering lights: about 0.8..1, different for every object. */
function flicker(o, time) {
  if (!o.flicker) return 1
  let h = 0
  for (const c of String(o.id)) h = (h * 31 + c.charCodeAt(0)) | 0
  const p = (h % 1000) / 159
  return 0.9 + 0.06 * Math.sin(time * 11 + p) + 0.04 * Math.sin(time * 23.7 + p * 3)
}

/** A white circle, solid in the middle and fading smoothly to clear at the edge. */
function softCircle() {
  const c = document.createElement('canvas')
  c.width = c.height = SIZE
  const g = c.getContext('2d')
  const r = SIZE / 2
  const grad = g.createRadialGradient(r, r, 0, r, r, r)
  // Bright most of the way out, then a soft edge: the radius is roughly where the light ends.
  for (const [at, a] of [[0, 1], [0.3, 0.92], [0.55, 0.65], [0.8, 0.25], [1, 0]]) grad.addColorStop(at, `rgba(255,255,255,${a})`)
  g.fillStyle = grad
  g.fillRect(0, 0, SIZE, SIZE)
  return c
}

export function createLighting(app) {
  const soft = Texture.from(softCircle(), true)
  // What goes into the light map (never on the stage itself).
  const scene = new Container()
  const fill = new Graphics()
  const lamps = new Container()
  scene.addChild(fill, lamps)
  let map = RenderTexture.create({ width: 1, height: 1 })
  const layer = new Sprite(map) // the light map over the world
  layer.blendMode = 'multiply'
  layer.visible = false
  const glows = new Container() // halos, above the light map

  // Reuse sprites from frame to frame: show the first n, hide the rest.
  function pool(container, n) {
    while (container.children.length < n) {
      const s = new Sprite(soft)
      s.anchor.set(0.5)
      s.blendMode = 'add'
      container.addChild(s)
    }
    container.children.forEach((s, i) => { s.visible = i < n })
    return container.children
  }

  function fitMap(w, h) {
    if (map.width === w && map.height === h) return
    const old = map
    map = RenderTexture.create({ width: w, height: h })
    layer.texture = map
    old.destroy(true)
  }

  /**
   * sources: [{ o, x, y }]: objects that light or glow, with their middle on the canvas (CSS pixels)
   * zoom: canvas pixels per world pixel; darken: false shows no darkness (the editor's lighting preview off)
   */
  function update(sources, { zoom, world = {}, time = 0, darken = true }) {
    const darkness = clamp01(world.darkness)
    layer.visible = darken && darkness > 0
    if (layer.visible) {
      const { width, height } = app.screen
      fitMap(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)))
      fill.clear().rect(0, 0, width, height).fill(mix(0xffffff, hex(world.darkColor || LIGHT_DEFAULTS.darkColor), darkness))
      const lights = sources.filter((s) => Number(s.o.light) > 0)
      const sprites = pool(lamps, lights.length)
      lights.forEach(({ o, x, y }, i) => {
        const f = flicker(o, time)
        const s = sprites[i]
        s.position.set(x, y)
        s.scale.set((Number(o.light) * 2 * zoom * Math.sqrt(f)) / SIZE)
        s.tint = hex(o.lightColor || LIGHT_DEFAULTS.lightColor)
        s.alpha = clamp01(o.lightBrightness ?? LIGHT_DEFAULTS.lightBrightness) * f // not opacity: an invisible object can be a light
      })
      app.renderer.render({ container: scene, target: map, clear: true })
    }

    const glowing = sources.filter((s) => Number(s.o.glow) > 0)
    const halos = pool(glows, glowing.length)
    glowing.forEach(({ o, x, y }, i) => {
      const f = flicker(o, time)
      const s = halos[i]
      s.position.set(x, y)
      s.scale.set((Math.max(o.w, o.h) * 2.2 * zoom * f) / SIZE)
      s.tint = hex(o.lightColor || o.color || LIGHT_DEFAULTS.lightColor)
      s.alpha = clamp01(o.glow) * f * (o.opacity ?? 1)
    })
  }

  return {
    layer,
    glows,
    update,
    destroy() {
      map.destroy(true)
      soft.destroy(true)
      scene.destroy({ children: true })
    },
  }
}
