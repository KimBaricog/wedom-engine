import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { rolldown } from 'rolldown'
import { fileURLToPath } from 'node:url'

// Bundles src/player.js (the engine plus a small game player) into one script, so the editor can
// put it inside an exported HTML file. Import it as: import playerCode from 'virtual:wedom-player'
function playerBundle() {
  const id = 'virtual:wedom-player'
  const resolved = '\0' + id
  return {
    name: 'wedom-player',
    resolveId: (source) => (source === id ? resolved : null),
    async load(source) {
      if (source !== resolved) return null
      const bundle = await rolldown({
        input: fileURLToPath(new URL('./src/player.js', import.meta.url)),
        platform: 'browser',
        transform: { define: { 'process.env.NODE_ENV': '"production"' } },
      })
      try {
        const { output } = await bundle.generate({ format: 'iife', minify: true, codeSplitting: false })
        const chunk = output.find((o) => o.type === 'chunk')
        // Rebuild when engine files change while the dev server runs.
        for (const file of chunk.moduleIds ?? []) if (!file.startsWith('\0')) this.addWatchFile(file)
        return `export default ${JSON.stringify(chunk.code)}`
      } finally {
        await bundle.close()
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), playerBundle()],
})
