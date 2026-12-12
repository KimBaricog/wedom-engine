import { lazy, Suspense, useState } from 'react'
import { quickReference, templates } from './engine/templates.js'
import { behaviors } from './engine/behaviors.js'
import { BookOpen, Locate, TriangleExclamationPoint } from 'lucide-react'

const CodeEditor = lazy(() => import('./CodeEditor.jsx'))

/** A full-size editor for one object's custom script, shown as a tab next to the scene. */
export default function ScriptTab({ object, error, onChange, onShowInScene }) {
  const [showRef, setShowRef] = useState(true)
  const presets = (object.behaviors || []).map((b) => behaviors[b.type]?.label).filter(Boolean)

  const insertTemplate = (name) => {
    if (!object.script?.trim() || window.confirm('Replace the current script?')) onChange({ script: templates[name] })
  }

  return (
    <div className="script-tab">
      <div className="script-toolbar">
        <strong>{object.name}</strong>
        {object.tag && <span className="pill">tag: {object.tag}</span>}
        {presets.length > 0 && <span className="pill" title="Presets run before this script">presets: {presets.join(', ')}</span>}
        <span className="spacer" />
        <select value="" onChange={(e) => insertTemplate(e.target.value)}>
          <option value="" disabled>Insert a template…</option>
          {Object.keys(templates).map((t) => <option key={t}>{t}</option>)}
        </select>
        <button onClick={onShowInScene} title="Go to the scene with this object selected"><Locate size={16} aria-hidden="true" />Show in scene</button>
        <button className={showRef ? 'on' : ''} onClick={() => setShowRef(!showRef)} title="Show or hide the quick reference"><BookOpen size={16} aria-hidden="true" />Reference</button>
      </div>
      {error && <p className="script-error"><TriangleExclamationPoint size={16} aria-hidden="true" />{error}</p>}
      <div className={showRef ? 'script-body with-ref' : 'script-body'}>
        <Suspense fallback={<p className="hint">Loading code editor…</p>}>
          <CodeEditor fill value={object.script || ''} onChange={(script) => onChange({ script })}
            placeholder={'Type "update" and press Enter to start.\nType "self." or "game." to see what you can use.'} />
        </Suspense>
        {showRef && (
          <aside className="script-ref">
            <h2>Quick reference</h2>
            <pre className="ref">{quickReference}</pre>
            <p className="hint">Ctrl+Space: suggestions<br />Ctrl+/: comment a line<br />Ctrl+F: find<br />Docs has the full guide.</p>
          </aside>
        )}
      </div>
    </div>
  )
}
