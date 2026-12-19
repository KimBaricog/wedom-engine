// Pixel editor: draw a character, weapon or item pixel by pixel, in one or more animation frames.
// It saves a sprite strip (the frames side by side in one PNG), the same kind of image the engine
// shows; a drawing can hold several named animations (idle, walk, jump...) one after another in it.
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight, Brush, ChevronLeft, ChevronRight, Columns2, Copy, Eraser, Grid3x3, Layers, PaintBucket,
  Pause, Pipette, Play, Plus, Redo2, Slash, Square, Trash, Undo2, X,
} from 'lucide-react'
import { newAnimation, ONCE, packDrawing } from './pixels.js'
import { animKey, AUTO_RULES } from './engine/sheets.js'

const SIZES = [8, 12, 16, 24, 32, 48, 64, 96, 128]
const HISTORY = 100
const PALETTE = [
  '#000000', '#3b3f4a', '#7a808c', '#c3c8d0', '#ffffff', '#5a2e1d', '#9b5a34', '#d9a066',
  '#f4d6a8', '#7d1d2f', '#d63a3a', '#ff8a5c', '#ffd23f', '#f6f08a', '#1e5631', '#3fa34d',
  '#9be36c', '#164b6b', '#2f86c9', '#7cc7f2', '#3d2a6b', '#7b4fc9', '#d77fd6', '#ff9fc2',
]
const TOOLS = [
  { id: 'pencil', label: 'Pencil', key: 'b', Icon: Brush },
  { id: 'eraser', label: 'Eraser', key: 'e', Icon: Eraser },
  { id: 'fill', label: 'Fill', key: 'g', Icon: PaintBucket },
  { id: 'line', label: 'Line', key: 'l', Icon: Slash },
  { id: 'rect', label: 'Rectangle', key: 'r', Icon: Square },
  { id: 'picker', label: 'Pick color', key: 'i', Icon: Pipette },
]
const CLEAR = [0, 0, 0, 0]
const NAME_IDEAS = ['idle', 'walk', 'run', 'jump', 'fall', 'attack', 'hurt', 'fly']

const blank = (w, h) => new Uint8ClampedArray(w * h * 4)
const toRgba = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]
}
const toHex = (d, i) => '#' + [d[i], d[i + 1], d[i + 2]].map((c) => c.toString(16).padStart(2, '0')).join('')

/** The pixels on a straight line between two points (Bresenham), both ends included. */
function linePoints(x0, y0, x1, y1) {
  const points = []
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  for (;;) {
    points.push([x0, y0])
    if (x0 === x1 && y0 === y1) return points
    const e2 = 2 * err
    if (e2 >= dy) { err += dy; x0 += sx }
    if (e2 <= dx) { err += dx; y0 += sy }
  }
}

function rectPoints(x0, y0, x1, y1) {
  const [l, r, t, b] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1)]
  return [...linePoints(l, t, r, t), ...linePoints(l, b, r, b), ...linePoints(l, t, l, b), ...linePoints(r, t, r, b)]
}

/** Colors the area of same-colored pixels around (x, y). All fully clear pixels count as one color. */
function floodFill(data, w, h, x, y, color) {
  const i0 = (y * w + x) * 4
  const target = data.slice(i0, i0 + 4)
  const same = (i) => (target[3] === 0 ? data[i + 3] === 0
    : data[i] === target[0] && data[i + 1] === target[1] && data[i + 2] === target[2] && data[i + 3] === target[3])
  if (target[3] === color[3] && (color[3] === 0 || target.every((c, k) => c === color[k]))) return
  const stack = [[x, y]]
  while (stack.length) {
    const [px, py] = stack.pop()
    if (px < 0 || py < 0 || px >= w || py >= h) continue
    const i = (py * w + px) * 4
    if (!same(i)) continue
    data.set(color, i)
    stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1])
  }
}

/** A frame at a new size. The drawing stays centered at the bottom, so a character keeps its feet on the ground. */
function resizeFrame(data, w, h, nw, nh) {
  const out = blank(nw, nh)
  const dx = Math.floor((nw - w) / 2), dy = nh - h
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tx = x + dx, ty = y + dy
      if (tx >= 0 && ty >= 0 && tx < nw && ty < nh) out.set(data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (ty * nw + tx) * 4)
    }
  }
  return out
}

function flipFrame(data, w, h) {
  const out = blank(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) out.set(data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (y * w + (w - 1 - x)) * 4)
  }
  return out
}

/** Draws one frame's pixels onto `ctx`, scaled up without blurring. */
function drawPixels(ctx, scratch, data, w, h, scale) {
  scratch.width = w
  scratch.height = h
  scratch.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(scratch, 0, 0, w * scale, h * scale)
}

function drawCanvas(canvas, scratch, { doc, frame, previous, cell, grid }) {
  const { w, h } = doc
  const W = w * cell, H = h * cell
  if (canvas.width !== W) canvas.width = W
  if (canvas.height !== H) canvas.height = H
  const ctx = canvas.getContext('2d')
  // A checkerboard shows which pixels are clear.
  ctx.fillStyle = '#2b303c'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#353b49'
  const sq = Math.max(4, Math.round(cell / 2))
  for (let y = 0; y < H; y += sq) for (let x = (y / sq) % 2 ? sq : 0; x < W; x += sq * 2) ctx.fillRect(x, y, sq, sq)
  // Onion skin: the frame before, faint, to line up the movement.
  if (previous) {
    ctx.globalAlpha = 0.28
    drawPixels(ctx, scratch, previous, w, h, cell)
    ctx.globalAlpha = 1
  }
  drawPixels(ctx, scratch, frame, w, h, cell)
  if (grid && cell >= 6) {
    ctx.lineWidth = 1
    for (let x = 1; x < w; x++) {
      ctx.strokeStyle = x % 8 ? '#ffffff14' : '#ffffff30'
      ctx.beginPath(); ctx.moveTo(x * cell + 0.5, 0); ctx.lineTo(x * cell + 0.5, H); ctx.stroke()
    }
    for (let y = 1; y < h; y++) {
      ctx.strokeStyle = y % 8 ? '#ffffff14' : '#ffffff30'
      ctx.beginPath(); ctx.moveTo(0, y * cell + 0.5); ctx.lineTo(W, y * cell + 0.5); ctx.stroke()
    }
  }
}

function FrameThumb({ data, w, h, scratch }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current
    const scale = Math.max(1, Math.floor(48 / Math.max(w, h)))
    c.width = w * scale
    c.height = h * scale
    drawPixels(c.getContext('2d'), scratch, data, w, h, scale)
  }, [data, w, h, scratch])
  return <canvas ref={ref} />
}

/**
 * The editor window. `start` is a drawing { w, h, anims: [{ name, fps, loop, frames }] } (see pixels.js) and
 * `name` its name; onSave gets { name, src, pixel }.
 */
export default function PixelEditor({ start, name: startName, isNew, onSave, onClose }) {
  const [doc, setDoc] = useState(start)
  const [ai, setAi] = useState(0) // the animation being edited
  const [cur, setCur] = useState(0) // its frame being edited
  const [hist, setHist] = useState({ undo: [], redo: [] })
  const [name, setName] = useState(startName)
  const [tool, setTool] = useState('pencil')
  const [color, setColor] = useState('#d63a3a')
  const [recent, setRecent] = useState([])
  const [mirror, setMirror] = useState(false)
  const [onion, setOnion] = useState(true)
  const [grid, setGrid] = useState(true)
  const [playing, setPlaying] = useState(true)
  const [hover, setHover] = useState(null)
  const [area, setArea] = useState({ w: 600, h: 500 })
  const [scratch] = useState(() => document.createElement('canvas'))
  const root = useRef(null)
  const canvas = useRef(null)
  const holder = useRef(null)
  const preview = useRef(null)
  const stroke = useRef(null)

  const { w, h, anims } = doc
  const anim = anims[ai]
  const { frames, fps } = anim
  const frame = frames[cur]
  const previous = onion && cur > 0 ? frames[cur - 1] : null
  const cell = Math.max(1, Math.min(48, Math.floor(Math.min((area.w - 24) / w, (area.h - 24) / h))))
  const changed = hist.undo.length > 0
  const sameName = anims.some((a, i) => i !== ai && animKey(a.name) === animKey(anim.name))

  useEffect(() => root.current?.focus(), [])

  // The canvas grows with the space it has.
  useEffect(() => {
    const el = holder.current
    const observer = new ResizeObserver(() => setArea({ w: el.clientWidth, h: el.clientHeight }))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    drawCanvas(canvas.current, scratch, { doc, frame, previous, cell, grid })
  }, [doc, frame, previous, cell, grid, scratch])

  // The preview plays the animation being edited, the way the game will.
  useEffect(() => {
    const c = preview.current
    const scale = Math.max(1, Math.floor(112 / Math.max(w, h)))
    c.width = w * scale
    c.height = h * scale
    const ctx = c.getContext('2d')
    const n = frames.length
    // One that plays once rests on its last frame for a moment, then starts again.
    const cycle = anim.loop ? n : n + Math.ceil(fps * 0.8)
    let raf = 0
    const tick = (t) => {
      const i = playing ? Math.min(Math.floor((t / 1000) * fps) % cycle, n - 1) : cur
      ctx.clearRect(0, 0, c.width, c.height)
      drawPixels(ctx, scratch, frames[i], w, h, scale)
      if (playing) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [frames, w, h, fps, anim.loop, playing, cur, scratch])

  /** Every change goes through here, so it can be undone. */
  const commit = (next, nextCur = cur, nextAi = ai) => {
    setHist((hs) => ({ undo: [...hs.undo.slice(1 - HISTORY), { doc, ai, cur }], redo: [] }))
    const a = Math.max(0, Math.min(nextAi, next.anims.length - 1))
    setDoc(next)
    setAi(a)
    setCur(Math.max(0, Math.min(nextCur, next.anims[a].frames.length - 1)))
  }
  const restore = (state) => {
    setDoc(state.doc)
    setAi(state.ai)
    setCur(state.cur)
  }
  const undo = () => {
    const prev = hist.undo.at(-1)
    if (!prev) return
    setHist({ undo: hist.undo.slice(0, -1), redo: [...hist.redo, { doc, ai, cur }] })
    restore(prev)
  }
  const redo = () => {
    const next = hist.redo.at(-1)
    if (!next) return
    setHist({ undo: [...hist.undo, { doc, ai, cur }], redo: hist.redo.slice(0, -1) })
    restore(next)
  }
  const withAnim = (changes) => ({ ...doc, anims: anims.map((a, i) => (i === ai ? { ...a, ...changes } : a)) })
  const withFrames = (next) => withAnim({ frames: next })
  const withFrame = (data) => withFrames(frames.map((f, i) => (i === cur ? data : f)))
  // Name, speed and repeat change without filling the undo list with every key typed.
  const setAnim = (changes) => setDoc(withAnim(changes))
  // Renamed to jump, attack...: plays once, unless Repeat was set by hand.
  const usualLoop = (n) => !ONCE.includes(animKey(n))
  const renameAnim = (n) => setAnim({ name: n, ...(anim.loop === usualLoop(anim.name) && { loop: usualLoop(n) }) })

  const cellAt = (e) => {
    const r = canvas.current.getBoundingClientRect()
    return [Math.floor(((e.clientX - r.left) / r.width) * w), Math.floor(((e.clientY - r.top) / r.height) * h)]
  }
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h
  const plot = (data, points, rgba) => {
    for (const [x, y] of points) {
      if (inside(x, y)) data.set(rgba, (y * w + x) * 4)
      if (mirror && inside(w - 1 - x, y)) data.set(rgba, (y * w + (w - 1 - x)) * 4)
    }
  }
  const pickColor = (c) => {
    setColor(c)
    setRecent((r) => [c, ...r.filter((x) => x !== c)].slice(0, 10))
  }

  const strokeTo = (st, x, y) => {
    if (st.tool === 'pencil' || st.tool === 'eraser') {
      plot(st.work, linePoints(st.last[0], st.last[1], x, y), st.rgba)
      st.last = [x, y]
    } else {
      st.work.set(st.base)
      const [x0, y0] = st.start
      plot(st.work, st.tool === 'line' ? linePoints(x0, y0, x, y) : rectPoints(x0, y0, x, y), st.rgba)
    }
    drawCanvas(canvas.current, scratch, { doc, frame: st.work, previous, cell, grid })
  }

  const onPointerDown = (e) => {
    if (e.button !== 0 && e.button !== 2) return
    e.preventDefault()
    const [x, y] = cellAt(e)
    const t = e.button === 2 ? 'eraser' : tool // right-click always erases
    if (t === 'picker') {
      if (inside(x, y) && frame[(y * w + x) * 4 + 3] > 0) {
        pickColor(toHex(frame, (y * w + x) * 4))
        setTool('pencil')
      }
      return
    }
    const rgba = t === 'eraser' ? CLEAR : toRgba(color)
    if (t !== 'eraser') pickColor(color)
    if (t === 'fill') {
      if (!inside(x, y)) return
      const work = frame.slice()
      floodFill(work, w, h, x, y, rgba)
      if (mirror) floodFill(work, w, h, w - 1 - x, y, rgba)
      commit(withFrame(work))
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    stroke.current = { tool: t, rgba, base: frame, work: frame.slice(), start: [x, y], last: [x, y] }
    strokeTo(stroke.current, x, y)
  }
  const onPointerMove = (e) => {
    const [x, y] = cellAt(e)
    setHover(inside(x, y) ? [x, y] : null)
    const st = stroke.current
    if (st && (x !== st.last[0] || y !== st.last[1] || st.tool === 'line' || st.tool === 'rect')) strokeTo(st, x, y)
  }
  const onPointerUp = () => {
    const st = stroke.current
    if (!st) return
    stroke.current = null
    commit(withFrame(st.work))
  }

  // Frames of the animation being edited
  const addFrame = () => commit(withFrames(frames.toSpliced(cur + 1, 0, blank(w, h))), cur + 1)
  const duplicateFrame = () => commit(withFrames(frames.toSpliced(cur + 1, 0, frame.slice())), cur + 1)
  const deleteFrame = () => frames.length > 1 && commit(withFrames(frames.toSpliced(cur, 1)), cur - (cur === frames.length - 1 ? 1 : 0))
  const moveFrame = (by) => {
    const to = cur + by
    if (to < 0 || to >= frames.length) return
    const next = [...frames]
    ;[next[cur], next[to]] = [next[to], next[cur]]
    commit(withFrames(next), to)
  }
  const resize = (nw, nh) => commit({
    w: nw, h: nh, anims: anims.map((a) => ({ ...a, frames: a.frames.map((f) => resizeFrame(f, w, h, nw, nh)) })),
  })

  // Animations. A new one starts from a copy of the frame on screen, so the character looks the same.
  const showAnim = (i) => {
    setAi(i)
    setCur(0)
  }
  const addAnim = () => {
    const used = new Set(anims.map((a) => animKey(a.name)))
    const free = NAME_IDEAS.find((n) => !used.has(n)) ?? `animation ${anims.length + 1}`
    commit({ ...doc, anims: [...anims, newAnimation(free, [frame.slice()], fps)] }, 0, anims.length)
  }
  const deleteAnim = () => {
    if (anims.length < 2 || !window.confirm(`Delete the animation "${anim.name}" and its ${frames.length} frame${frames.length === 1 ? '' : 's'}?`)) return
    commit({ ...doc, anims: anims.toSpliced(ai, 1) }, 0, Math.max(0, ai - 1))
  }
  const moveAnim = (by) => {
    const to = ai + by
    if (to < 0 || to >= anims.length) return
    const next = [...anims]
    ;[next[ai], next[to]] = [next[to], next[ai]]
    commit({ ...doc, anims: next }, cur, to)
  }

  const save = () => onSave({ name: name.trim() || 'drawing', ...packDrawing(doc) })
  const close = () => (!changed || window.confirm('Close without saving? Your changes to this drawing will be lost.')) && onClose()

  const onKeyDown = (e) => {
    e.stopPropagation() // keep the scene editor's shortcuts out while drawing
    const ctrl = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    if (ctrl && key === 's') { e.preventDefault(); return save() }
    if (e.key === 'Escape') return close()
    if (e.target.closest('input, select, textarea')) return
    if (ctrl && key === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo() }
    if (ctrl && key === 'y') { e.preventDefault(); return redo() }
    if (ctrl) return
    if (e.key === 'ArrowLeft') return setCur((c) => Math.max(0, c - 1))
    if (e.key === 'ArrowRight') return setCur((c) => Math.min(frames.length - 1, c + 1))
    if (e.key === 'ArrowUp') { e.preventDefault(); return ai > 0 && showAnim(ai - 1) }
    if (e.key === 'ArrowDown') { e.preventDefault(); return ai < anims.length - 1 && showAnim(ai + 1) }
    const found = TOOLS.find((t) => t.key === key)
    if (found) return setTool(found.id)
    if (key === 'm') return setMirror((m) => !m)
    if (key === 'o') return setOnion((o) => !o)
    if (key === 'n') return addFrame()
  }

  const sizeSelect = (value, onPick, label) => (
    <select aria-label={label} value={value} onChange={(e) => onPick(Number(e.target.value))}>
      {[...new Set([...SIZES, value])].sort((a, b) => a - b).map((s) => <option key={s} value={s}>{s}</option>)}
    </select>
  )

  return (
    <div className="pixel-editor" role="dialog" aria-modal="true" aria-label="Pixel editor" ref={root} tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="pe-window">
        <header className="pe-header">
          <strong>{isNew ? 'New drawing' : 'Edit drawing'}</strong>
          <label>Name <input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="pe-size">Size {sizeSelect(w, (nw) => resize(nw, h), 'Width')} × {sizeSelect(h, (nh) => resize(w, nh), 'Height')}</label>
          <span className="pe-spacer" />
          <button onClick={undo} disabled={!hist.undo.length} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={16} aria-hidden="true" /></button>
          <button onClick={redo} disabled={!hist.redo.length} title="Redo (Ctrl+Y)" aria-label="Redo"><Redo2 size={16} aria-hidden="true" /></button>
          <button className="primary" onClick={save} title="Save (Ctrl+S)">Save</button>
          <button onClick={close} title="Close (Esc)" aria-label="Close"><X size={16} aria-hidden="true" /></button>
        </header>

        <nav className="pe-tools" aria-label="Tools">
          {TOOLS.map(({ id, label, key, Icon }) => (
            <button key={id} className={tool === id ? 'on' : ''} aria-pressed={tool === id} title={`${label} (${key.toUpperCase()})`} aria-label={label} onClick={() => setTool(id)}>
              <Icon size={18} aria-hidden="true" />
            </button>
          ))}
          <hr />
          <button className={mirror ? 'on' : ''} aria-pressed={mirror} title="Mirror drawing: paint both halves at once (M)" aria-label="Mirror drawing" onClick={() => setMirror(!mirror)}><Columns2 size={18} aria-hidden="true" /></button>
          <button className={onion ? 'on' : ''} aria-pressed={onion} title="Onion skin: show the frame before, faintly (O)" aria-label="Onion skin" onClick={() => setOnion(!onion)}><Layers size={18} aria-hidden="true" /></button>
          <button className={grid ? 'on' : ''} aria-pressed={grid} title="Grid" aria-label="Grid" onClick={() => setGrid(!grid)}><Grid3x3 size={18} aria-hidden="true" /></button>
          <hr />
          <button title="Flip this frame left to right" aria-label="Flip frame" onClick={() => commit(withFrame(flipFrame(frame, w, h)))}><ArrowLeftRight size={18} aria-hidden="true" /></button>
          <button title="Clear this frame" aria-label="Clear frame" onClick={() => commit(withFrame(blank(w, h)))}><Trash size={18} aria-hidden="true" /></button>
        </nav>

        <div className="pe-canvas" ref={holder}>
          <canvas ref={canvas} className={tool === 'picker' ? 'picking' : ''} onContextMenu={(e) => e.preventDefault()}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
            onPointerLeave={() => setHover(null)} />
          <span className="pe-status">{w}×{h} · {anim.name || 'animation'} frame {cur + 1} of {frames.length} · {hover ? `x ${hover[0]}, y ${hover[1]}` : 'Right-click erases'}</span>
        </div>

        <aside className="pe-side">
          <h3>Color</h3>
          <div className="pe-color">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Color" />
            <code>{color}</code>
          </div>
          <div className="pe-swatches" role="listbox" aria-label="Palette">
            {PALETTE.map((c) => (
              <button key={c} role="option" aria-selected={c === color} aria-label={c} title={c} style={{ background: c }} className={c === color ? 'on' : ''}
                onClick={() => { setColor(c); if (tool === 'eraser' || tool === 'picker') setTool('pencil') }} />
            ))}
          </div>
          {recent.length > 0 && (
            <>
              <h4>Recent</h4>
              <div className="pe-swatches">
                {recent.map((c) => <button key={c} aria-label={c} title={c} style={{ background: c }} className={c === color ? 'on' : ''} onClick={() => setColor(c)} />)}
              </div>
            </>
          )}

          <h3>Animation</h3>
          <div className="pe-preview"><canvas ref={preview} /></div>
          <div className="pe-play">
            <button onClick={() => setPlaying(!playing)} title={playing ? 'Pause' : 'Play'} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            </button>
            <span>{frames.length} frame{frames.length === 1 ? '' : 's'}</span>
          </div>
          <label className="pe-field"><span>Name</span>
            <input value={anim.name} list="pe-anim-names" onChange={(e) => renameAnim(e.target.value)} aria-label="Animation name" />
          </label>
          <datalist id="pe-anim-names">{NAME_IDEAS.map((n) => <option key={n} value={n} />)}</datalist>
          {sameName && <p className="hint warn">Another animation has this name. Only the first one plays.</p>}
          <label className="pe-field"><span>Speed</span>
            <input type="number" min="1" max="60" value={fps} onChange={(e) => setAnim({ fps: Math.max(1, Math.min(60, Number(e.target.value) || 1)) })} aria-label="Speed in frames per second" />
            <small>fps</small>
          </label>
          <label className="pe-field check"><span>Repeat</span>
            <input type="checkbox" checked={anim.loop} onChange={(e) => setAnim({ loop: e.target.checked })} />
            <small>{anim.loop ? 'loops' : 'plays once, stays on the last frame'}</small>
          </label>
          <p className="hint">The game picks these names by itself:</p>
          <ul className="pe-rules">
            {AUTO_RULES.map(([n, when]) => <li key={n}><b>{n}</b> {when}</li>)}
          </ul>
        </aside>

        <footer className="pe-frames">
          <div className="pe-anims" role="tablist" aria-label="Animations">
            {anims.map((a, i) => (
              <button key={i} role="tab" aria-selected={i === ai} className={i === ai ? 'on' : ''} onClick={() => showAnim(i)} title={`${a.frames.length} frame${a.frames.length === 1 ? '' : 's'}`}>
                {a.name || 'animation'} <small>{a.frames.length}</small>
              </button>
            ))}
            <button onClick={addAnim} title="New animation, starting from a copy of this frame"><Plus size={14} aria-hidden="true" />Animation</button>
            <span className="pe-spacer" />
            <button onClick={() => moveAnim(-1)} disabled={ai === 0} title="Move animation left" aria-label="Move animation left"><ChevronLeft size={14} aria-hidden="true" /></button>
            <button onClick={() => moveAnim(1)} disabled={ai === anims.length - 1} title="Move animation right" aria-label="Move animation right"><ChevronRight size={14} aria-hidden="true" /></button>
            <button onClick={deleteAnim} disabled={anims.length < 2} title="Delete this animation"><Trash size={14} aria-hidden="true" />Animation</button>
          </div>
          <div className="pe-frame-row">
            <div className="pe-frame-list" role="listbox" aria-label="Frames">
              {frames.map((f, i) => (
                <button key={i} role="option" aria-selected={i === cur} className={i === cur ? 'on' : ''} onClick={() => setCur(i)} title={`Frame ${i + 1}`}>
                  <FrameThumb data={f} w={w} h={h} scratch={scratch} />
                  <small>{i + 1}</small>
                </button>
              ))}
              <button className="pe-add" onClick={addFrame} title="New empty frame (N)" aria-label="New frame"><Plus size={18} aria-hidden="true" /></button>
            </div>
            <div className="pe-frame-actions">
              <button onClick={duplicateFrame} title="Copy this frame, then change the copy"><Copy size={14} aria-hidden="true" />Duplicate</button>
              <button onClick={() => moveFrame(-1)} disabled={cur === 0} title="Move frame left" aria-label="Move frame left"><ChevronLeft size={14} aria-hidden="true" /></button>
              <button onClick={() => moveFrame(1)} disabled={cur === frames.length - 1} title="Move frame right" aria-label="Move frame right"><ChevronRight size={14} aria-hidden="true" /></button>
              <button onClick={deleteFrame} disabled={frames.length < 2} title="Delete this frame"><Trash size={14} aria-hidden="true" />Delete</button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
