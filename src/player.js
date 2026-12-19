// The standalone game player that goes inside an exported HTML file.
// It is bundled on its own (see vite.config.js) and reads the game from the page:
//   <script type="application/json" id="game-data">{ name, objects, assets, world }</script>
import { createRenderer, HEIGHT, WIDTH } from './engine/renderer.js'
import { createGame } from './engine/runtime.js'
import { sheetsFor } from './engine/sheets.js'
import { createAudio } from './engine/audio.js'
import { playView, pointerToGame } from './engine/view.js'

const STEP = 1 / 60

async function main() {
  const data = JSON.parse(document.getElementById('game-data').textContent)
  const host = document.getElementById('game')
  const startScreen = document.getElementById('start')
  const errorBox = document.getElementById('error')
  const fullscreenButton = document.getElementById('fullscreen')

  const renderer = await createRenderer({ host, onTextureReady: () => draw() })
  renderer.setWorld(data.world)
  host.appendChild(renderer.canvas)

  const audio = createAudio()
  audio.setLibrary(Object.fromEntries(Object.values(data.assets.sounds).map((s) => [s.name, s.src])))

  let game = null
  let shown = playView(renderer.size(), { x: 0, y: 0 })

  // Before the player clicks: show the scene as built, standing still.
  function draw() {
    shown = playView(renderer.size(), game ? game.camera : { x: 0, y: 0 })
    renderer.draw(game ? game.objects : data.objects, { ...shown, assets: data.assets.images, world: game ? game.world : data.world })
  }
  draw()
  new ResizeObserver(() => draw()).observe(host)

  // ---- Input ----------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.key === 'Enter') {
      e.preventDefault()
      return toggleFullscreen()
    }
    if (!game) return
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    if (!e.repeat) game.hits.add(e.code)
    game.keys.add(e.code)
  })
  window.addEventListener('keyup', (e) => game?.keys.delete(e.code))
  window.addEventListener('blur', () => game?.keys.clear())

  const pointer = (e, extra) => {
    if (!game) return
    const r = host.getBoundingClientRect()
    const p = { x: e.clientX - r.left, y: e.clientY - r.top }
    Object.assign(game.input.mouse, pointerToGame(p, shown.view, shown.screenRect), extra)
  }
  host.addEventListener('pointerdown', (e) => pointer(e, { down: true, clicked: true }))
  host.addEventListener('pointermove', (e) => pointer(e))
  window.addEventListener('pointerup', (e) => pointer(e, { down: false }))
  host.addEventListener('contextmenu', (e) => e.preventDefault())

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else document.documentElement.requestFullscreen?.().catch(() => {})
  }
  fullscreenButton.addEventListener('click', (e) => {
    e.currentTarget.blur()
    toggleFullscreen()
  })

  // ---- Start on the first click (browsers only allow sound after one) -------------------
  function start() {
    startScreen.remove()
    audio.preload()
    game = createGame({ objects: data.objects, world: data.world, screen: { width: WIDTH, height: HEIGHT }, sheets: sheetsFor(data.assets.images) }, audio)
    let last = performance.now(), acc = 0, shownError = ''
    const frame = (now) => {
      acc += Math.min((now - last) / 1000, 0.25)
      last = now
      for (; acc >= STEP; acc -= STEP) game.step(STEP)
      host.style.cursor = game.cursor // a hand over buttons
      draw()
      if (game.error !== shownError) {
        shownError = game.error
        errorBox.textContent = shownError ? `Script error in ${shownError}` : ''
        errorBox.hidden = !shownError
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
  startScreen.addEventListener('click', start, { once: true })
  startScreen.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      startScreen.click()
    }
  })
  startScreen.focus()
}

main().catch((err) => {
  const p = document.createElement('p')
  p.style.cssText = 'color:#fff;font:16px system-ui;padding:24px'
  p.textContent = 'This game could not start: ' + String(err?.message || err)
  document.body.replaceChildren(p)
})
