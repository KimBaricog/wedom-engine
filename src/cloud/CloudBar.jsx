import { useState } from 'react'
import { Cloud, CloudCheck, CloudOff, LogOut, RefreshCw, TriangleAlert } from 'lucide-react'
import { signInWithGoogle, signOut, syncNow, useCloud } from './cloud.js'

// The Google "G", drawn inline so no image file is needed.
function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

const STATUS = {
  idle: [Cloud, 'Connected'],
  syncing: [RefreshCw, 'Syncing…'],
  synced: [CloudCheck, 'All projects synced'],
  offline: [CloudOff, 'Offline: changes sync when you are back online'],
  error: [TriangleAlert, 'Sync failed'],
}

/** Account and sync status on the main menu. */
export default function CloudBar() {
  const cloud = useCloud()
  const [error, setError] = useState('')

  if (!cloud.configured) {
    // Only developers see this: the published site simply has no cloud features until keys are added.
    return import.meta.env.DEV
      ? <p className="cloud-bar hint">Cloud sync is off: add Supabase keys to <code>.env.local</code> (see <code>supabase/SETUP.md</code>).</p>
      : null
  }
  if (!cloud.ready) return <p className="cloud-bar hint">Checking your account…</p>

  if (!cloud.user) {
    const signIn = async () => {
      setError('')
      const { error: err } = await signInWithGoogle()
      if (err) setError(err.message)
    }
    return (
      <div className="cloud-bar">
        <button className="google" onClick={signIn}><GoogleMark />Sign in with Google</button>
        <span className="hint">to keep your projects in your account and open them on any computer.</span>
        {error && <p className="error">{error}</p>}
      </div>
    )
  }

  const [Icon, label] = STATUS[cloud.status] ?? STATUS.idle
  return (
    <div className="cloud-bar">
      {cloud.user.avatar
        ? <img className="avatar" src={cloud.user.avatar} alt="" referrerPolicy="no-referrer" />
        : <span className="avatar">{(cloud.user.name || '?')[0].toUpperCase()}</span>}
      <span className="who" title={cloud.user.email}>{cloud.user.name}</span>
      <span className={'sync-status ' + cloud.status} title={cloud.message || label}>
        <Icon size={15} className={cloud.status === 'syncing' ? 'spin' : ''} aria-hidden="true" />
        {label}{cloud.status === 'error' && cloud.message ? `: ${cloud.message}` : ''}
      </span>
      <button onClick={syncNow} disabled={cloud.status === 'syncing'} title="Sync all projects now">
        <RefreshCw size={15} aria-hidden="true" />Sync now
      </button>
      <button onClick={() => signOut()} title="Sign out. Projects in your account are hidden here until you sign in again.">
        <LogOut size={15} aria-hidden="true" />Sign out
      </button>
    </div>
  )
}
