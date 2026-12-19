import { useEffect, useState } from 'react'
import { HEIGHT, WIDTH } from './engine/renderer.js'
import { animationFrame, currentAnimation, sheetOf } from './engine/sheets.js'
import { pivotPoint } from './engine/pivot.js'
import { characterFor, characterURL } from './engine/characters.js'
import { CloudCheck, CloudUpload, Copy, Download, Pencil, Plus, Trash } from 'lucide-react'
import Logo from './Logo.jsx'
import CloudBar from './cloud/CloudBar.jsx'
import { requestSync, useCloud } from './cloud/cloud.js'
import {
  createProject, deleteProject, duplicateProject, listProjects, loadPreview, loadProject, renameProject, storageUsed, TEMPLATES,
} from './project.js'

function timeAgo(t) {
  const s = (Date.now() - t) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} days ago`
  return new Date(t).toLocaleDateString()
}

const megabytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

// A small drawing of the scene, made from the saved objects.
function Preview({ id, version }) {
  const [project, setProject] = useState(undefined)
  useEffect(() => {
    let live = true
    loadPreview(id).then((p) => live && setProject(p), () => live && setProject(null))
    return () => { live = false }
  }, [id, version])
  if (project === undefined) return <div className="preview missing" />
  if (!project) return <div className="preview missing">No preview</div>
  const { objects, assets, world } = project
  // Darkness covers the world; screen (pinned) objects are drawn after it, so they stay bright.
  const darkness = Math.max(0, Math.min(1, world.darkness || 0))
  const shape = (o) => {
    const pivot = pivotPoint(o)
    const transform = o.angle ? `rotate(${o.angle} ${pivot.x} ${pivot.y})` : undefined
    const kind = characterFor(o)
    const src = assets.images[o.image]?.src ?? (kind ? characterURL(kind, o.color) : null)
    const panel = (o.background || o.border) && (
      <rect x={o.x} y={o.y} width={o.w} height={o.h} rx={o.radius || 0} fill={o.background || 'none'}
        stroke={o.border || undefined} strokeWidth={o.border ? o.borderWidth ?? 2 : undefined} />
    )
    if (o.text || panel) {
      const align = o.align || 'center'
      const tx = align === 'left' ? o.x : align === 'right' ? o.x + o.w : o.x + o.w / 2
      return (
        <g key={o.id} transform={transform} opacity={o.opacity ?? 1}>
          {panel}
          {o.text && <text x={tx} y={o.y + o.h / 2} fill={o.color} fontSize={o.fontSize || 20} fontWeight={o.bold ? 'bold' : undefined}
            textAnchor={{ left: 'start', center: 'middle', right: 'end' }[align]} dominantBaseline="middle">
            {String(o.text).replace(/\{(\w+)\}/g, '0')}</text>}
        </g>
      )
    }
    if (src) {
      const style = { imageRendering: world.pixelArt || kind ? 'pixelated' : 'auto', transform: o.flipX ? 'scaleX(-1)' : undefined, transformOrigin: 'center', transformBox: 'fill-box' }
      // A sprite strip shows only its first frame (a drawing: the first frame it starts with).
      const sheet = sheetOf(assets.images[o.image]?.pixel)
      const count = sheet ? sheet.total : Math.max(1, Math.floor(o.frames || 1))
      if (count > 1) {
        const first = sheet ? animationFrame(sheet, currentAnimation(o, sheet), 0) : 0
        return (
          <g key={o.id} transform={transform} opacity={o.opacity ?? 1}>
            <svg x={o.x} y={o.y} width={o.w} height={o.h} viewBox={`${first} 0 1 1`} preserveAspectRatio="none" overflow="hidden">
              <image href={src} x={0} y={0} width={count} height={1} preserveAspectRatio="none" style={style} />
            </svg>
          </g>
        )
      }
      return <image key={o.id} href={src} x={o.x} y={o.y} width={o.w} height={o.h} preserveAspectRatio="none"
        opacity={o.opacity ?? 1} transform={transform} style={style} />
    }
    return <rect key={o.id} x={o.x} y={o.y} width={o.w} height={o.h} fill={o.color} opacity={o.opacity ?? 1} transform={transform} />
  }
  return (
    <svg className="preview" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid slice" style={{ background: world.background }}>
      {objects.filter((o) => !o.hidden && !o.pinned).map(shape)}
      {darkness > 0 && (
        <>
          <defs>
            <radialGradient id={`light-${id}`}>
              <stop offset="0" stopColor="#000" stopOpacity="1" />
              <stop offset="0.55" stopColor="#000" stopOpacity="0.65" />
              <stop offset="1" stopColor="#000" stopOpacity="0" />
            </radialGradient>
            <mask id={`dark-${id}`} maskUnits="userSpaceOnUse">
              <rect x={-5000} y={-5000} width={10000} height={10000} fill="#fff" />
              {objects.filter((o) => !o.hidden && o.light > 0 && !o.pinned).map((o) => (
                <circle key={o.id} cx={o.x + o.w / 2} cy={o.y + o.h / 2} r={o.light} fill={`url(#light-${id})`}
                  opacity={Math.min(1, o.lightBrightness ?? 1)} />
              ))}
            </mask>
          </defs>
          <rect x={-5000} y={-5000} width={10000} height={10000} fill={world.darkColor || '#0a0f24'} opacity={darkness} mask={`url(#dark-${id})`} />
        </>
      )}
      {objects.filter((o) => !o.hidden && o.glow > 0 && !o.pinned).map((o) => (
        <circle key={`glow-${o.id}`} cx={o.x + o.w / 2} cy={o.y + o.h / 2} r={Math.max(o.w, o.h) * 1.1}
          fill={o.lightColor || o.color} opacity={Math.min(1, o.glow) * 0.35} style={{ filter: 'blur(8px)', mixBlendMode: 'screen' }} />
      ))}
      {objects.filter((o) => !o.hidden && o.pinned).map(shape)}
    </svg>
  )
}

export default function MainMenu({ onOpen, onDocs }) {
  const [projects, setProjects] = useState(null) // null while loading
  const [storage, setStorage] = useState(null)
  const [name, setName] = useState('')
  const [template, setTemplate] = useState('demo')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const cloud = useCloud()
  // Signed in: this account's projects plus ones only in this browser. Signed out: only the latter.
  // (No cloud set up: every project.)
  const owner = cloud.configured ? cloud.user?.id ?? null : undefined

  const refresh = () =>
    listProjects({ owner })
      .then(async (list) => {
        setProjects(list)
        setStorage(await storageUsed()) // everything in this browser counts, shown or not
      })
      .catch((err) => {
        setProjects([])
        setMessage(`Saved projects could not be read: ${err.message}`)
      })
  // Again after signing in or out, and after each sync (it may have downloaded or removed projects).
  useEffect(() => {
    refresh()
  }, [owner, cloud.lastSync]) // eslint-disable-line react-hooks/exhaustive-deps
  const count = projects?.length ?? 0
  const full = storage && storage.used >= storage.limit

  const create = async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const title = name.trim() || `Project ${count + 1}`
    const id = await createProject(title, template)
    setBusy(false)
    if (!id) return setMessage('Browser storage is full. Delete a project or remove large images and sounds first.')
    requestSync(0)
    onOpen({ id, name: title })
  }

  const rename = async (p) => {
    const next = window.prompt('Rename project', p.name)
    if (next?.trim()) {
      await renameProject(p.id, next)
      refresh()
      requestSync(0)
    }
  }

  const duplicate = async (p) => {
    if (storage && storage.used + (p.size ?? 0) > storage.limit) return setMessage('Not enough storage to make a copy.')
    if (!(await duplicateProject(p.id))) setMessage('Not enough browser storage to make a copy.')
    refresh()
    requestSync(0)
  }

  const exportProject = async (p) => {
    const data = await loadProject(p.id)
    if (!data) return setMessage('That project could not be read.')
    try {
      const { downloadGame } = await import('./exportGame.js')
      downloadGame(p.name, data)
    } catch (err) {
      setMessage(`Export failed: ${err.message}`)
    }
  }

  const remove = async (p) => {
    const where = p.owner ? ' It is also deleted from your account, on every computer.' : ''
    if (!window.confirm(`Delete "${p.name}"? This cannot be undone.${where}`)) return
    await deleteProject(p.id)
    refresh()
    requestSync(0)
  }

  return (
    <div className="menu">
      <div className="menu-inner">
        <header className="menu-head">
          <h1><Logo size={40} />Wedom Engine</h1>
          <p>Make 2D games in your browser. New here? <button className="link" onClick={onDocs}>Read the docs</button></p>
        </header>

        <CloudBar />

        <form className="new-project" onSubmit={create}>
          <h2>New project</h2>
          <input autoFocus placeholder={`Project ${count + 1}`} value={name} onChange={(e) => setName(e.target.value)} aria-label="Project name" />
          <div className="templates">
            {Object.entries(TEMPLATES).map(([key, label]) => (
              <label key={key} className={template === key ? 'chosen' : ''}>
                <input type="radio" name="template" value={key} checked={template === key} onChange={() => setTemplate(key)} />
                {label}
              </label>
            ))}
          </div>
          <button className="primary" type="submit" disabled={busy}><Plus size={16} aria-hidden="true" />Create project</button>
        </form>

        {message && <p className="error">{message}</p>}

        <section>
          <div className="saved-head">
            <h2>Saved projects</h2>
            {storage && (
              <span className={'storage' + (storage.used > storage.limit * 0.8 ? ' error' : '')}
                title="Projects are saved in this browser (IndexedDB). Images and sounds take most of the space.">
                <meter min={0} max={storage.limit} value={storage.used} aria-label="Storage used" />
                {megabytes(storage.used)} of {megabytes(storage.limit)}{full ? ' (full)' : ''}
              </span>
            )}
          </div>
          {projects === null && <p className="hint">Loading projects…</p>}
          {projects?.length === 0 && <p className="hint">No saved projects yet. Create one above.</p>}
          {cloud.configured && cloud.ready && !cloud.user && <p className="hint">Projects saved to an account show here after signing in.</p>}
          <div className="project-grid">
            {projects?.map((p) => (
              <article className="project-card" key={p.id}>
                <button className="open" onClick={() => onOpen({ id: p.id, name: p.name })} title={`Open ${p.name}`}>
                  <Preview id={p.id} version={p.updatedAt} />
                  <strong>{p.name}</strong>
                  <small>
                    {cloud.user && (p.owner && (p.rev ?? 0) <= (p.syncedRev ?? 0)
                      ? <CloudCheck size={13} className="card-cloud" aria-label="Synced to your account" />
                      : <CloudUpload size={13} className="card-cloud pending" aria-label="Not uploaded yet" />)}
                    Edited {timeAgo(p.updatedAt)} · {p.objectCount} objects{p.size > 1024 * 1024 ? ` · ${megabytes(p.size)}` : ''}
                  </small>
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
