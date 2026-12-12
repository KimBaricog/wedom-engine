export default function SceneList({ objects, selectedId, onSelect }) {
  return (
    <aside className="panel">
      <h2>Scene</h2>
      {objects.map((o) => (
        <button
          key={o.id}
          className={o.id === selectedId ? 'item active' : 'item'}
          onClick={() => onSelect(o.id)}
        >
          <i style={{ background: o.color }} />
          {o.name}
        </button>
      ))}
    </aside>
  )
}
