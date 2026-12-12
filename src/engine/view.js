import { HEIGHT, WIDTH } from './renderer.js'

// While playing, the game screen is scaled to fit the canvas (keeping its shape) and centered.
// view: what the renderer shows. screenRect: where the game screen sits on the canvas.
export function playView({ width, height }, camera) {
  const zoom = Math.min(width / WIDTH, height / HEIGHT)
  const ox = (width - WIDTH * zoom) / 2, oy = (height - HEIGHT * zoom) / 2
  return {
    view: { zoom, x: camera.x - ox / zoom, y: camera.y - oy / zoom },
    screenRect: { x: ox, y: oy, w: WIDTH * zoom, h: HEIGHT * zoom },
  }
}

/** Turn a point on the canvas into world and game-screen positions for game.input.mouse. */
export function pointerToGame(p, view, screenRect) {
  return {
    x: p.x / view.zoom + view.x,
    y: p.y / view.zoom + view.y,
    screenX: (p.x - screenRect.x) / view.zoom,
    screenY: (p.y - screenRect.y) / view.zoom,
  }
}
