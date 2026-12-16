import type { JSONContent } from '@tiptap/react'
import type { Note } from '../db/types'
import { formatLongTR } from './dates'

export interface LinkResolver {
  note(id: string): string | undefined
  task(id: string): string | undefined
}

const MISSING = '(silinmiş)'

function inline(n: JSONContent, r: LinkResolver): string {
  switch (n.type) {
    case 'text': {
      const raw = n.text ?? ''
      let t = raw.trim()
      if (!t) return raw
      for (const m of n.marks ?? []) {
        if (m.type === 'bold') t = `**${t}**`
        else if (m.type === 'italic') t = `*${t}*`
      }
      return raw.slice(0, raw.length - raw.trimStart().length) + t + raw.slice(raw.trimEnd().length)
    }
    case 'hardBreak':
      return '  \n'
    case 'noteLink':
      return `[[${r.note(String(n.attrs?.id)) ?? MISSING}]]`
    case 'taskLink':
      return `@${r.task(String(n.attrs?.id)) ?? MISSING}`
    default:
      return (n.content ?? []).map((c) => inline(c, r)).join('')
  }
}

function block(n: JSONContent, r: LinkResolver, indent: string): string {
  switch (n.type) {
    case 'paragraph':
      return indent + (n.content ?? []).map((c) => inline(c, r)).join('')
    case 'heading': {
      const level = Math.min(3, Math.max(1, Number(n.attrs?.level ?? 1)))
      return `${'#'.repeat(level)} ${(n.content ?? []).map((c) => inline(c, r)).join('')}`
    }
    case 'bulletList':
    case 'taskList':
      return (n.content ?? []).map((item) => listItem(item, r, indent)).join('\n')
    default:
      return plainBlock(n, r)
  }
}

function listItem(item: JSONContent, r: LinkResolver, indent: string): string {
  const prefix = item.type === 'taskItem' ? (item.attrs?.checked ? '- [x] ' : '- [ ] ') : '- '
  const [first, ...rest] = item.content ?? []
  const head = first ? block(first, r, '').trimStart() : ''
  const tail = rest.map((c) => block(c, r, indent + '  '))
  return [`${indent}${prefix}${head}`, ...tail].join('\n')
}

function plainBlock(n: JSONContent, r: LinkResolver): string {
  if (n.type === 'text' || n.type === 'noteLink' || n.type === 'taskLink' || n.type === 'hardBreak') return inline(n, r)
  return (n.content ?? []).map((c) => plainBlock(c, r)).join('')
}

export function toMarkdown(content: JSONContent | null | undefined, resolve: LinkResolver): string {
  if (!content) return ''
  return (content.content ?? []).map((b) => block(b, resolve, '')).join('\n\n')
}

export function noteDisplayTitle(note: Pick<Note, 'title' | 'kind' | 'dailyDate'>): string {
  return note.kind === 'daily' && note.dailyDate ? formatLongTR(note.dailyDate) : note.title
}

/** Bağlantı başlıklarını uygulamada görünen haliyle çözer (günlük notlar uzun tarih). */
export function linkResolver(
  notes: Pick<Note, 'id' | 'title' | 'kind' | 'dailyDate'>[],
  tasks: { id: string; title: string }[],
): LinkResolver {
  const nm = new Map(notes.map((n) => [n.id, noteDisplayTitle(n)]))
  const tm = new Map(tasks.map((t) => [t.id, t.title]))
  return { note: (id) => nm.get(id), task: (id) => tm.get(id) }
}

export function noteFileName(note: Note): string {
  const slug = noteDisplayTitle(note).replace(/[/\\:*?"<>|]/g, '').trim().replace(/\s+/g, '-')
  return `${slug || 'not'}.md`
}

export function plainText(content: unknown, resolve?: LinkResolver): string {
  const r: LinkResolver = resolve ?? { note: () => '', task: () => '' }
  const walk = (n: JSONContent | undefined): string => {
    if (!n) return ''
    if (n.type === 'text') return n.text ?? ''
    if (n.type === 'noteLink') return r.note(String(n.attrs?.id)) ?? ''
    if (n.type === 'taskLink') return r.task(String(n.attrs?.id)) ?? ''
    if (n.type === 'hardBreak') return ' '
    const kids = (n.content ?? []).map(walk)
    return n.type === 'doc' || n.type === 'bulletList' || n.type === 'taskList' ? kids.join('\n') : kids.join('')
  }
  return walk(content as JSONContent | undefined).trim()
}
