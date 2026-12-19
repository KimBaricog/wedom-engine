import { behaviors, behaviorOptions, controlKeys } from './engine/behaviors.js'
import { BODY_TYPES } from './engine/physics.js'
import { quickReference, templates } from './engine/templates.js'
import { lazy, Suspense } from 'react'
import { descendants } from './project.js'
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical,
  Maximize2, X,
} from 'lucide-react'
import { CHARACTERS, characterFor, characterURL } from './engine/characters.js'
import { animKey, sheetOf } from './engine/sheets.js'
import { LIGHT_DEFAULTS } from './engine/lighting.js'
import { MAP_DEFAULTS, MAP_KEYS, mapAreas, tagList } from './engine/minimap.js'
import { barOwner, barSlots } from './engine/inventory.js'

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
const optionList = (key) => (/sound$/i.test(key) ? 'sound-names' : /tag$/i.test(key) ? 'tag-names' : /object$/i.test(key) ? 'object-names' : undefined)
const words = (key) => key.replace(/([A-Z])/g, ' $1').toLowerCase()

// Which Scene list folder it sits in (folders only organize the list).
function FolderField({ folders, value, onChange, mixed }) {
  if (!folders.length) return null
  return (
    <label className="row"><span>folder {mixed}</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        {value === undefined && <option value="" disabled>(different)</option>}
        <option value="">None</option>
        {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
    </label>
  )
}

// Line objects up with the main (last selected) one.
const ALIGN = [
  ['left', AlignStartVertical, (o, m) => ({ x: m.x })],
  ['center', AlignCenterVertical, (o, m) => ({ x: Math.round(m.x + m.w / 2 - o.w / 2) })],
  ['right', AlignEndVertical, (o, m) => ({ x: m.x + m.w - o.w })],
  ['top', AlignStartHorizontal, (o, m) => ({ y: m.y })],
  ['middle', AlignCenterHorizontal, (o, m) => ({ y: Math.round(m.y + m.h / 2 - o.h / 2) })],
  ['bottom', AlignEndHorizontal, (o, m) => ({ y: m.y + m.h - o.h })],
]

// Several objects selected: settings that make sense for all of them at once.
function MultiInspector({ selection, objects, folders, onChange, onChangeMany }) {
  const main = selection.at(-1)
  const same = (key, fallback) => {
    const values = new Set(selection.map((o) => o[key] ?? fallback))
    return values.size === 1 ? [...values][0] : undefined
  }
  const tags = [...new Set(objects.map((o) => o.tag).filter(Boolean))]
  const mixed = (key, fallback) => same(key, fallback) === undefined && <small className="mixed">mixed</small>
  return (
    <aside className="panel">
      <h2>Inspector</h2>
      <p><b>{selection.length} objects selected</b></p>
      <p className="chips">{selection.map((o) => <span key={o.id} className={o === main ? 'main' : ''}>{o.name}</span>)}</p>
      <p className="hint">Changes here apply to all of them. Drag one to move them together; arrow keys nudge,
        Delete removes, Ctrl+D duplicates, Esc deselects. Shift+click an object to add or remove it.</p>
      <datalist id="tag-names">{tags.map((t) => <option key={t} value={t} />)}</datalist>

      <h3>Align to {main.name}</h3>
      <div className="align-row" role="group" aria-label="Align">
        {ALIGN.map(([name, Icon, place]) => (
          <button key={name} title={`Align ${name} edges with ${main.name}`} aria-label={`Align ${name}`}
            onClick={() => selection.forEach((o) => o !== main && !o.locked && onChange(o.id, place(o, main)))}>
            <Icon size={16} aria-hidden="true" />
          </button>
        ))}
      </div>

      <h3>All selected</h3>
      <FolderField folders={folders} mixed={mixed('folder', null)}
        value={(() => { const v = same('folder', null); return v === undefined ? undefined : folders.some((f) => f.id === v) ? v : null })()}
        onChange={(folder) => onChangeMany({ folder })} />
      <label className="row"><span>tag {mixed('tag', '')}</span>
        <input list="tag-names" value={same('tag', '') ?? ''} placeholder="(different)" onChange={(e) => onChangeMany({ tag: e.target.value })} />
      </label>
      <label className="row"><span>color {mixed('color')}</span>
        <input type="color" value={same('color') ?? '#888888'} onChange={(e) => onChangeMany({ color: e.target.value })} />
      </label>
      <label className="row"><span>opacity {mixed('opacity', 1)}</span>
        <input type="number" min={0} max={1} step={0.1} value={same('opacity', 1) ?? ''} placeholder="(different)"
          onChange={(e) => onChangeMany({ opacity: Number(e.target.value) })} />
      </label>
      <label className="row"><span>body {mixed('body', 'none')}</span>
        <select value={same('body', 'none') ?? ''} onChange={(e) => onChangeMany({ body: e.target.value })}>
          {same('body', 'none') === undefined && <option value="" disabled>(different)</option>}
          {BODY_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </label>
      {[['hidden', 'hidden at start'], ['locked', 'lock in editor'], ['pinned', 'pin to screen']].map(([key, label]) => (
        <label className="row check" key={key}><span>{label} {mixed(key, false)}</span>
          <input type="checkbox" checked={!!same(key, false)} ref={(el) => { if (el) el.indeterminate = same(key, false) === undefined }}
            onChange={(e) => onChangeMany({ [key]: e.target.checked })} />
        </label>
      ))}
    </aside>
  )
}

export default function Inspector({ object, selection = [], objects, folders = [], assets, worldDarkness = 0, audio, onChange, onChangeMany, scriptInTab, onOpenScript }) {
  if (selection.length > 1) {
    return <MultiInspector selection={selection} objects={objects} folders={folders} onChange={onChange} onChangeMany={onChangeMany} />
  }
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
  // Other objects moved by the same keys: they would all move together.
  const myKeys = controlKeys(list)
  const sharing = myKeys.size ? objects.filter((o) => o.id !== object.id && [...controlKeys(o.behaviors)].some((k) => myKeys.has(k))) : []
  const withControls = (o, scheme) => ({
    behaviors: (o.behaviors || []).map((b) => (behaviors[b.type]?.choices?.controls ? { ...b, controls: scheme } : b)),
  })
  const split = () => {
    onChange(sharing[0].id, withControls(sharing[0], 'arrows'))
    set(withControls(object, 'WASD'))
  }

  return (
    <aside className="panel" key={object.id}>
      <h2>Inspector</h2>
      <datalist id="tag-names">{tags.map((t) => <option key={t} value={t} />)}</datalist>
      <datalist id="object-names">{[...new Set(objects.filter((o) => o.id !== object.id).map((o) => o.name))].map((n) => <option key={n} value={n} />)}</datalist>
      <datalist id="sound-names">{audio.names().map((n) => <option key={n} value={n} />)}</datalist>

      {field('name')}
      {field('tag', 'text', { list: 'tag-names' })}
      <FolderField folders={folders} value={folders.some((f) => f.id === object.folder) ? object.folder : null}
        onChange={(folder) => set({ folder })} />
      {field('x', 'number')}
      {field('y', 'number')}
      {field('w', 'number', { min: 1 })}
      {field('h', 'number', { min: 1 })}
      {field('angle', 'number')}
      {field('color', 'color')}
      {field('hidden', 'checkbox', { label: 'hidden at start', title: 'Not shown when the game starts (faded in the editor). Show it with a Button action or self.hidden = false' })}
      <Field label="opacity" type="number" min={0} max={1} step={0.1} value={object.opacity ?? 1} onChange={(v) => set({ opacity: v })} />

      <h3>Text and UI</h3>
      <label className="row"><span>text</span>
        <textarea rows={object.text?.includes('\n') ? 3 : 1} value={object.text ?? ''} onChange={(e) => set({ text: e.target.value })}
          placeholder="None" title="Write {score} to show game.vars.score, kept up to date while playing" />
      </label>
      {object.text && (
        <>
          {field('fontSize', 'number', { min: 4 })}
          {field('bold', 'checkbox')}
          <label className="row"><span>align</span>
            <select value={object.align || 'center'} onChange={(e) => set({ align: e.target.value })}>
              <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
            </select>
          </label>
          <p className="hint">Color above is the text color. Write <code>{'{score}'}</code> in the text to show <code>game.vars.score</code>.</p>
        </>
      )}
      <Field label="background" type="checkbox" value={!!object.background} title="A box behind the text: makes a banner or a button"
        onChange={(on) => set({ background: on ? '#2b3550' : '' })} />
      {object.background && field('background', 'color', { label: 'box color' })}
      <Field label="border" type="checkbox" value={!!object.border} onChange={(on) => set({ border: on ? '#ffffff' : '' })} />
      {object.border && (
        <>
          {field('border', 'color', { label: 'border color' })}
          <Field label="border width" type="number" min={1} value={object.borderWidth ?? 2} onChange={(v) => set({ borderWidth: v })} />
        </>
      )}
      {(object.background || object.border) && field('radius', 'number', { min: 0, label: 'corner radius' })}
      {field('button', 'checkbox', { title: 'Lighter when the mouse is over it, darker while pressed, and a hand cursor' })}
      {object.button && !list.some((b) => b.type === 'button') && !/function onClick/.test(object.script || '') && (
        <p className="hint">
          Make it do something: <button className="link" onClick={() => set({ behaviors: [...list, { type: 'button' }] })}>add a Button action</button>,
          or write <code>function onClick(self, game)</code> in its script.
        </p>
      )}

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
          <Field label="turn with parent" type="checkbox" value={object.flipWithParent !== false} onChange={(v) => set({ flipWithParent: v })}
            title="When the parent turns around (flipX), move to its other side and mirror: a sword goes from the right hand to the left" />
          <p className="hint">Follows its parent, keeping the distance it has now. Moving the parent in the scene moves this too. Held items: put the pivot on the handle and add <b>Swing weapon</b>.</p>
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
      {!Object.keys(assets.images).length && <p className="hint">Import images or make a <b>New drawing</b> in the left panel first.</p>}
      {!object.image && !object.text && !object.background && !object.border && (() => {
        const kind = characterFor(object)
        const look = object.look || 'auto'
        const choices = [['auto', 'Auto (from tag)'], ['box', 'Plain box'], ...Object.entries(CHARACTERS).map(([k, c]) => [k, c.label])]
        return (
          <>
            <div className="look-grid" role="radiogroup" aria-label="Look">
              {choices.map(([k, label]) => (
                <button key={k} role="radio" aria-checked={look === k} className={look === k ? 'on' : ''} title={label}
                  onClick={() => set({ look: k })}>
                  {CHARACTERS[k] ? <img src={characterURL(k, object.color)} alt="" />
                    : k === 'box' ? <i style={{ background: object.color }} />
                    : <span>Auto</span>}
                  <small>{k === 'auto' ? 'From tag' : label}</small>
                </button>
              ))}
            </div>
            <p className="hint">
              {kind ? `Shows the ${CHARACTERS[kind].label.toLowerCase()}, tinted with its color. It animates as it moves.` : 'A plain colored box.'}
              {look === 'auto' && ' Auto: tag "player" shows a hero, "enemy" a slime.'}
            </p>
          </>
        )
      })()}
      {(() => {
        // Drawings from the pixel editor bring their own animations.
        const sheet = object.image && sheetOf(assets.images[object.image]?.pixel)
        if (!sheet) return null
        const pick = animKey(object.animation || 'auto')
        return (
          <>
            {field('flipX', 'checkbox')}
            <label className="row"><span>animation</span>
              <select value={sheet.byName.has(pick) ? pick : 'auto'} onChange={(e) => set({ animation: e.target.value })}>
                <option value="auto">Auto (from movement)</option>
                {[...sheet.byName.keys()].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <p className="hint">
              {pick === 'auto' || !sheet.byName.has(pick)
                ? <>Plays <b>jump</b>/<b>fall</b> in the air, <b>walk</b> or <b>run</b> while moving and <b>idle</b> otherwise, if the drawing has them. Scripts can choose one: <code>self.animation = 'attack'</code>; <code>self.anim</code> says which is playing.</>
                : <>Always plays <b>{pick}</b>. Choose Auto to switch by movement.</>}
            </p>
          </>
        )
      })()}
      {object.image && !sheetOf(assets.images[object.image]?.pixel) && (
        <>
          {field('flipX', 'checkbox')}
          {field('frames', 'number', { min: 1, placeholder: '1' })}
          {object.frames > 1 && field('fps', 'number', { min: 0 })}
          {(object.frames || 1) <= 1 && field('tile', 'checkbox')}
          {object.tile && (object.frames || 1) <= 1 && field('tileScale', 'number', { min: 0.1, step: 0.5 })}
          <p className="hint">Frames: how many equal frames sit side by side in the image (sprite sheet). fps 0 lets a script pick <code>self.frame</code>.</p>
        </>
      )}

      {object.minimap && (() => {
        const opt = (key) => object[key] ?? MAP_DEFAULTS[key]
        const { list, fallback } = mapAreas(object, objects)
        const tags = tagList(opt('mapTags'))
        return (
          <>
            <h3>Map</h3>
            <Field label="area tags" value={opt('mapTags')} list="tag-names" onChange={(v) => set({ mapTags: v })}
              title="Objects with these tags are drawn on the map. Several: separate them with commas" />
            <Field label="marker tags" value={opt('markerTags')} list="tag-names" onChange={(v) => set({ markerTags: v })}
              title="Objects with these tags are dots that move on the map, like the player. Several: separate with commas" />
            <Field label="show view" type="checkbox" value={opt('showView')} onChange={(v) => set({ showView: v })}
              title="Outline the part of the level the game screen shows" />
            <Field label="reveal as you explore" type="checkbox" value={opt('reveal')} onChange={(v) => set({ reveal: v })}
              title="Areas appear on the map only once the player has been near them" />
            {opt('reveal') && (
              <Field label="reveal distance" type="number" min={0} step={50} value={opt('revealDistance')} onChange={(v) => set({ revealDistance: Math.max(0, v) })} />
            )}
            <label className="row"><span>open with key</span>
              <select value={opt('mapKey')} onChange={(e) => set({ mapKey: e.target.value })}>
                {MAP_KEYS.map((k) => <option key={k} value={k}>{k === 'none' ? 'Always shown' : k}</option>)}
              </select>
            </label>
            <p className="hint">
              {fallback
                ? <>No object has the tag {tags.map((t, i) => <span key={t}>{i ? ' or ' : ''}<b>{t}</b></span>)} yet, so the map shows floors and walls (static bodies). Give a tag to the objects or areas you want on the map.</>
                : <>Shows {list.length} object{list.length === 1 ? '' : 's'} tagged {tags.map((t, i) => <span key={t}>{i ? ', ' : ''}<b>{t}</b></span>)}.</>}
              {' '}For a room or region with no object, add a box with opacity 0 covering it and tag it.
              {opt('mapKey') !== 'none' && <> Press {opt('mapKey').replace(/^Key/, '')} in the game to open and close it{object.hidden ? '; it starts closed (hidden at start)' : ''}.</>}
            </p>
          </>
        )
      })()}

      {object.inventoryBar && (() => {
        const owner = barOwner(object, objects)
        const who = object.inventoryOf ?? 'player'
        const { items } = barSlots(object, objects)
        const starts = items.filter(Boolean).length
        // Someone to give the Inventory preset to: the first object with the tag (or name) the bar asks for.
        const candidate = !owner && objects.find((o) => !o.pinned && (o.tag === who || o.name === who))
        const give = () => onChange(candidate.id, { behaviors: [...(candidate.behaviors || []), { type: 'inventory' }] })
        return (
          <>
            <h3>Inventory bar</h3>
            <Field label="show inventory of" value={who} list="tag-names" onChange={(v) => set({ inventoryOf: v })}
              title="The tag or name of the character whose inventory this shows (it needs the Inventory preset)" />
            <Field label="selected color" type="color" value={object.selectColor || '#ffd166'} onChange={(v) => set({ selectColor: v })}
              title="Outline of the slot whose item is in the hand" />
            <p className="hint">
              {owner
                ? <>Shows the {items.length} slots of <b>{owner.name}</b>{owner.tag !== who && owner.name !== who ? <> (nothing called {who} has an inventory)</> : null}.
                  {' '}{starts ? <>It starts with {starts} item{starts === 1 ? '' : 's'} (attached to {owner.name} in the scene).</> : <>It starts empty: items with the Pick up preset go in when touched.</>}
                  {' '}Change the number of slots and the keys in {owner.name}'s Inventory preset.</>
                : <>Nothing has the Inventory preset yet, so the bar stays empty.
                  {candidate && <> <button className="link" onClick={give}>Give {candidate.name} an inventory</button>.</>}</>}
            </p>
          </>
        )
      })()}

      <h3>Light</h3>
      <Field label="light radius" type="number" min={0} step={10} value={object.light || 0} onChange={(v) => set({ light: Math.max(0, v) })}
        title="How far its light reaches, in pixels. 0: no light" />
      <Field label="glow" type="number" min={0} max={1} step={0.1} value={object.glow || 0} onChange={(v) => set({ glow: Math.max(0, Math.min(1, v)) })}
        title="A soft halo around it, 0 to 1. Shows even when the world is not dark" />
      {(object.light > 0 || object.glow > 0) && (
        <>
          <Field label="light color" type="color" value={object.lightColor || LIGHT_DEFAULTS.lightColor} onChange={(v) => set({ lightColor: v })} />
          {object.light > 0 && (
            <Field label="brightness" type="number" min={0} max={1} step={0.1} value={object.lightBrightness ?? LIGHT_DEFAULTS.lightBrightness}
              onChange={(v) => set({ lightBrightness: Math.max(0, Math.min(1, v)) })} />
          )}
          <Field label="flicker" type="checkbox" value={object.flicker} onChange={(v) => set({ flicker: v })} title="Waver like a flame: torches, candles, fire" />
        </>
      )}
      <p className="hint">
        {object.light > 0 && !(worldDarkness > 0)
          ? <>Lights only show where it is dark: turn up <b>darkness</b> under World in the left panel.</>
          : <>Light radius lights up the dark around it (set <b>darkness</b> under World). Glow makes it shine. Scripts: <code>self.light = 200</code>.</>}
      </p>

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
            {Object.keys(preset.options).map((key) => preset.choices?.[key] ? (
              <label className="row" key={key}><span>{words(key)}</span>
                <select value={options[key]} onChange={(e) => setBehavior(i, { [key]: e.target.value })}>
                  {preset.choices[key].map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
            ) : (
              <Field key={key} label={words(key)} type={optionKind(key, preset.options[key])} list={optionList(key)}
                value={options[key]} onChange={(v) => setBehavior(i, { [key]: v })} />
            ))}
          </div>
        )
      })}
      {sharing.length > 0 && (
        <div className="warning">
          <p><b>{sharing.map((o) => o.name).join(', ')}</b> {sharing.length > 1 ? 'use' : 'uses'} the same keys, so pressing them moves {sharing.length > 1 ? 'all of them' : 'both'}.</p>
          {sharing.length === 1
            ? <button onClick={split}>Split: {object.name} on WASD, {sharing[0].name} on arrows</button>
            : <p>Set controls to arrows on one and WASD on another, or remove the controls preset from the extra ones.</p>}
          <p className="hint">If only one should move, remove its controls preset from the other.</p>
        </div>
      )}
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
