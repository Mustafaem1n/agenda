import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

// jsdom, ProseMirror'ın ihtiyaç duyduğu Range geometri API'lerini sağlamaz
const emptyRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} }) as unknown as DOMRectList
const zeroRect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect
Range.prototype.getClientRects ??= emptyRects
Range.prototype.getBoundingClientRect ??= zeroRect
document.elementFromPoint ??= () => null
