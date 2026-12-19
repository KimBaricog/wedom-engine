// Shows a Markdown file from docs/ on the Docs page, so the file and the page never disagree.
// Handles what those files use: ## and ### headings (the # title is left out: the page has its own),
// paragraphs, - and 1. lists, tables, ``` code blocks, > notes, and `code`, **bold**, *italic*, [links](url).
import { useMemo } from 'react'
import { C, Code, Note } from './DocBlocks.jsx'

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)]+\))/g
const STARTS_BLOCK = /^(```|#{1,4}\s|\||>|\s*[-*] |\s*\d+\. )/

function inline(text) {
  const out = []
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const t = m[0], key = out.length
    if (t[0] === '`') out.push(<C key={key}>{t.slice(1, -1)}</C>)
    else if (t.startsWith('**')) out.push(<b key={key}>{inline(t.slice(2, -2))}</b>)
    else if (t[0] === '*') out.push(<i key={key}>{inline(t.slice(1, -1))}</i>)
    else {
      const [, label, href] = t.match(/\[([^\]]+)\]\(([^)]+)\)/)
      out.push(<a key={key} href={href} target="_blank" rel="noreferrer">{label}</a>)
    }
    last = m.index + t.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

function parse(source) {
  const lines = source.replace(/\r/g, '').split('\n')
  const out = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const key = out.length
    if (!line.trim()) { i++; continue }

    if (line.startsWith('```')) {
      const body = []
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) body.push(lines[i])
      i++
      out.push(<Code key={key}>{body.join('\n')}</Code>)
      continue
    }

    const heading = line.match(/^(#{1,4})\s+(.*)/)
    if (heading) {
      i++
      if (heading[1].length === 1) continue
      const Tag = heading[1].length === 2 ? 'h3' : 'h4'
      out.push(<Tag key={key}>{inline(heading[2])}</Tag>)
      continue
    }

    if (line.startsWith('|')) {
      const rows = []
      while (i < lines.length && lines[i].startsWith('|')) rows.push(cells(lines[i++]))
      const [head, , ...body] = rows // the second row is the |---| line
      out.push(
        <table className="doc-table doc-md-table" key={key}>
          <thead><tr>{head.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead>
          <tbody>{body.map((r, n) => <tr key={n}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody>
        </table>,
      )
      continue
    }

    if (/^\s*([-*]|\d+\.) /.test(line)) {
      const ordered = /^\s*\d+\. /.test(line)
      const items = []
      for (; i < lines.length && lines[i].trim(); i++) {
        const item = lines[i].match(/^\s*(?:[-*]|\d+\.) (.*)/)
        if (item) items.push(item[1])
        else items[items.length - 1] += ' ' + lines[i].trim() // an item that goes on to the next line
      }
      const Tag = ordered ? 'ol' : 'ul'
      out.push(<Tag key={key}>{items.map((t, j) => <li key={j}>{inline(t)}</li>)}</Tag>)
      continue
    }

    if (line.startsWith('>')) {
      const body = []
      while (i < lines.length && lines[i].startsWith('>')) body.push(lines[i++].replace(/^>\s?/, ''))
      out.push(<Note key={key}>{inline(body.join(' '))}</Note>)
      continue
    }

    const para = [lines[i++].trim()]
    while (i < lines.length && lines[i].trim() && !STARTS_BLOCK.test(lines[i])) para.push(lines[i++].trim())
    out.push(<p key={key}>{inline(para.join(' '))}</p>)
  }
  return out
}

export default function Markdown({ source }) {
  const blocks = useMemo(() => parse(source), [source])
  return <>{blocks}</>
}
