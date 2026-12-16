import { createElement } from 'react'
import { Node, NodeViewWrapper, ReactNodeViewRenderer, mergeAttributes, type NodeViewProps } from '@tiptap/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { noteDisplayTitle } from '../../lib/markdown'
import { useUI } from '../../state/ui'

type Kind = 'note' | 'task'

function LinkView({ node, kind }: { node: NodeViewProps['node']; kind: Kind }) {
  const id = String(node.attrs.id)
  // undefined = yükleniyor, null = silinmiş
  const name = useLiveQuery(
    async () => {
      if (kind === 'task') return (await db.tasks.get(id))?.title ?? null
      const n = await db.notes.get(id)
      return n ? noteDisplayTitle(n) : null
    },
    [id, kind],
  )
  const selectNote = useUI((s) => s.selectNote)
  const selectTask = useUI((s) => s.selectTask)
  const setTab = useUI((s) => s.setTab)
  const missing = name === null
  const label = name === undefined ? '…' : missing ? '(silinmiş)' : kind === 'note' ? `[[${name}]]` : `@${name}`
  return createElement(
    NodeViewWrapper,
    { as: 'span', className: `note-link${missing ? ' note-link-missing' : ''}`, 'data-link-kind': kind },
    createElement(
      'a',
      {
        href: '#',
        role: 'link',
        contentEditable: false,
        onClick: (e: { preventDefault(): void }) => {
          e.preventDefault()
          if (missing) return
          if (kind === 'note') {
            selectNote(id)
            setTab('notes')
          } else {
            selectTask(id)
            setTab('tasks')
          }
        },
      },
      label,
    ),
  )
}

const NoteLinkView = (p: NodeViewProps) => createElement(LinkView, { node: p.node, kind: 'note' })
const TaskLinkView = (p: NodeViewProps) => createElement(LinkView, { node: p.node, kind: 'task' })

function linkNode(name: 'noteLink' | 'taskLink', view: (p: NodeViewProps) => ReturnType<typeof createElement>) {
  return Node.create({
    name,
    group: 'inline',
    inline: true,
    atom: true,
    selectable: true,
    addAttributes() {
      return { id: { default: null } }
    },
    parseHTML() {
      return [{ tag: `span[data-${name}]` }]
    },
    renderHTML({ HTMLAttributes }) {
      return ['span', mergeAttributes({ [`data-${name}`]: '' }, HTMLAttributes)]
    },
    addNodeView() {
      return ReactNodeViewRenderer(view)
    },
  })
}

export const NoteLink = linkNode('noteLink', NoteLinkView)
export const TaskLink = linkNode('taskLink', TaskLinkView)
