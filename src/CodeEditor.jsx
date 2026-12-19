import { useEffect, useRef } from 'react'
import { basicSetup } from 'codemirror'
import { EditorView, keymap, placeholder as hint } from '@codemirror/view'
import { EditorState } from '@codemirror/state'
import { indentWithTab } from '@codemirror/commands'
import { snippetCompletion } from '@codemirror/autocomplete'
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript'
import { oneDark } from '@codemirror/theme-one-dark'

// What the engine offers scripts, for autocomplete. [name, kind, description]
const SELF = [
  ['x', 'property', 'left edge, px'], ['y', 'property', 'top edge, px'], ['w', 'property', 'width'], ['h', 'property', 'height'],
  ['angle', 'property', 'rotation in degrees'], ['color', 'property', 'fill color'], ['opacity', 'property', '0 to 1'],
  ['text', 'property', 'text to show'], ['name', 'property'], ['tag', 'property'],
  ['vx', 'property', 'velocity x, px/s'], ['vy', 'property', 'velocity y, px/s'],
  ['grounded', 'property', 'standing on something'], ['ground', 'property', 'the object stood on'],
  ['body', 'property', "'none' | 'static' | 'kinematic' | 'dynamic'"], ['gravityScale', 'property'],
  ['bounce', 'property'], ['friction', 'property'], ['sensor', 'property'],
  ['frame', 'property', 'sprite sheet frame'], ['frames', 'property'], ['animation', 'property', "drawing's animation: 'auto' or a name"], ['anim', 'property', 'animation playing now'], ['play', 'method', "(name) play a drawing's animation once"], ['light', 'property', 'light radius in px (0: none)'], ['lightColor', 'property', "'#rrggbb'"], ['lightBrightness', 'property', '0..1'], ['glow', 'property', 'halo 0..1'], ['flicker', 'property', 'light wavers like a flame'], ['mapSeen', 'property', 'shown on maps that reveal as you explore'], ['mapTags', 'property', 'map: tags drawn as areas'], ['markerTags', 'property', 'map: tags drawn as dots'], ['swinging', 'property', 'Swing weapon is mid-swing'], ['hp', 'property', 'hit points (Swing weapon)'], ['inventory', 'namespace', 'items carried (Inventory preset)'], ['stored', 'property', 'put away in an inventory'], ['fps', 'property'], ['flipX', 'property'],
  ['look', 'property', "'auto' | 'box' | 'hero' | 'slime' | 'bat'"],
  ['hidden', 'property'], ['pinned', 'property', 'on the screen (HUD), not in the world'],
  ['parent', 'property', 'id of the object it follows'], ['parentRotate', 'property', 'also turns with the parent'],
  ['pivotX', 'property', '0..1, point it rotates around'], ['pivotY', 'property', '0..1, point it rotates around'],
  ['mouseOver', 'method', '() → mouse is over it'], ['clicked', 'method', '() → clicked this frame'],
  ['touches', 'method', '(tag) → touching object or undefined'], ['touching', 'method', '() → all touching objects'],
]
const API = {
  self: SELF,
  other: SELF,
  game: [
    ['input', 'namespace', 'keyboard and mouse'], ['sound', 'namespace', 'play sounds'], ['camera', 'property', '{ x, y }'],
    ['world', 'property', '{ gravity, darkness, darkColor }'], ['vars', 'property', 'shared values, e.g. score'], ['time', 'property', 'seconds since start'],
    ['screen', 'property', '{ width, height }'], ['objects', 'property', 'every object'],
    ['find', 'method', '(tag) → first object with tag'], ['findAll', 'method', '(tag) → objects with tag'],
    ['byName', 'method', '(name) → object'], ['spawn', 'method', '({ x, y, w, h, ... }) → new object'],
    ['destroy', 'method', '(object)'], ['attach', 'method', '(child, parent, rotate?) child follows parent'],
    ['detach', 'method', '(child) stop following'], ['restart', 'method', '() restart the game'], ['pause', 'method', '() freeze everything except screen (pinned) objects'], ['resume', 'method', '() carry on after pause'], ['paused', 'property', 'true while paused'],
  ],
  'game.input': [
    ['down', 'method', "(code) key is held, e.g. 'KeyA', 'Space', 'ArrowLeft'"],
    ['pressed', 'method', '(code) key went down this frame'], ['mouse', 'property', '{ x, y, down, clicked }'],
  ],
  'game.input.mouse': [['x', 'property', 'in the world'], ['y', 'property', 'in the world'],
    ['screenX', 'property', 'on the game screen'], ['screenY', 'property', 'on the game screen'], ['down', 'property'], ['clicked', 'property', 'true for one frame']],
  'game.sound': [
    ['play', 'method', "(name, { volume, pitch, loop }) e.g. 'jump', 'coin', 'hit', 'shoot'"],
    ['music', 'method', '(name, { volume }) loop background music'], ['stopAll', 'method', '()'],
  ],
  'game.camera': [['x', 'property'], ['y', 'property']],
  'self.inventory': [
    ['held', 'property', 'item in the hand, or null'], ['items', 'property', 'one per slot, null when empty'], ['selected', 'property', 'slot in use, 0 is the first'],
    ['size', 'property', 'number of slots'], ['full', 'property', 'every slot taken'], ['add', 'method', '(item) → false when full'],
    ['select', 'method', '(slot) hold the item in a slot, 0 is the first'], ['next', 'method', '(step = 1) next slot'],
    ['drop', 'method', '(item = held) put it down'], ['remove', 'method', '(item or name = held) use it up'],
    ['has', 'method', '(name or tag) → true / false'], ['count', 'method', '(name or tag) → how many'], ['find', 'method', '(name or tag) → item or null'],
  ],
  'game.world': [['gravity', 'property', 'px/s²'], ['darkness', 'property', '0 (day) .. 1 (pitch dark)'], ['darkColor', 'property', "'#rrggbb' color of the dark"]],
}

function apiCompletions(context) {
  const m = context.matchBefore(/\b(?:self\.inventory|self|other|game(?:\.input(?:\.mouse)?|\.sound|\.camera|\.world)?)\.\w*$/)
  if (!m) return null
  const dot = m.text.lastIndexOf('.')
  const list = API[m.text.slice(0, dot)]
  if (!list) return null
  return {
    from: m.from + dot + 1,
    options: list.map(([label, type, info]) => ({ label, type, info, detail: type === 'method' ? '()' : undefined })),
    validFor: /^\w*$/,
  }
}

const functionSnippets = [
  snippetCompletion('function start(self, game) {\n\t${}\n}', { label: 'start', type: 'function', detail: 'runs once', boost: 5 }),
  snippetCompletion('function update(self, game, dt) {\n\t${}\n}', { label: 'update', type: 'function', detail: '60 times a second', boost: 5 }),
  snippetCompletion('function onCollide(self, other, game) {\n\t${}\n}', { label: 'onCollide', type: 'function', detail: 'when a contact starts', boost: 5 }),
  snippetCompletion('function onClick(self, game) {\n\t${}\n}', { label: 'onClick', type: 'function', detail: 'when this is clicked', boost: 5 }),
]

function snippetSource(context) {
  const word = context.matchBefore(/\w+/)
  if (!word || word.from === word.to) return null
  const before = context.state.sliceDoc(word.from - 1, word.from)
  if (before === '.') return null
  return { from: word.from, options: functionSnippets, validFor: /^\w*$/ }
}

const look = EditorView.theme({
  '&': { fontSize: '12px', border: '1px solid var(--line)', borderRadius: '5px', backgroundColor: 'var(--field)' },
  '&.cm-focused': { outline: '2px solid var(--accent)', outlineOffset: '-1px' },
  // Grows with the script up to a limit, then scrolls inside instead of pushing the panel.
  '.cm-scroller': { fontFamily: 'ui-monospace, Consolas, monospace', minHeight: '220px', maxHeight: '480px', overflow: 'auto' },
  '.cm-gutters': { backgroundColor: 'var(--field)', borderRight: '1px solid var(--line)' },
  '.cm-content': { padding: '6px 0' },
  '.cm-tooltip-autocomplete ul li': { fontFamily: 'ui-monospace, Consolas, monospace' },
})

// Fills its container (used by script tabs).
const fillLook = EditorView.theme({
  '&': { height: '100%', fontSize: '13px', backgroundColor: 'var(--field)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'ui-monospace, Consolas, monospace', overflow: 'auto' },
  '.cm-gutters': { backgroundColor: 'var(--field)', borderRight: '1px solid var(--line)' },
  '.cm-content': { padding: '8px 0' },
  '.cm-tooltip-autocomplete ul li': { fontFamily: 'ui-monospace, Consolas, monospace' },
})

/** A JavaScript code editor with colors, line numbers and autocomplete for the engine API. */
export default function CodeEditor({ value, onChange, placeholder, fill = false }) {
  const host = useRef(null)
  const view = useRef(null)
  const changed = useRef(onChange)
  useEffect(() => { changed.current = onChange }, [onChange])

  useEffect(() => {
    view.current = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          keymap.of([indentWithTab]),
          javascript(),
          javascriptLanguage.data.of({ autocomplete: apiCompletions }),
          javascriptLanguage.data.of({ autocomplete: snippetSource }),
          oneDark,
          fill ? fillLook : look,
          // The Inspector is narrow: wrap long lines there instead of scrolling sideways.
          fill ? [] : EditorView.lineWrapping,
          EditorState.tabSize.of(2),
          placeholder ? hint(placeholder) : [],
          EditorView.contentAttributes.of({ 'aria-label': 'Script' }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) changed.current(u.state.doc.toString())
          }),
        ],
      }),
    })
    return () => view.current.destroy()
    // The editor is created once; outside changes are synced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // When the script is replaced from outside (e.g. inserting a template), show it.
  useEffect(() => {
    const v = view.current
    if (v && value !== v.state.doc.toString()) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } })
    }
  }, [value])

  return <div className={fill ? 'code-editor fill' : 'code-editor'} ref={host} />
}
