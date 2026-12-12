import { useEffect, useState } from 'react'

// Sizes of the editor's side and bottom panels, remembered in this browser for every project.
const KEY = 'wedom-layout'
export const PANELS = {
  left: { min: 160, max: 520, size: 230, axis: 'x', sign: 1 },
  right: { min: 240, max: 760, size: 340, axis: 'x', sign: -1 },
  bottom: { min: 60, max: 420, size: 120, axis: 'y', sign: -1 },
}
const defaults = Object.fromEntries(Object.entries(PANELS).map(([k, p]) => [k, { size: p.size, open: true }]))

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    return Object.fromEntries(Object.keys(PANELS).map((k) => [k, { ...defaults[k], ...saved?.[k] }]))
  } catch {
    return defaults
  }
}

export function useLayout() {
  const [layout, setLayout] = useState(load)
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(layout)) } catch { /* not important enough to warn about */ }
  }, [layout])
  const toggle = (name) => setLayout((l) => ({ ...l, [name]: { ...l[name], open: !l[name].open } }))
  const set = (name, changes) => setLayout((l) => ({ ...l, [name]: { ...l[name], ...changes } }))
  // CSS variables the editor grid uses for its column and row sizes.
  const style = Object.fromEntries(Object.keys(PANELS).map((k) => [`--${k}`, layout[k].open ? `${layout[k].size}px` : '0px']))
  return { layout, toggle, set, style }
}
