// Supabase: Google sign-in, the `projects` table and the `project-assets` storage bucket.
// Set up with supabase/SETUP.md. The URL and anon key come from .env.local (never committed):
//   VITE_SUPABASE_URL=https://xxxx.supabase.co
//   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... (or VITE_SUPABASE_ANON_KEY)
// Without them the editor works as before, saving only in this browser.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY
export const cloudConfigured = Boolean(url && anonKey)

export const supabase = cloudConfigured
  ? createClient(url, anonKey, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null

const BUCKET = 'project-assets'
const PAGE = 1000

/**
 * Leaves for Google's sign-in page, which comes back to this site signed in. The address it comes back to must be
 * in Supabase's Redirect URLs (Authentication → URL Configuration): just the origin, e.g. http://localhost:5173,
 * or origin + path when the site is in a sub-folder (e.g. GitHub Pages).
 */
export function signInWithGoogle() {
  const path = window.location.pathname
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: path === '/' ? window.location.origin : window.location.origin + path },
  })
}

export const signOut = () => supabase.auth.signOut()

const check = ({ data, error }) => {
  if (error) throw error
  return data
}

/** The sync engine's view of one user's cloud data (see sync.js for the shape). */
export function supabaseRemote(user) {
  const folder = (projectId) => `${user.id}/${projectId}`
  const files = supabase.storage.from(BUCKET)
  return {
    async list() {
      const rows = []
      for (let from = 0; ; from += PAGE) {
        // Row level security returns only this user's rows.
        const page = check(await supabase.from('projects').select('id, name, updated_ms, deleted').range(from, from + PAGE - 1))
        rows.push(...page)
        if (page.length < PAGE) return rows
      }
    },
    async get(id) {
      return check(await supabase.from('projects').select('*').eq('id', id).maybeSingle())
    },
    async put(row) {
      check(await supabase.from('projects').upsert({ ...row, owner: user.id }))
    },
    async markDeleted(id, ms) {
      const ids = await this.assetIds(id)
      if (ids.length) await this.removeAssets(id, ids)
      // A marker row stays, so other computers know to delete their copy.
      check(await supabase.from('projects').update({ deleted: true, updated_ms: ms, scene: {}, assets: {} }).eq('id', id))
    },
    async assetIds(projectId) {
      const ids = []
      for (let offset = 0; ; offset += PAGE) {
        const page = check(await files.list(folder(projectId), { limit: PAGE, offset }))
        ids.push(...page.map((f) => f.name).filter((name) => !name.startsWith('.'))) // skip the dashboard's placeholder files
        if (page.length < PAGE) return ids
      }
    },
    async upload(projectId, assetId, blob) {
      check(await files.upload(`${folder(projectId)}/${assetId}`, blob, { upsert: true, contentType: blob.type || 'application/octet-stream' }))
    },
    async download(projectId, assetId) {
      return check(await files.download(`${folder(projectId)}/${assetId}`))
    },
    async removeAssets(projectId, ids) {
      check(await files.remove(ids.map((assetId) => `${folder(projectId)}/${assetId}`)))
    },
  }
}
