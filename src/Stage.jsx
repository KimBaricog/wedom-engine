import { useEffect, useRef, useState } from 'react'
import { createRenderer, handlesFor, HEIGHT, WIDTH } from './engine/renderer.js'
import { createGame } from './engine/runtime.js'
import { playView } from './engine/view.js'
import { Locate, Maximize, Minimize, Scan, ZoomIn, ZoomOut } from 'lucide-react'

const snap = (n) => Math.round(n / 10) * 10
const STEP = 1 / 60
const MIN_ZOOM = 0.1, MAX_ZOOM = 8
const MIN_SIZE = 2
const CURSORS = { '-1,-1': 'nwse-resize', '1,1': 'nwse-resize', '1,-1': 'nesw-resize', '-1,1': 'nesw-resize',
  '0,-1': 'ns-resize', '0,1': 'ns-resize', '-1,0': 'ew-resize', '1,0': 'ew-resize' }
const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))

// Editor view that shows the whole game screen, centered, with a little margin.
function fitView({ width, height }) {
  const zoom = clampZoom(Math.min(width / WIDTH, height / HEIGHT) * 0.92)
  return { zoom, x: WIDTH / 2 - width / 2 / zoom, y: HEIGHT / 2 - height / 2 / zoom }
}

export default function Stage({ project, audio, selectedId, playing, onSelect, onChange, onStatus, viewportRef, fullscreen, onFullscreen }) {
  const host = useRef(null)
  const drag = useRef(null)
  const game = useRef(null)
  const redraw = useRef(() => {})
  const shown = useRef(null) // the view currently on screen, for turning pointer positions into world positions
  const screenArea = useRef(null) // while playing: where the game screen is on the canvas
  const [renderer, setRenderer] = useState(null)
  const [view, setView] = useState(null)
  const { objects, assets, world } = project

  useEffect(() => {
    let made, closed = false
    createRenderer({ host: host.current, onTextureReady: () => redraw.current(), onResize: () => redraw.current() }).then((r) => {
      if (closed) return r.destroy()
      made = r
      host.current.appendChild(r.canvas)
      setRenderer(r)
      setView(fitView(r.size()))
    })
    return () => { closed = true; made?.destroy() }
  }, [])

  useEffect(() => {
    renderer?.setWorld(world)
  }, [renderer, world])

  // Editing: draw whenever something changes (and when an image loads or the panel resizes).
  useEffect(() => {
    if (!renderer || !view || playing) return
    redraw.current = () => {
      shown.current = view
      renderer.draw(objects, { view, selectedId, assets: assets.images, editing: true })
    }
    redraw.current()
  }, [renderer, view, playing, objects, selectedId, assets])

  useEffect(() => {
    if (!renderer || !playing) return
    audio.preload()
    const g = (game.current = createGame({ objects, world, screen: { width: WIDTH, height: HEIGHT } }, audio))
    const down = (e) => {
      if (e.target.closest?.('input, textarea, select, [contenteditable]')) return
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      if (!e.repeat) g.hits.add(e.code)
      g.keys.add(e.code)
    }
    const up = (e) => g.keys.delete(e.code)
    const blur = () => g.keys.clear()
    let last = performance.now(), acc = 0, id, status = ''
    const frame = (now) => {
      acc += Math.min((now - last) / 1000, 0.25)
      last = now
      for (; acc >= STEP; acc -= STEP) g.step(STEP)
      const draw = () => {
        const { view: v, screenRect } = playView(renderer.size(), g.camera)
        shown.current = v
        screenArea.current = { ...screenRect, zoom: v.zoom }
        renderer.draw(g.objects, { view: v, screenRect, assets: assets.images })
      }
      redraw.current = draw
      draw()
      const vars = JSON.stringify(g.vars)
      const text = g.error ? `Error in ${g.error}` : `Playing · ${g.objects.length} objects · vars ${vars}`
      if (text !== status) onStatus((status = text))
      id = requestAnimationFrame(frame)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    id = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      audio.stopAll()
      game.current = null
      onStatus('')
    }
    // Restart only when Play is pressed, not when unrelated settings change mid-game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderer, playing])

  // Zoom keeping the world point under `at` (canvas pixels) in place.
  const zoomAt = (factor, at) => setView((v) => {
    if (!v) return v
    const zoom = clampZoom(v.zoom * factor)
    const p = at ?? { x: renderer.size().width / 2, y: renderer.size().height / 2 }
    return { zoom, x: v.x + p.x / v.zoom - p.x / zoom, y: v.y + p.y / v.zoom - p.y / zoom }
  })

  // Mouse wheel (and trackpad pinch) zooms. Needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const el = host.current
    if (!el || playing || !renderer) return
    const wheel = (e) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const speed = e.ctrlKey ? 0.01 : 0.0015 // pinch gestures report small deltas
      zoomAt(Math.exp(-e.deltaY * speed), { x: e.clientX - r.left, y: e.clientY - r.top })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, renderer])

  const canvasPoint = (e) => {
    const r = host.current.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const worldPoint = (p) => {
    const v = shown.current || { x: 0, y: 0, zoom: 1 }
    return { x: p.x / v.zoom + v.x, y: p.y / v.zoom + v.y }
  }

  const mouse = (e, extra) => {
    const g = game.current
    if (!g) return
    const p = canvasPoint(e), s = screenArea.current
    const screen = s ? { screenX: (p.x - s.x) / s.zoom, screenY: (p.y - s.y) / s.zoom } : {}
    Object.assign(g.input.mouse, worldPoint(p), screen, extra)
  }

  const setCursor = (c) => { host.current.style.cursor = c }

  // The handle of the selected object under a canvas point, if any.
  const handleAt = (p) => {
    const o = objects.find((b) => b.id === selectedId)
    const v = shown.current
    if (!o || o.locked || !v) return null
    const hit = handlesFor(o, v.zoom).find((h) => Math.hypot((h.x - v.x) * v.zoom - p.x, (h.y - v.y) * v.zoom - p.y) <= 7)
    return hit ? { ...hit, object: o } : null
  }

  // Dragging a handle: resize from the opposite edge, or rotate around the center.
  const dragHandle = (d, w, shift) => {
    const b = d.start
    if (d.rotate) {
      // Turn around the pivot point.
      const cx = b.x + b.w * (b.pivotX ?? 0.5), cy = b.y + b.h * (b.pivotY ?? 0.5)
      let angle = Math.atan2(w.y - cy, w.x - cx) * 180 / Math.PI + 90
      if (!shift) angle = Math.round(angle / 15) * 15 // Shift: free rotation
      return onChange(b.id, { angle: Math.round(((angle % 360) + 360) % 360) })
    }
    const round = shift ? Math.round : snap
    const changes = {}
    if (d.sx === -1) {
      const right = b.x + b.w
      changes.x = Math.min(round(w.x), right - MIN_SIZE)
      changes.w = right - changes.x
    } else if (d.sx === 1) {
      changes.w = Math.max(MIN_SIZE, round(w.x) - b.x)
    }
    if (d.sy === -1) {
      const bottom = b.y + b.h
      changes.y = Math.min(round(w.y), bottom - MIN_SIZE)
      changes.h = bottom - changes.y
    } else if (d.sy === 1) {
      changes.h = Math.max(MIN_SIZE, round(w.y) - b.y)
    }
    onChange(b.id, changes)
  }

  const pointerDown = (e) => {
    if (playing) return mouse(e, { down: true, clicked: true })
    if (!view) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = canvasPoint(e)
    const w = worldPoint(p)
    const handle = e.button === 0 && handleAt(p)
    if (handle) {
      drag.current = { handle: true, rotate: handle.rotate, sx: handle.sx, sy: handle.sy, start: { ...handle.object } }
      return
    }
    // Middle or right button always pans; left button drags an object, or pans on empty space.
    // Locked objects cannot be picked in the scene (select them in the Scene list instead).
    const o = e.button === 0 && objects.findLast((b) => !b.locked && w.x >= b.x && w.x <= b.x + b.w && w.y >= b.y && w.y <= b.y + b.h)
    if (o) {
      onSelect(o.id)
      drag.current = { id: o.id, dx: w.x - o.x, dy: w.y - o.y }
      return
    }
    if (e.button === 0) onSelect(null)
    drag.current = { pan: true, sx: p.x, sy: p.y, vx: view.x, vy: view.y }
    setCursor('grabbing')
  }

  const pointerMove = (e) => {
    if (playing) return mouse(e)
    const d = drag.current
    const p = canvasPoint(e)
    if (!d) {
      // Hovering: show what dragging here would do.
      const h = handleAt(p)
      setCursor(h ? (h.rotate ? 'crosshair' : CURSORS[`${h.sx},${h.sy}`]) : '')
      return
    }
    if (d.handle) return dragHandle(d, worldPoint(p), e.shiftKey)
    if (d.pan) {
      setView((v) => ({ ...v, x: d.vx - (p.x - d.sx) / v.zoom, y: d.vy - (p.y - d.sy) / v.zoom }))
      return
    }
    const w = worldPoint(p)
    const round = e.shiftKey ? Math.round : snap
    onChange(d.id, { x: round(w.x - d.dx), y: round(w.y - d.dy) })
  }

  const pointerUp = (e) => {
    if (drag.current?.pan || drag.current?.handle) setCursor('')
    drag.current = null
    mouse(e, { down: false })
  }

  const focusSelected = () => {
    const o = objects.find((b) => b.id === selectedId)
    if (!o || !renderer) return
    const { width, height } = renderer.size()
    setView((v) => ({ ...v, x: o.x + o.w / 2 - width / 2 / v.zoom, y: o.y + o.h / 2 - height / 2 / v.zoom }))
  }

  return (
    <main className="viewport" ref={viewportRef}>
      <div className="canvas-host" ref={host} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp}
        onContextMenu={(e) => e.preventDefault()}
        title={playing ? '' : 'Wheel: zoom · Drag empty space or right/middle-drag: pan · Drag objects to move (Shift: 1 px)'} />
      {playing && (
        <button className="fullscreen-button" onClick={(e) => { e.currentTarget.blur(); onFullscreen() }} title={fullscreen ? 'Exit full screen (Esc)' : 'Full screen (Alt+Enter)'}>
          {fullscreen ? <><Minimize size={16} aria-hidden="true" />Exit full screen</> : <><Maximize size={16} aria-hidden="true" />Full screen</>}
        </button>
      )}
      {!playing && view && (
        <div className="zoom-bar">
          <button onClick={() => zoomAt(1 / 1.25)} title="Zoom out" aria-label="Zoom out"><ZoomOut size={16} aria-hidden="true" /></button>
          <button className="zoom-level" onClick={() => zoomAt(1 / view.zoom)} title="Back to 100%">{Math.round(view.zoom * 100)}%</button>
          <button onClick={() => zoomAt(1.25)} title="Zoom in" aria-label="Zoom in"><ZoomIn size={16} aria-hidden="true" /></button>
          <button onClick={() => setView(fitView(renderer.size()))} title="Show the whole game screen" aria-label="Fit"><Scan size={16} aria-hidden="true" /></button>
          <button onClick={focusSelected} disabled={!selectedId} title="Center the selected object" aria-label="Center the selected object"><Locate size={16} aria-hidden="true" /></button>
        </div>
      )}
    </main>
  )
}
