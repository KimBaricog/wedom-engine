// Pixel drawings saved as image assets: a sprite strip PNG (every frame side by side) plus a `pixel` note
// { w, h, frames, fps, anims } that says where each named animation sits in the strip (see engine/sheets.js).
// In the pixel editor a drawing is { w, h, anims: [{ name, fps, loop, frames: [RGBA pixel arrays] }] }.
import { sheetOf } from './engine/sheets.js'

export const MAX_SIZE = 256 // per frame, in pixels
export const ONCE = ['jump', 'attack', 'hurt', 'die'] // animations that usually play once and stop on the last frame

export const blankFrame = (w, h) => new Uint8ClampedArray(w * h * 4)

export const newAnimation = (name, frames, fps = 8) => ({ name, fps, loop: !ONCE.includes(name), frames })

export const newDrawing = (w = 32, h = 32) => ({ w, h, anims: [newAnimation('idle', [blankFrame(w, h)])] })

/** Loads an image asset as a drawing, or { error }. Ordinary images open as one frame of "idle". */
export function loadPixels(asset) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const sheet = sheetOf(asset.pixel) ?? { total: 1, anims: [{ name: 'idle', start: 0, count: 1, fps: 8, loop: true }] }
      const w = Math.floor(img.width / sheet.total), h = img.height
      if (w > MAX_SIZE || h > MAX_SIZE) return resolve({ error: `This image is ${w}×${h} pixels per frame. The pixel editor opens images up to ${MAX_SIZE}×${MAX_SIZE}.` })
      if (!w || !h) return resolve({ error: 'This image is empty.' })
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = h
      const ctx = c.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0)
      const frame = (i) => new Uint8ClampedArray(ctx.getImageData(i * w, 0, w, h).data)
      const anims = sheet.anims.map((a) => ({
        name: a.name, fps: a.fps || 8, loop: a.loop !== false,
        frames: Array.from({ length: Math.max(1, a.count) }, (_, k) => frame(a.start + k)),
      }))
      resolve({ w, h, anims })
    }
    img.onerror = () => resolve({ error: 'This image could not be opened.' })
    img.src = asset.src
  })
}

/** A drawing as an image asset's { src, pixel }: one PNG strip, animations one after another. */
export function packDrawing({ w, h, anims }) {
  const frames = anims.flatMap((a) => a.frames)
  const c = document.createElement('canvas')
  c.width = w * frames.length
  c.height = h
  const ctx = c.getContext('2d')
  frames.forEach((f, i) => ctx.putImageData(new ImageData(f, w, h), i * w, 0))
  let start = 0
  const meta = anims.map((a) => {
    const m = { name: a.name.trim() || 'animation', start, count: a.frames.length, fps: a.fps, loop: a.loop }
    start += a.frames.length
    return m
  })
  return { src: c.toDataURL('image/png'), pixel: { w, h, frames: frames.length, fps: anims[0].fps, anims: meta } }
}
