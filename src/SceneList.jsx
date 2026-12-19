import { useRef, useState } from 'react'
import {
  ChevronDown, ChevronRight, CornerDownRight, Eye, EyeOff, Folder, FolderOpen, Lock, LockOpen, Pin, Trash,
} from 'lucide-react'

// The Scene list: every object, grouped in folders. Folders only organize this list; the game ignores them
// and the drawing order (Back / Front) stays the order of the objects themselves.
//
// project.folders: [{ id, name }]   object.folder: the id of its folder, or nothing

function Toggle({ on, onClick, disabled, label, onTitle, offTitle, OnIcon, OffIcon }) {
  return (
    <button disabled={disabled} className={on ? 'lock on' : 'lock'} onClick={onClick}
      title={on ? onTitle : offTitle} aria-label={label} aria-pressed={!!on}>
      {on ? <OnIcon size={14} aria-hidden="true" /> : <OffIcon size={14} aria-hidden="true" />}
    </button>
  )
}

export default function SceneList({
  objects, folders, selection, playing, setProject, setSelection, onSelectOne, onToggleSelect, onUpdate, onOpenScript,
}) {
  const [closed, setClosed] = useState(() => new Set()) // folders shown collapsed
  const [renaming, setRenaming] = useState(null) // folder id whose name is being edited
  const [dropTarget, setDropTarget] = useState(undefined) // while dragging: folder id, or null for "no folder"
  const dragging = useRef(null) // ids being dragged
  const mainId = selection.at(-1)
  const known = new Set(folders.map((f) => f.id))
  const folderOf = (o) => (known.has(o.folder) ? o.folder : null)

  const putInFolder = (ids, folder) => setProject((p) => ({
    ...p,
    objects: p.objects.map((o) => (ids.includes(o.id) ? { ...o, folder: folder ?? null } : o)),
  }))
  const setFolders = (fn) => setProject((p) => ({ ...p, folders: fn(p.folders || []) }))
  const renameFolder = (id, name) => setFolders((list) => list.map((f) => (f.id === id ? { ...f, name: name.trim() || f.name } : f)))
  // Removing a folder keeps its objects: they move back to the top level.
  const deleteFolder = (id) => setProject((p) => ({
    ...p,
    folders: (p.folders || []).filter((f) => f.id !== id),
    objects: p.objects.map((o) => (o.folder === id ? { ...o, folder: null } : o)),
  }))
  const setInFolder = (id, changes) => setProject((p) => ({
    ...p,
    objects: p.objects.map((o) => (o.folder === id ? { ...o, ...changes } : o)),
  }))
  const toggleOpen = (id) => setClosed((s) => {
    const next = new Set(s)
    if (!next.delete(id)) next.add(id)
    return next
  })

  // ---- Drag rows onto a folder (or onto a row inside it) to move them there --------------
  const dragStart = (e, o) => {
    dragging.current = selection.includes(o.id) ? selection : [o.id]
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', o.name)
  }
  const dropProps = (folder) => ({
    onDragOver: (e) => {
      if (!dragging.current) return
      e.preventDefault()
      if (dropTarget !== folder) setDropTarget(folder)
    },
    onDrop: (e) => {
      e.preventDefault()
      if (dragging.current) putInFolder(dragging.current, folder)
      dragging.current = null
      setDropTarget(undefined)
      if (folder) setClosed((s) => { const next = new Set(s); next.delete(folder); return next })
    },
  })
  const dragEnd = () => {
    dragging.current = null
    setDropTarget(undefined)
  }

  const row = (o, nested) => (
    <div key={o.id} draggable={!playing} onDragStart={(e) => dragStart(e, o)} onDragEnd={dragEnd} {...dropProps(folderOf(o))}
      className={'item-row' + (o.id === mainId ? ' active' : selection.includes(o.id) ? ' also' : '') + (nested ? ' nested' : '')}>
      <button disabled={playing} className="item"
        onClick={(e) => (e.shiftKey || e.ctrlKey || e.metaKey ? onToggleSelect(o.id) : onSelectOne(o.id))}
        onDoubleClick={() => onOpenScript(o.id)}
        title="Shift or Ctrl+click: select several · Drag onto a folder to move it there · Double-click: edit its script in a tab">
        <i style={{ background: o.color }} />
        {o.parent && objects.some((p) => p.id === o.parent) && <CornerDownRight size={13} className="item-icon" aria-label="attached" />}
        <span className="item-name">{o.name}</span>
        {o.pinned && <Pin size={13} className="item-icon" aria-label="pinned to the screen" />}
        {o.body && o.body !== 'none' && !o.pinned && <em>{o.body}</em>}
      </button>
      <Toggle disabled={playing} on={o.editorHidden} onClick={() => onUpdate(o.id, { editorHidden: !o.editorHidden })}
        label="Hidden in the editor" OnIcon={EyeOff} OffIcon={Eye}
        onTitle="Hidden in the editor only (it still shows in the game). Click to show it here."
        offTitle="Hide in the editor only, to see what is behind it (it still shows in the game)" />
      <Toggle disabled={playing} on={o.locked} onClick={() => onUpdate(o.id, { locked: !o.locked })}
        label="Locked" OnIcon={Lock} OffIcon={LockOpen}
        onTitle="Locked: cannot be picked or moved in the scene. Click to unlock."
        offTitle="Lock (stop it being picked or moved in the scene)" />
    </div>
  )

  const loose = objects.filter((o) => !folderOf(o))
  return (
    <div className="scene-list">
      {folders.map((f) => {
        const items = objects.filter((o) => folderOf(o) === f.id)
        const open = !closed.has(f.id)
        const allHidden = items.length > 0 && items.every((o) => o.editorHidden)
        const allLocked = items.length > 0 && items.every((o) => o.locked)
        const Icon = open ? FolderOpen : Folder
        const Chevron = open ? ChevronDown : ChevronRight
        return (
          <div key={f.id} className={'folder' + (dropTarget === f.id ? ' drop' : '')} {...dropProps(f.id)}>
            <div className="item-row folder-row">
              <button className="chevron" onClick={() => toggleOpen(f.id)} aria-expanded={open}
                title={open ? 'Collapse folder' : 'Expand folder'} aria-label={open ? 'Collapse folder' : 'Expand folder'}>
                <Chevron size={14} aria-hidden="true" />
              </button>
              {renaming === f.id ? (
                <input className="folder-name" autoFocus defaultValue={f.name} aria-label="Folder name"
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={(e) => { renameFolder(f.id, e.currentTarget.value); setRenaming(null) }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') setRenaming(null)
                  }} />
              ) : (
                <button disabled={playing} className="item"
                  title="Click: select everything in it (Shift: add to the selection) · Double-click: rename"
                  onClick={(e) => {
                    const ids = items.map((o) => o.id)
                    setSelection((s) => (e.shiftKey || e.ctrlKey || e.metaKey ? [...new Set([...s, ...ids])] : ids))
                  }}
                  onDoubleClick={() => setRenaming(f.id)}>
                  <Icon size={14} className="item-icon folder-icon" aria-hidden="true" />
                  <span className="item-name">{f.name}</span>
                  <em>{items.length}</em>
                </button>
              )}
              <Toggle disabled={playing || !items.length} on={allHidden} onClick={() => setInFolder(f.id, { editorHidden: !allHidden })}
                label="Folder hidden in the editor" OnIcon={EyeOff} OffIcon={Eye}
                onTitle="Everything in it is hidden in the editor. Click to show it."
                offTitle="Hide everything in it, in the editor only" />
              <Toggle disabled={playing || !items.length} on={allLocked} onClick={() => setInFolder(f.id, { locked: !allLocked })}
                label="Folder locked" OnIcon={Lock} OffIcon={LockOpen}
                onTitle="Everything in it is locked. Click to unlock." offTitle="Lock everything in it" />
              <button disabled={playing} className="lock" onClick={() => deleteFolder(f.id)}
                title="Remove the folder (its objects are kept, outside any folder)" aria-label="Remove folder">
                <Trash size={14} aria-hidden="true" />
              </button>
            </div>
            {open && items.map((o) => row(o, true))}
            {open && !items.length && <p className="hint folder-empty">Empty. Drag objects here.</p>}
          </div>
        )
      })}
      {loose.map((o) => row(o, false))}
      {dropTarget !== undefined && folders.length > 0 && (
        <div className={'drop-out' + (dropTarget === null ? ' drop' : '')} {...dropProps(null)}>Drop here to take out of the folder</div>
      )}
    </div>
  )
}
