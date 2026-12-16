import { dimensions, labels, type Sticker } from './art'

export type Point = { x: number; y: number }
export type Shape = 'rect' | 'ellipse' | 'diamond' | 'triangle' | 'line' | 'arrow'
export type Mode = Shape | 'pen' | 'eraser' | 'select' | 'hand' | 'note' | 'text'
export type Item = Point & {
  kind: Shape | 'pen' | 'note' | 'text' | 'image' | 'sticker'
  w: number
  h: number
  angle: number
  scale: number
  color: string
  size: number
  points?: Point[]
  text?: string
  vertical?: boolean
  src?: string
  art?: Sticker
}
export type Page = { items: Item[]; center: Point; zoom: number }
export type Board = { name: string; pages: Page[]; active: number; background: 'dots' | 'grid' | 'plain' }
export const paper = ['#ffed92', '#dbceff', '#b5efd7', '#ffcbd6', '#c2e4ff', '#ffdab5']
export const origin = { x: 0, y: 0 }
export function blank(): Page {
  return { items: [], center: { ...origin }, zoom: 1 }
}
export function item(kind: Item['kind'], p: Point, w: number, h: number, color = '#20232b', size = 3): Item {
  return { kind, x: p.x, y: p.y, w, h, angle: 0, scale: 1, color, size }
}
export function sticker(art: Sticker, p: Point, scale = 1, angle = 0): Item {
  return { ...item('sticker', p, ...dimensions[art]), art, scale, angle }
}
export function initial(): Board {
  const page = blank()
  page.zoom = Math.min(1, (innerWidth - (innerWidth < 800 ? 26 : 150)) / 872, (innerHeight - 170) / 470)
  page.zoom = Math.max(0.2, Math.round(page.zoom * 100) / 100)
  page.items = [
    sticker('sun', { x: -302, y: -153 }, 1.04, -0.16),
    sticker('greeting', { x: 0, y: -134 }, 1, -0.038),
    sticker('plane', { x: 329, y: -148 }, 1.02, -0.08),
    sticker('star', { x: -395, y: -47 }, 0.82, -0.12),
    sticker('star', { x: -363, y: -68 }, 0.41, 0.14),
    sticker('shine', { x: 367, y: 2 }, 0.82, 0.18),
    sticker('loop', { x: -357, y: 169 }, 0.82, 0.19),
    sticker('heart', { x: 374, y: 143 }, 0.83, 0.28),
  ]
  const artwork: Sticker[] = ['pencil', 'bulb', 'rocket']
  for (const [i, art] of artwork.entries()) {
    const note = item('note', { x: (i - 1) * 229, y: [77, 87, 72][i] }, 195, 184, paper[i], 26)
    page.items.push({ ...note, angle: [-0.084, 0.04, -0.064][i], art, text: labels[i] })
  }
  return { name: '我的白板', active: 0, pages: [page], background: 'dots' }
}
export function local(p: Point, node: Item) {
  const x = (p.x - node.x) / node.scale,
    y = (p.y - node.y) / node.scale
  const a = Math.cos(node.angle),
    b = Math.sin(node.angle)
  return { x: x * a + y * b, y: y * a - x * b }
}
export function bounds(nodes: Item[]) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const n of nodes) {
    const a = Math.abs(Math.cos(n.angle)),
      b = Math.abs(Math.sin(n.angle))
    const pad = n.kind === 'note' ? 17 : n.kind === 'arrow' ? n.size * 4 + 10 : n.size
    const x = ((a * n.w + b * n.h) / 2 + pad) * n.scale,
      y = ((a * n.h + b * n.w) / 2 + pad) * n.scale
    left = Math.min(left, n.x - x)
    right = Math.max(right, n.x + x)
    top = Math.min(top, n.y - y)
    bottom = Math.max(bottom, n.y + y)
  }
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top }
}

function validPoint(p: Point) {
  return Number.isFinite(p.x) && Number.isFinite(p.y)
}
function validItem(n: Item) {
  if (
    !validPoint(n) ||
    ![n.w, n.h, n.scale, n.angle, n.size].every(Number.isFinite) ||
    n.w < 0 ||
    n.h < 0 ||
    n.scale <= 0 ||
    n.size <= 0
  )
    return false
  if (typeof n.color !== 'string' || (n.art !== undefined && !Object.hasOwn(dimensions, n.art))) return false
  switch (n.kind) {
    case 'image':
      return typeof n.src === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(n.src)
    case 'sticker':
      return !!n.art
    case 'text':
      return typeof n.text === 'string' && (n.vertical === undefined || typeof n.vertical === 'boolean')
    case 'note':
      return typeof n.text === 'string'
    case 'pen':
    case 'line':
    case 'arrow':
      return Array.isArray(n.points) && n.points.length > 0 && n.points.every(validPoint)
    default:
      return ['rect', 'ellipse', 'diamond', 'triangle'].includes(n.kind)
  }
}
export function parseBoard(data: string): Board {
  const board: Board = JSON.parse(data)
  if (
    !Array.isArray(board.pages) ||
    !Number.isInteger(board.active) ||
    !board.pages[board.active] ||
    typeof board.name !== 'string' ||
    !['dots', 'grid', 'plain'].includes(board.background)
  )
    throw Error()
  for (const page of board.pages) {
    if (
      !validPoint(page.center) ||
      !(page.zoom >= 0.05 && page.zoom <= 8) ||
      !Array.isArray(page.items) ||
      !page.items.every(validItem)
    )
      throw Error()
  }
  return board
}

const connection = new Promise<IDBDatabase>((resolve, reject) => {
  const open = indexedDB.open('ling-board', 1)
  open.onupgradeneeded = () => open.result.createObjectStore('boards')
  open.onsuccess = () => resolve(open.result)
  open.onerror = () => reject(open.error)
})
export async function load(): Promise<Board> {
  const db = await connection
  return new Promise((resolve, reject) => {
    const request = db.transaction('boards').objectStore('boards').get('current')
    request.onsuccess = () => resolve(request.result ?? initial())
    request.onerror = () => reject(request.error)
  })
}
export async function save(board: Board) {
  const db = await connection
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('boards', 'readwrite')
    tx.objectStore('boards').put(board, 'current')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
