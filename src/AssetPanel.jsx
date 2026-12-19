import { BUILTIN_SOUNDS } from './engine/audio.js'
import { assetsSize, baseName, newId, readFile, STORAGE_LIMIT } from './project.js'
import { useState } from 'react'
import PixelEditor from './PixelEditor.jsx'
import { loadPixels, newDrawing as blankDrawing } from './pixels.js'
import { Brush, ImageUp, Pencil, Play, Upload, X } from 'lucide-react'

const MB = 1024 * 1024
const BIG_FILE = 20 * MB // big enough to slow the editor and exported games down

async function importFiles(e, kind, project, setProject) {
  const files = [...e.target.files]
  e.target.value = ''
  // Files are stored as text (base64), which takes about a third more space than the file itself.
  const adding = files.reduce((n, f) => n + f.size * 1.34, 0)
  const total = assetsSize(project.assets) + adding
  if (total > STORAGE_LIMIT && !window.confirm(`This would make the project's images and sounds about ${Math.round(total / MB)} MB. Browser storage for all projects together is ${STORAGE_LIMIT / MB} MB, so the project may stop saving. Import anyway?`)) return
  const big = files.filter((f) => f.size > BIG_FILE)
  if (big.length && total <= STORAGE_LIMIT && !window.confirm(`${big.map((f) => f.name).join(', ')} is over ${BIG_FILE / MB} MB. Large files make the editor slower and exported games bigger. Import anyway?`)) return
  const added = await Promise.all(files.map(async (f) => ({ id: newId(), name: baseName(f), src: await readFile(f) })))
  setProject((p) => ({
    ...p,
    assets: { ...p.assets, [kind]: { ...p.assets[kind], ...Object.fromEntries(added.map((a) => [a.id, a])) } },
  }))
}

export default function AssetPanel({ project, setProject, audio, disabled }) {
  const { world, assets } = project
  const setWorld = (changes) => setProject((p) => ({ ...p, world: { ...p.world, ...changes } }))
  const setAsset = (kind, id, changes) => setProject((p) => ({
    ...p,
    assets: { ...p.assets, [kind]: { ...p.assets[kind], [id]: { ...p.assets[kind][id], ...changes } } },
  }))
  const removeAsset = (kind, id) => setProject((p) => {
    const rest = { ...p.assets[kind] }
    delete rest[id]
    return {
      ...p,
      assets: { ...p.assets, [kind]: rest },
      // Objects that used a deleted image go back to their color.
      objects: kind === 'images' ? p.objects.map((o) => (o.image === id ? { ...o, image: '' } : o)) : p.objects,
    }
  })

  // The drawing open in the pixel editor: { start, name, assetId } (assetId is empty for a new one).
  const [drawing, setDrawing] = useState(null)
  const newDrawing = () => {
    const n = Object.values(assets.images).filter((a) => a.pixel).length + 1
    setDrawing({ start: blankDrawing(), name: `drawing ${n}`, assetId: '' })
  }
  const editImage = async (a) => {
    const loaded = await loadPixels(a)
    if (loaded.error) return window.alert(loaded.error)
    setDrawing({ start: loaded, name: a.name, assetId: a.id })
  }
  // A saved drawing gets a new id (files never change once stored, which keeps cloud sync simple);
  // objects that showed the old version switch to the new one. Its `pixel` note says how to animate it.
  const saveDrawing = ({ name, src, pixel }) => {
    const id = newId(), old = drawing.assetId
    setProject((p) => {
      const asset = { id, name, src, pixel }
      const entries = Object.entries(p.assets.images)
      const images = Object.fromEntries(old && p.assets.images[old] ? entries.map(([k, v]) => (k === old ? [id, asset] : [k, v])) : [...entries, [id, asset]])
      return {
        ...p,
        assets: { ...p.assets, images },
        objects: old ? p.objects.map((o) => (o.image === old ? { ...o, image: id } : o)) : p.objects,
      }
    })
    setDrawing(null)
  }

  return (
    <>
      {drawing && (
        <PixelEditor start={drawing.start} name={drawing.name} isNew={!drawing.assetId}
          onSave={saveDrawing} onClose={() => setDrawing(null)} />
      )}
      <h3>World</h3>
      <label className="row"><span>gravity</span>
        <input type="number" step="100" value={world.gravity} disabled={disabled}
          onChange={(e) => setWorld({ gravity: Number(e.target.value) })} />
      </label>
      <label className="row"><span>background</span>
        <input type="color" value={world.background} onChange={(e) => setWorld({ background: e.target.value })} />
      </label>
      <label className="row"><span>darkness</span>
        <span className="range">
          <input type="range" min="0" max="1" step="0.05" value={world.darkness || 0} aria-label="Darkness"
            onChange={(e) => setWorld({ darkness: Number(e.target.value) })} />
          <output>{Math.round((world.darkness || 0) * 100)}%</output>
        </span>
      </label>
      {world.darkness > 0 && (
        <label className="row"><span>dark color</span>
          <input type="color" value={world.darkColor || '#0a0f24'} onChange={(e) => setWorld({ darkColor: e.target.value })} />
        </label>
      )}
      {world.darkness > 0 && <p className="hint">Give objects a <b>light radius</b> in the Inspector to light up the dark.</p>}
      <label className="row check"><span>pixel art (sharp)</span>
        <input type="checkbox" checked={world.pixelArt} onChange={(e) => setWorld({ pixelArt: e.target.checked })} />
      </label>

      <h3>Images</h3>
      <label className="import"><ImageUp size={16} aria-hidden="true" />Import images
        <input type="file" accept="image/*" multiple hidden disabled={disabled} onChange={(e) => importFiles(e, 'images', project, setProject)} />
      </label>
      <button className="import" disabled={disabled} onClick={newDrawing}><Brush size={16} aria-hidden="true" />New drawing</button>
      {Object.values(assets.images).map((a) => (
        <div className="asset" key={a.id}>
          <img src={a.src} alt="" className={world.pixelArt || a.pixel ? 'pixel' : ''}
            style={a.pixel?.frames > 1 ? { objectFit: 'cover', objectPosition: 'left' } : undefined} />
          <input value={a.name} onChange={(e) => setAsset('images', a.id, { name: e.target.value })} />
          <button title="Edit in the pixel editor" aria-label="Edit drawing" disabled={disabled} onClick={() => editImage(a)}><Pencil size={13} aria-hidden="true" /></button>
          <button title="Delete image" aria-label="Delete image" disabled={disabled}
            onClick={() => window.confirm(`Delete image "${a.name}"?`) && removeAsset('images', a.id)}><X size={14} aria-hidden="true" /></button>
        </div>
      ))}

      <h3>Sounds</h3>
      <p className="hint">Play from scripts with <code>game.sound.play('name')</code></p>
      <label className="import"><Upload size={16} aria-hidden="true" />Import sounds
        <input type="file" accept="audio/*" multiple hidden disabled={disabled} onChange={(e) => importFiles(e, 'sounds', project, setProject)} />
      </label>
      {Object.values(assets.sounds).map((a) => (
        <div className="asset" key={a.id}>
          <button title="Preview" aria-label="Preview" onClick={() => audio.play(a.name)}><Play size={13} fill="currentColor" aria-hidden="true" /></button>
          <input value={a.name} onChange={(e) => setAsset('sounds', a.id, { name: e.target.value })} />
          <button title="Delete sound" aria-label="Delete sound" disabled={disabled}
            onClick={() => window.confirm(`Delete sound "${a.name}"?`) && removeAsset('sounds', a.id)}><X size={14} aria-hidden="true" /></button>
        </div>
      ))}
      <div className="builtins">
        {Object.keys(BUILTIN_SOUNDS).map((name) => (
          <button key={name} title="Built-in sound: click to preview" onClick={() => audio.play(name)}><Play size={11} fill="currentColor" aria-hidden="true" />{name}</button>
        ))}
      </div>
    </>
  )
}
