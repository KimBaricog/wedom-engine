import { animations } from '../engine/runtime.js'

const purposes = ['floor', 'player', 'coin', 'hazard', 'enemy', 'decoration']
const fields = [['name', 'text'], ['x', 'number'], ['y', 'number'], ['w', 'number'], ['h', 'number'], ['color', 'color']]

export default function Inspector({ object, onChange }) {
  return (
    <aside className="panel">
      <h2>Inspector</h2>
      {!object && <p>Click an object to edit it.</p>}
      {object && (
        <>
          <label className="row">
            <span>purpose</span>
            <select value={object.purpose} onChange={(e) => onChange(object.id, { purpose: e.target.value })}>
              {purposes.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          {fields.map(([key, type]) => (
            <label className="row" key={key}>
              <span>{key}</span>
              <input
                type={type}
                value={object[key]}
                onChange={(e) =>
                  onChange(object.id, { [key]: type === 'number' ? Number(e.target.value) : e.target.value })
                }
              />
            </label>
          ))}
          {object.purpose === 'player' && (
            <label className="row">
              <span>movement</span>
              <select value={object.movement || 'platformer'} onChange={(e) => onChange(object.id, { movement: e.target.value })}>
                <option>platformer</option>
                <option>topdown</option>
              </select>
            </label>
          )}
          <h3>Animation</h3>
          <label className="row">
            <span>preset</span>
            <select value={object.animation || 'none'} onChange={(e) => onChange(object.id, { animation: e.target.value })}>
              {animations.map((a) => <option key={a}>{a}</option>)}
            </select>
          </label>
          <label className="row">
            <span>speed</span>
            <input type="number" step="0.5" value={object.speed ?? 2} onChange={(e) => onChange(object.id, { speed: Number(e.target.value) })} />
          </label>
          <h3>Logic</h3>
          <label className="script">
            <span>script (runs 60 times a second)</span>
            <textarea
              spellCheck={false}
              value={object.script || ''}
              onChange={(e) => onChange(object.id, { script: e.target.value })}
            />
          </label>
        </>
      )}
    </aside>
  )
}
