import { PANELS } from './layout.js'

/**
 * A draggable edge between a panel and the stage. Drag to resize, drag almost shut to hide,
 * drag a hidden panel's edge out to show it again, double-click to hide or show.
 */
export function Splitter({ name, layout, set, toggle }) {
  const p = PANELS[name]
  const { size, open } = layout[name]

  const down = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    el.classList.add('dragging')
    const start = p.axis === 'x' ? e.clientX : e.clientY
    const from = open ? size : 0
    el.onpointermove = (m) => {
      const now = p.axis === 'x' ? m.clientX : m.clientY
      const next = from + (now - start) * p.sign
      if (next < p.min / 2) set(name, { open: false })
      else set(name, { open: true, size: Math.round(Math.min(p.max, Math.max(p.min, next))) })
    }
    el.onlostpointercapture = () => {
      el.onpointermove = null
      el.classList.remove('dragging')
    }
  }

  return (
    <div className={`splitter splitter-${name}${open ? '' : ' closed'}`} onPointerDown={down} onDoubleClick={() => toggle(name)}
      role="separator" aria-orientation={p.axis === 'x' ? 'vertical' : 'horizontal'}
      title={open ? 'Drag to resize · double-click to hide' : 'Drag or double-click to show the panel'} />
  )
}
