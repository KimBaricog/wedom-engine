import { useEffect, useRef, useState } from 'react'
import { Backpack, ChevronDown, Hash, Map as MapIcon, MousePointerClick, PanelTop, Play, RectangleHorizontal, Type } from 'lucide-react'
import { HEIGHT, WIDTH } from './engine/renderer.js'
import { newObject } from './project.js'

// Ready-made screen elements. All are pinned to the screen (HUD), so the camera never moves them.
const centerX = (w) => Math.round((WIDTH - w) / 2)
const UI_ITEMS = [
  {
    key: 'start', label: 'Start screen', hint: 'Title and Start button; the game waits until it is clicked', icon: Play,
    make: () => [
      newObject({
        name: 'Start backdrop', tag: 'menu', pinned: true, locked: true, editorHidden: true, x: 0, y: 0, w: WIDTH, h: HEIGHT, color: '#ffffff',
        background: '#10131a', opacity: 0.85,
      }),
      newObject({
        name: 'Title', tag: 'menu', pinned: true, x: centerX(560), y: 130, w: 560, h: 90, color: '#ffd166',
        text: 'My Game', fontSize: 56, bold: true,
      }),
      newObject({
        name: 'Start button', tag: 'menu', pinned: true, x: centerX(200), y: 290, w: 200, h: 60, color: '#ffffff',
        text: 'Start', fontSize: 26, bold: true, background: '#2fa35a', radius: 12, button: true,
        behaviors: [{ type: 'button', action: 'start game' }],
      }),
    ],
  },
  {
    key: 'text', label: 'Text', hint: 'A line of text on the screen', icon: Type,
    make: () => newObject({ name: 'Text', pinned: true, x: centerX(200), y: 120, w: 200, h: 32, color: '#ffffff', text: 'Hello' }),
  },
  {
    key: 'banner', label: 'Banner', hint: 'A title across the screen', icon: RectangleHorizontal,
    make: () => newObject({
      name: 'Banner', pinned: true, x: centerX(480), y: 40, w: 480, h: 72, color: '#ffd166',
      text: 'Level 1', fontSize: 34, bold: true, background: '#2b3550', border: '#ffd166', borderWidth: 3, radius: 14,
    }),
  },
  {
    key: 'button', label: 'Button', hint: 'Clickable; adds 1 to score until you change its action', icon: MousePointerClick,
    make: () => newObject({
      name: 'Button', pinned: true, x: centerX(180), y: Math.round(HEIGHT / 2 - 26), w: 180, h: 52, color: '#ffffff',
      text: 'Click me', fontSize: 22, bold: true, background: '#3d8bfd', radius: 10, button: true,
      behaviors: [{ type: 'button' }],
    }),
  },
  {
    key: 'score', label: 'Score display', hint: 'Shows game.vars.score as it changes', icon: Hash,
    make: () => newObject({
      name: 'Score display', pinned: true, x: 20, y: 16, w: 220, h: 32, color: '#ffffff',
      text: 'Score: {score}', fontSize: 22, bold: true, align: 'left',
    }),
  },
  {
    key: 'minimap', label: 'Mini map', hint: 'A small map in the corner: tag objects "map" to show them, the player is a dot', icon: MapIcon,
    make: () => newObject({
      name: 'Mini map', pinned: true, x: WIDTH - 216, y: 16, w: 200, h: 130, color: '#ffffff', opacity: 0.9,
      background: '#0d1220', border: '#56607a', borderWidth: 2, radius: 10, minimap: true,
    }),
  },
  {
    key: 'fullmap', label: 'Full map (press M)', hint: 'A big map that opens and closes with M', icon: MapIcon,
    make: () => newObject({
      name: 'Full map', pinned: true, hidden: true, x: centerX(640), y: 60, w: 640, h: 420, color: '#ffffff', opacity: 0.95,
      background: '#0d1220', border: '#8b95a7', borderWidth: 3, radius: 16, minimap: true, mapKey: 'KeyM',
    }),
  },
  {
    key: 'inventory', label: 'Inventory bar', hint: 'Shows the slots of the player\'s inventory (Inventory preset) and the item in hand', icon: Backpack,
    make: () => newObject({
      name: 'Inventory bar', pinned: true, x: centerX(320), y: HEIGHT - 84, w: 320, h: 68, color: '#ffffff', opacity: 0.92,
      background: '#0d1220', border: '#56607a', borderWidth: 2, radius: 12, inventoryBar: true, inventoryOf: 'player', selectColor: '#ffd166',
    }),
  },
  {
    key: 'panel', label: 'Panel', hint: 'A box to put text and buttons on', icon: PanelTop,
    make: () => newObject({
      name: 'Panel', pinned: true, x: centerX(360), y: 140, w: 360, h: 240, color: '#ffffff', opacity: 0.92,
      background: '#20252e', border: '#4c9bf5', borderWidth: 2, radius: 16,
    }),
  },
]

export default function AddUIMenu({ onAdd, disabled }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !box.current?.contains(e.target)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div className="add-menu" ref={box}>
      <button disabled={disabled} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu"
        title="Add text, a banner, a button or other things on the screen">
        <Type size={16} aria-hidden="true" />UI<ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div className="add-menu-list" role="menu">
          {UI_ITEMS.map(({ key, label, hint, icon: Icon, make }) => (
            <button key={key} role="menuitem" onClick={() => { [make()].flat().forEach(onAdd); setOpen(false) }}>
              <Icon size={16} aria-hidden="true" />
              <span>{label}<small>{hint}</small></span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
