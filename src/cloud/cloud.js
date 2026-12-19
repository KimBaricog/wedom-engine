// Cloud account and sync status, shared by the menu and the editor.
//   useCloud()          -> { configured, ready, user, status, message, lastSync }
//   status: 'off' (no Supabase keys) | 'signed-out' | 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
//   requestSync(delay)  sync soon (edits ask for one a few seconds after saving, so typing does not flood it)
import { useSyncExternalStore } from 'react'
import { cloudConfigured, signInWithGoogle, signOut, supabase, supabaseRemote } from './supabase.js'
import { syncAll } from './sync.js'

export { cloudConfigured, signInWithGoogle, signOut }

let state = {
  configured: cloudConfigured,
  ready: !cloudConfigured, // false until we know whether someone is signed in
  user: null,
  status: cloudConfigured ? 'signed-out' : 'off',
  message: '',
  lastSync: 0,
}
const listeners = new Set()
const set = (changes) => {
  state = { ...state, ...changes }
  listeners.forEach((listener) => listener())
}
const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const useCloud = () => useSyncExternalStore(subscribe, () => state)

// The project open in the editor is uploaded but never replaced by a download while open.
let openId = null
export const setOpenProject = (id) => { openId = id }

let started = false
/** Call once at startup: picks up the signed-in user (also right after returning from Google). */
export function startCloud() {
  if (!cloudConfigured || started) return
  started = true
  supabase.auth.onAuthStateChange((event, session) => {
    const u = session?.user ?? null
    if (state.ready && u?.id === state.user?.id) return // only a token refresh
    const user = u && {
      id: u.id,
      email: u.email,
      name: u.user_metadata?.full_name || u.user_metadata?.name || u.email,
      avatar: u.user_metadata?.avatar_url || u.user_metadata?.picture || '',
    }
    set({ user, ready: true, status: user ? 'idle' : 'signed-out', message: '' })
    // Back from Google's sign-in page: tidy the one-time code out of the address bar.
    if (user && new URLSearchParams(window.location.search).has('code')) {
      window.history.replaceState(null, '', window.location.pathname)
    }
    if (user) requestSync(0)
  })
  window.addEventListener('online', () => requestSync(0))
  window.addEventListener('offline', () => state.user && set({ status: 'offline', message: '' }))
}

let timer = null
let running = false
let again = false

export function requestSync(delay = 3000) {
  if (!state.user) return
  clearTimeout(timer)
  timer = setTimeout(runSync, delay)
}
export const syncNow = () => requestSync(0)

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
function summary({ uploaded, downloaded, deleted, copies }) {
  const parts = []
  if (uploaded) parts.push(`${plural(uploaded, 'project')} uploaded`)
  if (downloaded) parts.push(`${plural(downloaded, 'project')} downloaded`)
  if (deleted) parts.push(`${plural(deleted, 'project')} removed`)
  if (copies) parts.push(`${plural(copies, 'project')} changed on two computers: both versions kept`)
  return parts.join(' · ')
}

async function runSync() {
  const user = state.user
  if (!user) return
  if (running) {
    again = true // finish this one, then go again
    return
  }
  if (!navigator.onLine) return set({ status: 'offline', message: '' })
  running = true
  set({ status: 'syncing', message: '' })
  try {
    const result = await syncAll(supabaseRemote(user), user.id, { openId })
    if (state.user?.id === user.id) set({ status: 'synced', lastSync: Date.now(), message: summary(result) })
  } catch (err) {
    console.warn('Sync failed', err)
    set({ status: navigator.onLine ? 'error' : 'offline', message: err?.message || String(err) })
  } finally {
    running = false
    if (again) {
      again = false
      requestSync(0)
    }
  }
}
