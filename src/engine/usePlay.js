import { useEffect, useState } from 'react'
import { compile, step } from './runtime.js'

const STEP = 1 / 60

export function usePlay(playing, objects, level) {
  const [view, setView] = useState(null)

  useEffect(() => {
    if (!playing) return
    const copy = () =>
      compile({ objects: objects.map((o) => ({ ...o })), width: level.width, height: level.height, score: 0, time: 0 })
    let game = copy()
    let acc = 0
    let last = performance.now()
    let id
    const keys = {}
    const down = (e) => {
      keys[e.code] = true
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    }
    const up = (e) => (keys[e.code] = false)
    const frame = (now) => {
      acc += Math.min((now - last) / 1000, 0.25)
      last = now
      while (acc >= STEP) {
        if (!step(game, keys, STEP)) game = copy()
        acc -= STEP
      }
      setView({ score: game.score, error: game.error, objects: game.objects.map((o) => ({ ...o })) })
      id = requestAnimationFrame(frame)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    id = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      setView(null)
    }
  }, [playing, objects, level])

  return view
}
