import { useEffect, useRef, useState } from 'react'
import { createRenderer, handlesFor, HEIGHT, WIDTH } from './engine/renderer.js'
import { createGame } from './engine/runtime.js'
import { sheetsFor } from './engine/sheets.js'
import { pivotPoint } from './engine/pivot.js'
import { playView } from './engine/view.js'
import { descendants } from './project.js'
import { Locate, Maximize, Minimize, Moon, Scan, Sun, ZoomIn, ZoomOut } from 'lucide-react'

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

// selectedIds: everything selected; the last one is the main one (resize handles, Inspector).
// onSelect(ids) replaces the selection. onChangeMany({ id: changes }) changes several objects in one undo step.
export default function Stage({ project, audio, selectedIds, playing, onSelect, onChange, onChangeMany, onStatus, viewportRef, fullscreen, onFullscreen }) {
  const selectedId = selectedIds.at(-1) ?? null
  const host = useRef(null)
  const drag = useRef(null)
  const game = useRef(null)
  const redraw = useRef(() => {})
  const shown = useRef(null) // the view currently on screen, for turning pointer positions into world positions
  const screenArea = useRef(null) // while playing: where the game screen is on the canvas
  const [renderer, setRenderer] = useState(null)
  const [view, setView] = useState(null)
  const [marquee, setMarquee] = useState(null) // Shift-drag on empty space: the selection box
  const [lightPreview, setLightPreview] = useState(true) // the editor shows darkness as in the game; off lights everything up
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
      renderer.draw(objects, { view, selectedId, selectedIds, marquee, assets: assets.images, editing: true, world, lighting: lightPreview })
    }
    redraw.current()
  }, [renderer, view, playing, objects, selectedId, selectedIds, marquee, assets, world, lightPreview])

  useEffect(() => {
    if (!renderer || !playing) return
    audio.preload()
    const g = (game.current = createGame({ objects, world, screen: { width: WIDTH, height: HEIGHT }, sheets: sheetsFor(assets.images) }, audio))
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
      if (host.current) host.current.style.cursor = g.cursor // a hand over buttons
      const draw = () => {
        const { view: v, screenRect } = playView(renderer.size(), g.camera)
        shown.current = v
        screenArea.current = { ...screenRect, zoom: v.zoom }
        renderer.draw(g.objects, { view: v, screenRect, assets: assets.images, world: g.world })
      }
      redraw.current = draw
      draw()
      const vars = JSON.stringify(g.vars)
      const text = g.error ? `Error in ${g.error}` : `${g.paused ? 'Paused (waiting for Start)' : 'Playing'} · ${g.objects.length} objects · vars ${vars}`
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
    if (!o || o.locked || o.editorHidden || !v) return null
    const hit = handlesFor(o, v.zoom).find((h) => Math.hypot((h.x - v.x) * v.zoom - p.x, (h.y - v.y) * v.zoom - p.y) <= 7)
    return hit ? { ...hit, object: o } : null
  }

  // Dragging a handle: resize from the opposite edge, or rotate around the center.
  const dragHandle = (d, w, shift) => {
    const b = d.start
    if (d.rotate) {
      // Turn around the pivot point.
      const { x: cx, y: cy } = pivotPoint(b)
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
    const handle = e.button === 0 && selectedIds.length === 1 && !e.shiftKey && handleAt(p)
    if (handle) {
      drag.current = { handle: true, rotate: handle.rotate, sx: handle.sx, sy: handle.sy, start: { ...handle.object } }
      return
    }
    // Middle or right button always pans; left button drags an object, or pans on empty space.
    // Locked objects cannot be picked in the scene (select them in the Scene list instead).
    const o = e.button === 0 && objects.findLast((b) => !b.locked && !b.editorHidden && w.x >= b.x && w.x <= b.x + b.w && w.y >= b.y && w.y <= b.y + b.h)
    const adding = e.shiftKey || e.ctrlKey || e.metaKey
    if (o) {
      let ids
      if (adding) {
        // Shift or Ctrl click: add it to the selection, or take it out if it is already in.
        if (selectedIds.includes(o.id)) return onSelect(selectedIds.filter((id) => id !== o.id))
        ids = [...selectedIds, o.id]
      } else {
        // Clicking one of several selected keeps them all (to drag them together) and makes it the main one.
        ids = selectedIds.includes(o.id) ? [...selectedIds.filter((id) => id !== o.id), o.id] : [o.id]
      }
      onSelect(ids)
      // Everything selected moves together, with whatever is attached to it. Locked objects stay.
      const moving = new Set(ids.filter((id) => !objects.find((b) => b.id === id)?.locked))
      for (const id of [...moving]) descendants(objects, id).forEach((k) => moving.add(k))
      drag.current = {
        id: o.id, dx: w.x - o.x, dy: w.y - o.y,
        start: Object.fromEntries(objects.filter((b) => moving.has(b.id)).map((b) => [b.id, { x: b.x, y: b.y }])),
        // A click (no drag) on one of several selected objects selects just that one.
        collapse: !adding && ids.length > 1,
      }
      return
    }
    if (e.button === 0 && adding) {
      drag.current = { box: true, from: w, keep: selectedIds }
      return
    }
    if (e.button === 0) onSelect([])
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
    if (d.box) {
      setMarquee({ x: Math.min(d.from.x, w.x), y: Math.min(d.from.y, w.y), w: Math.abs(w.x - d.from.x), h: Math.abs(w.y - d.from.y) })
      return
    }
    const round = e.shiftKey ? Math.round : snap
    const first = d.start[d.id]
    const dx = round(w.x - d.dx) - first.x, dy = round(w.y - d.dy) - first.y
    if (!dx && !dy && !d.moved) return
    d.moved = true
    onChangeMany(Object.fromEntries(Object.entries(d.start).map(([id, s]) => [id, { x: s.x + dx, y: s.y + dy }])))
  }

  const pointerUp = (e) => {
    const d = drag.current
    if (d?.pan || d?.handle) setCursor('')
    if (d?.box) {
      // Add everything the box touches (except locked and editor-hidden objects).
      if (marquee) {
        const m = marquee
        const hits = objects.filter((o) => !o.locked && !o.editorHidden && o.x < m.x + m.w && o.x + o.w > m.x && o.y < m.y + m.h && o.y + o.h > m.y)
        onSelect([...new Set([...d.keep, ...hits.map((o) => o.id)])])
      }
      setMarquee(null)
    }
    if (d?.collapse && !d.moved) onSelect([d.id])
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
        title={playing ? '' : 'Wheel: zoom · Drag empty space or right/middle-drag: pan · Drag objects to move (Shift: 1 px) · Shift+click: select several · Shift+drag empty space: select with a box'} />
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
          {world.darkness > 0 && (
            <button className={lightPreview ? 'on' : ''} aria-pressed={lightPreview} onClick={() => setLightPreview(!lightPreview)}
              title={lightPreview ? 'Showing darkness as in the game. Click to light everything up while you build.' : 'Click to show darkness as in the game'}
              aria-label="Preview darkness">{lightPreview ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}</button>
          )}
        </div>
      )}
    </main>
  )
}
