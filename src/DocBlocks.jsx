// Building blocks of the Docs page: highlighted code with a Copy button, inline code, tables and notes.
import { useMemo, useState } from 'react'
import { classHighlighter, highlightCode } from '@lezer/highlight'
import { parser } from '@lezer/javascript'

export function Code({ children }) {
  const source = children.trim()
  const [copied, setCopied] = useState(false)
  const parts = useMemo(() => {
    const out = []
    highlightCode(source, parser.parse(source), classHighlighter,
      (text, cls) => out.push(cls ? <span key={out.length} className={cls}>{text}</span> : text),
      () => out.push('\n'))
    return out
  }, [source])
  const copy = () => {
    navigator.clipboard?.writeText(source).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    })
  }
  return (
    <div className="doc-code">
      <button onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      <pre>{parts}</pre>
    </div>
  )
}

export const C = ({ children }) => <code className="doc-inline">{children}</code>

export function Table({ head, rows }) {
  return (
    <table className="doc-table">
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>{r.map((cell, j) => <td key={j}>{j === 0 ? <C>{cell}</C> : cell}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

export const Note = ({ children }) => <p className="doc-note">{children}</p>
