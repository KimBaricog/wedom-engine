// Sound for games: built-in retro sound effects (made with the Web Audio API, no files needed)
// plus any sound files imported into the project.

// Each built-in sound is a list of tones. A tone sweeps from `from` Hz to `to` Hz.
// wave 'noise' plays white noise instead (explosions, hits).
export const BUILTIN_SOUNDS = {
  jump: [{ wave: 'square', from: 260, to: 720, dur: 0.16, vol: 0.25 }],
  coin: [
    { wave: 'square', from: 988, to: 988, dur: 0.07, vol: 0.2 },
    { wave: 'square', from: 1319, to: 1319, at: 0.07, dur: 0.22, vol: 0.2 },
  ],
  hit: [
    { wave: 'noise', dur: 0.12, vol: 0.35 },
    { wave: 'sawtooth', from: 220, to: 50, dur: 0.18, vol: 0.25 },
  ],
  shoot: [{ wave: 'square', from: 1000, to: 180, dur: 0.12, vol: 0.18 }],
  swing: [{ wave: 'noise', dur: 0.14, vol: 0.22, lowpass: 2200 }],
  explosion: [{ wave: 'noise', dur: 0.6, vol: 0.5, lowpass: 900 }],
  powerup: [400, 500, 600, 800].map((f, i) => ({ wave: 'square', from: f, to: f, at: i * 0.07, dur: 0.08, vol: 0.18 })),
  blip: [{ wave: 'sine', from: 660, to: 660, dur: 0.06, vol: 0.3 }],
  lose: [523, 415, 330, 262].map((f, i) => ({ wave: 'triangle', from: f, to: f * 0.97, at: i * 0.14, dur: 0.14, vol: 0.35 })),
}

export function createAudio() {
  let ctx = null
  let master = null
  let library = {} // name -> data URL of an imported sound
  const buffers = new Map() // data URL -> Promise<AudioBuffer>
  const live = new Set()
  let music = null

  function context() {
    if (!ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  }

  function load(src) {
    if (!buffers.has(src)) {
      const p = fetch(src)
        .then((r) => r.arrayBuffer())
        .then((data) => context().decodeAudioData(data))
      p.catch(() => buffers.delete(src))
      buffers.set(src, p)
    }
    return buffers.get(src)
  }

  // nodes: every source of one sound; the last one ends it.
  function track(nodes, gain) {
    const handle = {
      stop() {
        for (const n of nodes) {
          try { n.stop() } catch { /* not started or already stopped */ }
        }
      },
      set volume(v) { gain.gain.value = v },
    }
    live.add(handle)
    nodes[nodes.length - 1].onended = () => live.delete(handle)
    return handle
  }

  function playTones(tones, { volume = 1, pitch = 1 } = {}) {
    const c = context()
    const now = c.currentTime
    const out = c.createGain()
    out.gain.value = volume
    out.connect(master)
    const nodes = []
    for (const t of tones) {
      const start = now + (t.at || 0) / pitch
      const end = start + t.dur / pitch
      const env = c.createGain()
      env.gain.setValueAtTime(t.vol, start)
      env.gain.exponentialRampToValueAtTime(0.001, end)
      let src
      if (t.wave === 'noise') {
        const len = Math.ceil(c.sampleRate * t.dur)
        const buf = c.createBuffer(1, len, c.sampleRate)
        const data = buf.getChannelData(0)
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
        src = c.createBufferSource()
        src.buffer = buf
        src.playbackRate.value = pitch
      } else {
        src = c.createOscillator()
        src.type = t.wave
        src.frequency.setValueAtTime(t.from * pitch, start)
        src.frequency.exponentialRampToValueAtTime(Math.max(1, t.to * pitch), end)
      }
      let chain = src
      if (t.lowpass) {
        const f = c.createBiquadFilter()
        f.type = 'lowpass'
        f.frequency.setValueAtTime(t.lowpass, start)
        f.frequency.exponentialRampToValueAtTime(60, end)
        chain.connect(f)
        chain = f
      }
      chain.connect(env).connect(out)
      src.start(start)
      src.stop(end + 0.02)
      nodes.push(src)
    }
    return track(nodes, out)
  }

  function playFile(src, { volume = 1, pitch = 1, loop = false } = {}) {
    const c = context()
    const gain = c.createGain()
    gain.gain.value = volume
    gain.connect(master)
    const node = c.createBufferSource()
    node.loop = loop
    node.playbackRate.value = pitch
    node.connect(gain)
    const handle = track([node], gain)
    let stopped = false
    const stop = handle.stop
    handle.stop = () => { stopped = true; stop() }
    load(src).then((buffer) => {
      if (stopped) return
      node.buffer = buffer
      node.start()
    }, () => {})
    return handle
  }

  const silent = { stop() {}, set volume(v) {} }

  const api = {
    /** Replace the imported sounds: { name: dataURL }. Imported names win over built-in ones. */
    setLibrary(sounds) {
      library = sounds
    },
    names() {
      return [...new Set([...Object.keys(library), ...Object.keys(BUILTIN_SOUNDS)])]
    },
    preload() {
      Object.values(library).forEach(load)
    },
    /** Play a sound by name. Options: volume (0-1), pitch (1 = normal), loop. Returns { stop() }. */
    play(name, options = {}) {
      if (!name) return silent
      try {
        if (library[name]) return playFile(library[name], options)
        if (BUILTIN_SOUNDS[name]) return playTones(BUILTIN_SOUNDS[name], options)
      } catch {
        // Audio may be unavailable (no output device); games keep running without sound.
      }
      return silent
    },
    /** Loop one sound as background music, replacing any music already playing. */
    music(name, options = {}) {
      music?.stop()
      music = name ? api.play(name, { volume: 0.5, ...options, loop: true }) : null
      return music
    },
    stopAll() {
      for (const h of [...live]) h.stop()
      live.clear()
      music = null
    },
    set volume(v) {
      context()
      master.gain.value = v
    },
  }
  return api
}
