import { BUILTIN_SOUNDS } from './engine/audio.js'
import { baseName, newId, readFile } from './project.js'
import { ImageUp, Play, Upload, X } from 'lucide-react'

const BIG_FILE = 1.5 * 1024 * 1024

async function importFiles(e, kind, setProject) {
  const files = [...e.target.files]
  e.target.value = ''
  const big = files.filter((f) => f.size > BIG_FILE)
  if (big.length && !window.confirm(`${big.map((f) => f.name).join(', ')} is large. Browser storage holds about 5 MB in total, so the project may stop saving. Import anyway?`)) return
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

  return (
    <>
      <h3>World</h3>
      <label className="row"><span>gravity</span>
        <input type="number" step="100" value={world.gravity} disabled={disabled}
          onChange={(e) => setWorld({ gravity: Number(e.target.value) })} />
      </label>
      <label className="row"><span>background</span>
        <input type="color" value={world.background} onChange={(e) => setWorld({ background: e.target.value })} />
      </label>
      <label className="row check"><span>pixel art (sharp)</span>
        <input type="checkbox" checked={world.pixelArt} onChange={(e) => setWorld({ pixelArt: e.target.checked })} />
      </label>

      <h3>Images</h3>
      <label className="import"><ImageUp size={16} aria-hidden="true" />Import images
        <input type="file" accept="image/*" multiple hidden disabled={disabled} onChange={(e) => importFiles(e, 'images', setProject)} />
      </label>
      {Object.values(assets.images).map((a) => (
        <div className="asset" key={a.id}>
          <img src={a.src} alt="" className={world.pixelArt ? 'pixel' : ''} />
          <input value={a.name} onChange={(e) => setAsset('images', a.id, { name: e.target.value })} />
          <button title="Delete image" aria-label="Delete image" disabled={disabled}
            onClick={() => window.confirm(`Delete image "${a.name}"?`) && removeAsset('images', a.id)}><X size={14} aria-hidden="true" /></button>
        </div>
      ))}

      <h3>Sounds</h3>
      <p className="hint">Play from scripts with <code>game.sound.play('name')</code></p>
      <label className="import"><Upload size={16} aria-hidden="true" />Import sounds
        <input type="file" accept="audio/*" multiple hidden disabled={disabled} onChange={(e) => importFiles(e, 'sounds', setProject)} />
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
