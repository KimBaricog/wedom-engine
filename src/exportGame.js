// Turns a project into one self-contained HTML file: the engine, the game data (objects, images,
// sounds, world settings) and a start screen. It opens in any modern browser, even offline.
import playerCode from 'virtual:wedom-player'

const escapeHTML = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// Keep JSON and code from ending the <script> element early.
const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029) // line/paragraph separators
const safeJSON = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replaceAll(LS, '\\u2028').replaceAll(PS, '\\u2029')
const safeScript = (code) => code.replace(/<\/script/gi, '<\\/script')

export function gameHTML(name, project) {
  const title = escapeHTML(name || 'My game')
  const data = { name, objects: project.objects, assets: project.assets, world: project.world }
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Wedom Engine">
<link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E%3Crect%20width%3D%2232%22%20height%3D%2232%22%20rx%3D%227%22%20fill%3D%22%231b2130%22%2F%3E%3Crect%20x%3D%220.5%22%20y%3D%220.5%22%20width%3D%2231%22%20height%3D%2231%22%20rx%3D%226.5%22%20fill%3D%22none%22%20stroke%3D%22%234c9bf5%22%20stroke-opacity%3D%220.35%22%2F%3E%3Crect%20x%3D%226%22%20y%3D%226%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%2222%22%20y%3D%226%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%226%22%20y%3D%2210%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%2222%22%20y%3D%2210%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%226%22%20y%3D%2214%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%2214%22%20y%3D%2214%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%2222%22%20y%3D%2214%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%226%22%20y%3D%2218%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%2214%22%20y%3D%2218%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%2222%22%20y%3D%2218%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%2210%22%20y%3D%2222%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3Crect%20x%3D%2218%22%20y%3D%2222%22%20width%3D%224%22%20height%3D%224%22%20fill%3D%22%234c9bf5%22%2F%3E%3C%2Fsvg%3E">
<title>${title}</title>
<style>
html, body { margin: 0; height: 100%; overflow: hidden; background: #000; color: #fff; font-family: system-ui, sans-serif; }
#game { position: fixed; inset: 0; touch-action: none; }
#game canvas { display: block; }
#start { position: fixed; inset: 0; display: grid; place-content: center; gap: 16px; text-align: center; background: #000000b3; cursor: pointer; outline: none; }
#start h1 { margin: 0; font-size: clamp(28px, 6vw, 56px); }
#start .play { justify-self: center; padding: 12px 30px; border-radius: 999px; background: #2f9e5b; font-weight: 700; font-size: 18px; }
#start:hover .play, #start:focus-visible .play { background: #36b368; }
#start small { opacity: 0.65; }
#fullscreen { position: fixed; top: 10px; right: 10px; z-index: 2; padding: 6px 12px; border: 1px solid #ffffff44; border-radius: 6px; background: #00000088; color: #fff; font: inherit; cursor: pointer; opacity: 0.4; }
#fullscreen:hover, #fullscreen:focus-visible { opacity: 1; }
#error { position: fixed; left: 10px; bottom: 10px; max-width: 80%; padding: 8px 12px; border-radius: 6px; background: #5a1f22; color: #ffb3b3; font: 13px ui-monospace, monospace; }
</style>
</head>
<body>
<div id="game"></div>
<div id="start" role="button" tabindex="0" aria-label="Play ${title}">
  <h1>${title}</h1>
  <span class="play">▶ Play</span>
  <small>Click to start · Alt+Enter for full screen</small>
</div>
<button id="fullscreen" type="button" title="Full screen (Alt+Enter)">⛶</button>
<div id="error" hidden></div>
<script type="application/json" id="game-data">${safeJSON(data)}</script>
<script>${safeScript(playerCode)}</script>
</body>
</html>
`
}

/** Download the game as "<name>.html". */
export function downloadGame(name, project) {
  const html = gameHTML(name, project)
  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${(name || 'game').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'game'}.html`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return blob.size
}
