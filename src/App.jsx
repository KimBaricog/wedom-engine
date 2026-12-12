import { lazy, Suspense, useCallback, useState } from 'react'
import MainMenu from './MainMenu.jsx'
import Editor from './Editor.jsx'

const Docs = lazy(() => import('./Docs.jsx'))

// Shows the main menu until a project is opened, then the editor for that project.
// The docs open on top of either, so nothing is lost while reading them.
export default function App() {
  const [open, setOpen] = useState(null) // { id, name } of the project being edited
  const [docs, setDocs] = useState(false)
  const showDocs = useCallback(() => setDocs(true), [])
  const hideDocs = useCallback(() => setDocs(false), [])

  return (
    <>
      {open
        ? <Editor key={open.id} projectId={open.id} name={open.name} onExit={() => setOpen(null)} onDocs={showDocs} docsOpen={docs} />
        : <MainMenu onOpen={setOpen} onDocs={showDocs} />}
      {docs && (
        <Suspense fallback={<div className="docs loading">Loading docs…</div>}>
          <Docs onClose={hideDocs} />
        </Suspense>
      )}
    </>
  )
}
