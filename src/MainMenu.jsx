import { useMemo, useState } from 'react'
import { HEIGHT, WIDTH } from './engine/renderer.js'
import { characterFor, characterURL } from './engine/characters.js'
import { Copy, Download, Pencil, Plus, Trash } from 'lucide-react'
import Logo from './Logo.jsx'
import {
  createProject, deleteProject, duplicateProject, listProjects, loadProject, renameProject, storageUsed, TEMPLATES,
} from './project.js'

const STORAGE_LIMIT = 5_000_000 // about what browsers allow per site

function timeAgo(t) {
  const s = (Date.now() - t) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} days ago`
  return new Date(t).toLocaleDateString()
}

const megabytes = (chars) => `${(chars / 1_000_000).toFixed(1)} MB`

// A small drawing of the scene, made from the saved objects.
function Preview({ id }) {
  const project = useMemo(() => loadProject(id), [id])
  if (!project) return <div className="preview missing">No preview</div>
  const { objects, assets, world } = project
  return (
    <svg className="preview" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid slice" style={{ background: world.background }}>
      {objects.filter((o) => !o.hidden).map((o) => {
        const transform = o.angle ? `rotate(${o.angle} ${o.x + o.w * (o.pivotX ?? 0.5)} ${o.y + o.h * (o.pivotY ?? 0.5)})` : undefined
        const kind = characterFor(o)
        const src = assets.images[o.image]?.src ?? (kind ? characterURL(kind, o.color) : null)
        if (o.text) {
          return <text key={o.id} x={o.x + o.w / 2} y={o.y + o.h / 2} fill={o.color} fontSize={o.fontSize || 20}
            textAnchor="middle" dominantBaseline="middle" transform={transform}>{o.text}</text>
        }
        if (src) {
          return <image key={o.id} href={src} x={o.x} y={o.y} width={o.w} height={o.h} preserveAspectRatio="none"
            opacity={o.opacity ?? 1} transform={transform} style={{ imageRendering: world.pixelArt || kind ? 'pixelated' : 'auto', transform: o.flipX ? 'scaleX(-1)' : undefined, transformOrigin: 'center', transformBox: 'fill-box' }} />
        }
        return <rect key={o.id} x={o.x} y={o.y} width={o.w} height={o.h} fill={o.color} opacity={o.opacity ?? 1} transform={transform} />
      })}
    </svg>
  )
}

export default function MainMenu({ onOpen, onDocs }) {
  const [projects, setProjects] = useState(listProjects)
  const [name, setName] = useState('')
  const [template, setTemplate] = useState('demo')
  const [message, setMessage] = useState('')
  const used = storageUsed()
  const refresh = () => setProjects(listProjects())

  const create = (e) => {
    e.preventDefault()
    const title = name.trim() || `Project ${projects.length + 1}`
    const id = createProject(title, template)
    if (!id) return setMessage('Browser storage is full. Delete a project or remove large images and sounds first.')
    onOpen({ id, name: title })
  }

  const rename = (p) => {
    const next = window.prompt('Rename project', p.name)
    if (next?.trim()) {
      renameProject(p.id, next)
      refresh()
    }
  }

  const duplicate = (p) => {
    if (!duplicateProject(p.id)) setMessage('Not enough browser storage to make a copy.')
    refresh()
  }

  const exportProject = async (p) => {
    const data = loadProject(p.id)
    if (!data) return setMessage('That project could not be read.')
    try {
      const { downloadGame } = await import('./exportGame.js')
      downloadGame(p.name, data)
    } catch (err) {
      setMessage(`Export failed: ${err.message}`)
    }
  }

  const remove = (p) => {
    if (!window.confirm(`Delete "${p.name}"? This cannot be undone.`)) return
    deleteProject(p.id)
    refresh()
  }

  return (
    <div className="menu">
      <div className="menu-inner">
        <header className="menu-head">
          <h1><Logo size={40} />Wedom Engine</h1>
          <p>Make 2D games in your browser. New here? <button className="link" onClick={onDocs}>Read the docs</button></p>
        </header>

        <form className="new-project" onSubmit={create}>
          <h2>New project</h2>
          <input autoFocus placeholder={`Project ${projects.length + 1}`} value={name} onChange={(e) => setName(e.target.value)} aria-label="Project name" />
          <div className="templates">
            {Object.entries(TEMPLATES).map(([key, label]) => (
              <label key={key} className={template === key ? 'chosen' : ''}>
                <input type="radio" name="template" value={key} checked={template === key} onChange={() => setTemplate(key)} />
                {label}
              </label>
            ))}
          </div>
          <button className="primary" type="submit"><Plus size={16} aria-hidden="true" />Create project</button>
        </form>

        {message && <p className="error">{message}</p>}

        <section>
          <div className="saved-head">
            <h2>Saved projects</h2>
            <span className={used > STORAGE_LIMIT * 0.8 ? 'error' : ''}
              title="Projects are saved in this browser. Images and sounds take most of the space.">
              Storage {megabytes(used)} of about {megabytes(STORAGE_LIMIT)}
            </span>
          </div>
          {!projects.length && <p className="hint">No saved projects yet. Create one above.</p>}
          <div className="project-grid">
            {projects.map((p) => (
              <article className="project-card" key={p.id}>
                <button className="open" onClick={() => onOpen({ id: p.id, name: p.name })} title={`Open ${p.name}`}>
                  <Preview id={p.id} />
                  <strong>{p.name}</strong>
                  <small>Edited {timeAgo(p.updatedAt)} · {p.objectCount} objects</small>
                </button>
                <div className="card-actions">
                  <button onClick={() => rename(p)} title="Rename" aria-label="Rename"><Pencil size={16} aria-hidden="true" /></button>
                  <button onClick={() => duplicate(p)} title="Duplicate" aria-label="Duplicate"><Copy size={16} aria-hidden="true" /></button>
                  <button onClick={() => exportProject(p)} title="Export: download as one HTML file that plays in any browser" aria-label="Export"><Download size={16} aria-hidden="true" /></button>
                  <button className="danger" onClick={() => remove(p)} title="Delete" aria-label="Delete"><Trash size={16} aria-hidden="true" /></button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
