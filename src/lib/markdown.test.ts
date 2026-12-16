import { linkResolver, noteFileName, plainText, toMarkdown } from './markdown'
import type { Note } from '../db/types'

const r = { note: (id: string) => ({ n1: 'Fikirler' } as Record<string, string>)[id], task: (id: string) => ({ t1: 'Rapor taslağı' } as Record<string, string>)[id] }
const doc = (...content: object[]) => ({ type: 'doc', content })
const p = (...content: object[]) => ({ type: 'paragraph', content })
const t = (text: string, marks?: string[]) => ({ type: 'text', text, ...(marks ? { marks: marks.map((type) => ({ type })) } : {}) })

describe('toMarkdown', () => {
  it('başlık, kalın, italik', () => {
    const md = toMarkdown(doc({ type: 'heading', attrs: { level: 1 }, content: [t('Başlık')] }, p(t('x', ['bold']), t(' y', ['italic']))), r)
    expect(md).toBe('# Başlık\n\n**x** *y*')
  })
  it('madde ve görev listesi', () => {
    const md = toMarkdown(doc(
      { type: 'bulletList', content: [{ type: 'listItem', content: [p(t('a'))] }] },
      { type: 'taskList', content: [
        { type: 'taskItem', attrs: { checked: false }, content: [p(t('süt'))] },
        { type: 'taskItem', attrs: { checked: true }, content: [p(t('yumurta'))] },
      ] },
    ), r)
    expect(md).toBe('- a\n\n- [ ] süt\n- [x] yumurta')
  })
  it('bağlantılar ve silinmiş hedef', () => {
    const md = toMarkdown(doc(p(
      { type: 'noteLink', attrs: { id: 'n1' } }, t(' '), { type: 'taskLink', attrs: { id: 't1' } }, t(' '),
      { type: 'noteLink', attrs: { id: 'zz' } },
    )), r)
    expect(md).toBe('[[Fikirler]] @Rapor taslağı [[(silinmiş)]]')
  })
  it('bilinmeyen düğüm metne düşer', () => {
    expect(toMarkdown(doc({ type: 'blockquote', content: [p(t('alıntı'))] }), r)).toBe('alıntı')
  })
})

describe('noteFileName / plainText', () => {
  it('Türkçe harfleri korur, yasak karakterleri atar', () => {
    expect(noteFileName({ title: 'Şu/ğü: "not"?' } as Note)).toBe('Şuğü-not.md')
  })
  it('plainText satırları birleştirir', () => {
    expect(plainText(doc(p(t('bir')), p(t('iki'))))).toBe('bir\niki')
  })
})

describe('linkResolver', () => {
  it('günlük not bağlantısını görünen başlıkla çözer', () => {
    const daily = { id: 'd', title: '2026-12-16', kind: 'daily', dailyDate: '2026-12-16', pinned: false, tagIds: [], content: null, createdAt: 1, updatedAt: 1 } as Note
    const res = linkResolver([daily], [{ id: 't', title: 'Rapor' }])
    expect(toMarkdown(doc(p({ type: 'noteLink', attrs: { id: 'd' } })), res)).toBe('[[Çarşamba 16 Aralık 2026]]')
    expect(res.task('t')).toBe('Rapor')
    expect(res.note('yok')).toBeUndefined()
  })
})
