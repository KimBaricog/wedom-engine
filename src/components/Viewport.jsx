const snap = (n) => Math.round(n / 10) * 10

export default function Viewport({ level, objects, selectedId, playing, onSelect, onChange }) {
  const startDrag = (e, o) => {
    if (playing) return
    onSelect(o.id)
    const el = e.currentTarget
    const startX = e.clientX
    const startY = e.clientY
    el.setPointerCapture(e.pointerId)
    el.onpointermove = (m) =>
      onChange(o.id, { x: snap(o.x + m.clientX - startX), y: snap(o.y + m.clientY - startY) })
    el.onlostpointercapture = () => (el.onpointermove = null)
  }

  return (
    <main className="viewport">
      <div className="stage" style={{ width: level.width, height: level.height }}>
        {objects.filter((o) => !o.hidden).map((o) => (
          <div
            key={o.id}
            title={o.name}
            className={`object ${o.purpose}${o.id === selectedId ? ' selected' : ''}`}
            style={{ left: o.x, top: o.y, width: o.w, height: o.h, backgroundColor: o.color,
              opacity: o.opacity, 
              transform: `rotate(${o.angle || 0}deg) scale(${o.scale || 1})` }}
            onPointerDown={(e) => startDrag(e, o)}
          />
        ))}
      </div>
    </main>
  )
}
