import { behaviors, behaviorOptions } from './engine/behaviors.js'
import { BODY_TYPES } from './engine/physics.js'
import { quickReference, templates } from './engine/templates.js'
import { lazy, Suspense } from 'react'
import { descendants } from './project.js'
import { Maximize2, X } from 'lucide-react'
import { CHARACTERS, characterFor, characterURL } from './engine/characters.js'

const PIVOTS = [0, 0.5, 1]

// Loaded the first time a script is shown, so the menu and editor open faster.
const CodeEditor = lazy(() => import('./CodeEditor.jsx'))

function Field({ label, type = 'text', value, onChange, list, ...rest }) {
  if (type === 'checkbox') {
    return (
      <label className="row check"><span>{label}</span>
        <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} {...rest} />
      </label>
    )
  }
  return (
    <label className="row"><span>{label}</span>
      <input type={type} list={list} value={value ?? (type === 'number' ? 0 : '')} {...rest}
        onChange={(e) => onChange(type === 'number' ? Number(e.target.value) : e.target.value)} />
    </label>
  )
}

const optionKind = (key, value) => {
  if (typeof value === 'boolean') return 'checkbox'
  if (typeof value === 'number') return 'number'
  if (/color$/i.test(key)) return 'color'
  return 'text'
}
const optionList = (key) => (/sound$/i.test(key) ? 'sound-names' : /tag$/i.test(key) ? 'tag-names' : undefined)
const words = (key) => key.replace(/([A-Z])/g, ' $1').toLowerCase()

export default function Inspector({ object, objects, assets, audio, onChange, scriptInTab, onOpenScript }) {
  if (!object) {
    return (
      <aside className="panel">
        <h2>Inspector</h2>
        <p className="hint">Click an object to edit it.</p>
        <h3>Scripting quick reference</h3>
        <pre className="ref">{quickReference}</pre>
      </aside>
    )
  }

  const set = (changes) => onChange(object.id, changes)
  const field = (key, type = 'text', extra) => (
    <Field key={key} label={words(key)} type={type} value={object[key]} onChange={(v) => set({ [key]: v })} {...extra} />
  )
  const list = object.behaviors || []
  const setBehavior = (i, changes) => set({ behaviors: list.map((b, j) => (j === i ? { ...b, ...changes } : b)) })
  const hasBody = object.body && object.body !== 'none'
  const tags = [...new Set(objects.map((o) => o.tag).filter(Boolean))]
  // Anything except itself and what is already attached to it (that would make a loop).
  const below = descendants(objects, object.id)
  const parents = objects.filter((o) => o.id !== object.id && !below.has(o.id))
  const px = object.pivotX ?? 0.5, py = object.pivotY ?? 0.5

  return (
    <aside className="panel" key={object.id}>
      <h2>Inspector</h2>
      <datalist id="tag-names">{tags.map((t) => <option key={t} value={t} />)}</datalist>
      <datalist id="sound-names">{audio.names().map((n) => <option key={n} value={n} />)}</datalist>

      {field('name')}
      {field('tag', 'text', { list: 'tag-names' })}
      {field('x', 'number')}
      {field('y', 'number')}
      {field('w', 'number', { min: 1 })}
      {field('h', 'number', { min: 1 })}
      {field('angle', 'number')}
      {field('color', 'color')}
      <Field label="opacity" type="number" min={0} max={1} step={0.1} value={object.opacity ?? 1} onChange={(v) => set({ opacity: v })} />
      {field('text')}
      {object.text && field('fontSize', 'number', { min: 4 })}

      <h3>Anchor</h3>
      {field('locked', 'checkbox', { label: 'lock in editor', title: 'Cannot be picked, moved or stretched in the scene. Select it in the Scene list.' })}
      {field('pinned', 'checkbox', { label: 'pin to screen', title: 'Stays on the screen while the camera moves: score, health bars, buttons' })}
      {object.pinned && <p className="hint">Pinned: x and y are a place on the game screen (inside the white frame). The camera never moves it and it does not collide. Make it a button with <code>self.clicked()</code>.</p>}
      <label className="row"><span>attach to</span>
        <select value={object.parent || ''} onChange={(e) => set({ parent: e.target.value || null })}>
          <option value="">Nothing</option>
          {parents.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </label>
      {object.parent && (
        <>
          {field('parentRotate', 'checkbox', { label: 'rotate with parent', title: 'Also turn when the parent turns, around the parent pivot' })}
          <p className="hint">Follows its parent, keeping the distance it has now. Moving the parent in the scene moves this too.</p>
        </>
      )}
      <div className="row"><span>pivot</span>
        <div className="pivot-picker" role="group" aria-label="Pivot point">
          {PIVOTS.map((y) => PIVOTS.map((x) => (
            <button key={`${x},${y}`} className={px === x && py === y ? 'on' : ''} onClick={() => set({ pivotX: x, pivotY: y })}
              title={`Rotate around ${['top', 'middle', 'bottom'][y * 2]}-${['left', 'center', 'right'][x * 2]}`} />
          )))}
        </div>
      </div>
      <Field label="pivot x" type="number" step={0.1} value={px} onChange={(v) => set({ pivotX: v })} />
      <Field label="pivot y" type="number" step={0.1} value={py} onChange={(v) => set({ pivotY: v })} />

      <h3>Texture</h3>
      <label className="row"><span>image</span>
        <select value={object.image || ''} onChange={(e) => set({ image: e.target.value })}>
          <option value="">None (use color)</option>
          {Object.values(assets.images).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      {!Object.keys(assets.images).length && <p className="hint">Import images in the left panel first.</p>}
      {!object.image && !object.text && (() => {
        const kind = characterFor(object)
        return (
          <>
            <label className="row"><span>look</span>
              <select value={object.look || 'auto'} onChange={(e) => set({ look: e.target.value })}>
                <option value="auto">Auto (from tag)</option>
                <option value="box">Plain box</option>
                {Object.entries(CHARACTERS).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
              </select>
            </label>
            <div className="look-preview">
              {kind
                ? <img src={characterURL(kind, object.color)} alt="" />
                : <i style={{ background: object.color }} />}
              <p className="hint">
                {kind ? `Shows the built-in ${CHARACTERS[kind].label.toLowerCase()}, tinted with its color. It animates as it moves.`
                  : 'A plain colored box.'}
                {(object.look || 'auto') === 'auto' && ' Auto: tag "player" shows a hero, "enemy" a slime.'}
              </p>
            </div>
          </>
        )
      })()}
      {object.image && (
        <>
          {field('flipX', 'checkbox')}
          {field('frames', 'number', { min: 1, placeholder: '1' })}
          {object.frames > 1 && field('fps', 'number', { min: 0 })}
          {(object.frames || 1) <= 1 && field('tile', 'checkbox')}
          {object.tile && (object.frames || 1) <= 1 && field('tileScale', 'number', { min: 0.1, step: 0.5 })}
          <p className="hint">Frames: how many equal frames sit side by side in the image (sprite sheet). fps 0 lets a script pick <code>self.frame</code>.</p>
        </>
      )}

      <h3>Physics</h3>
      <label className="row"><span>body</span>
        <select value={object.body || 'none'} onChange={(e) => set({ body: e.target.value })}>
          {BODY_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </label>
      <p className="hint">
        {{
          none: 'Not part of physics.',
          static: 'Never moves. Floors and walls.',
          kinematic: 'Moves only by its vx / vy, carries what stands on it.',
          dynamic: 'Falls with gravity and is blocked by other bodies.',
        }[object.body || 'none']}
      </p>
      {hasBody && field('sensor', 'checkbox', { title: 'Reports collisions but does not block' })}
      {object.body === 'dynamic' && (
        <>
          <Field label="gravity scale" type="number" step={0.1} value={object.gravityScale ?? 1} onChange={(v) => set({ gravityScale: v })} />
          <Field label="bounce" type="number" step={0.1} min={0} max={1} value={object.bounce ?? 0} onChange={(v) => set({ bounce: v })} />
          <Field label="friction" type="number" step={0.1} min={0} max={1} value={object.friction ?? 0} onChange={(v) => set({ friction: v })} />
        </>
      )}
      {(object.body === 'kinematic' || object.body === 'dynamic') && (
        <>
          {field('vx', 'number')}
          {field('vy', 'number')}
        </>
      )}

      <h3>Preset scripts</h3>
      {list.map((b, i) => {
        const preset = behaviors[b.type]
        if (!preset) return <p key={i} className="error">Unknown preset “{b.type}”</p>
        const options = behaviorOptions(b)
        return (
          <div className="behavior" key={i}>
            <div className="behavior-head">
              <strong>{preset.label}</strong>
              <button title="Remove preset" aria-label="Remove preset" onClick={() => set({ behaviors: list.filter((_, j) => j !== i) })}><X size={14} aria-hidden="true" /></button>
            </div>
            <p className="hint">{preset.description}</p>
            {Object.keys(preset.options).map((key) => (
              <Field key={key} label={words(key)} type={optionKind(key, preset.options[key])} list={optionList(key)}
                value={options[key]} onChange={(v) => setBehavior(i, { [key]: v })} />
            ))}
          </div>
        )
      })}
      <select value="" onChange={(e) => set({ behaviors: [...list, { type: e.target.value }] })}>
        <option value="" disabled>+ Add a preset…</option>
        {Object.entries(behaviors)
          .filter(([, p]) => p.label)
          .map(([type, p]) => <option key={type} value={type}>{p.label}</option>)}
      </select>

      <h3 className="with-action">Custom script
        <button onClick={() => onOpenScript(object.id)} title="Edit this script in a big tab next to the scene">
          <Maximize2 size={12} aria-hidden="true" />{scriptInTab ? 'Go to tab' : 'Open in tab'}
        </button>
      </h3>
      {scriptInTab ? <p className="hint">This script is open in a tab above the scene.</p> : (<>
      <select value="" onChange={(e) => {
        if (!object.script?.trim() || window.confirm('Replace the current script?')) set({ script: templates[e.target.value] })
      }}>
        <option value="" disabled>Insert a template…</option>
        {Object.keys(templates).map((t) => <option key={t}>{t}</option>)}
      </select>
      <Suspense fallback={<p className="hint">Loading code editor…</p>}>
      <CodeEditor value={object.script || ''} onChange={(script) => set({ script })}
        placeholder={'Type "update" and press Enter to start.\nType "self." or "game." to see what you can use.'} />
      </Suspense>
      <p className="hint">Ctrl+Space shows suggestions · Ctrl+/ comments a line · Tab indents (press Esc first to Tab out of the editor)</p>
      </>)}
    </aside>
  )
}
