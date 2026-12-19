import { dimensions, labels, type Sticker } from './art'

export type Point = { x: number; y: number }
export type Shape = 'rect' | 'ellipse' | 'diamond' | 'triangle' | 'line' | 'arc' | 'arrow'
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
  vertices?: Point[]
  text?: string
  vertical?: boolean
  flipX?: boolean
  flipY?: boolean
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
  const sx = node.flipX ? -1 : 1,
    sy = node.flipY ? -1 : 1
  const x = (p.x - node.x) / node.scale,
    y = (p.y - node.y) / node.scale
  const a = Math.cos(node.angle),
    b = Math.sin(node.angle)
  return { x: sx * (x * a + y * b), y: sy * (y * a - x * b) }
}
export function isEditablePolygon(n: Item): boolean {
  return n.kind === 'rect' || n.kind === 'triangle' || n.kind === 'diamond'
}
export function polygonVertices(n: Item): Point[] {
  if (n.vertices) return n.vertices
  if (n.kind === 'rect')
    return [
      { x: -n.w / 2, y: -n.h / 2 },
      { x: n.w / 2, y: -n.h / 2 },
      { x: n.w / 2, y: n.h / 2 },
      { x: -n.w / 2, y: n.h / 2 },
    ]
  if (n.kind === 'triangle')
    return [
      { x: 0, y: -n.h / 2 },
      { x: n.w / 2, y: n.h / 2 },
      { x: -n.w / 2, y: n.h / 2 },
    ]
  return axisPoints(n)
}
function axisPoints(n: Item): Point[] {
  return [
    { x: 0, y: -n.h / 2 },
    { x: n.w / 2, y: 0 },
    { x: 0, y: n.h / 2 },
    { x: -n.w / 2, y: 0 },
  ]
}
export function controlPoints(n: Item): Point[] {
  if (isEditablePolygon(n)) return polygonVertices(n)
  if (n.kind === 'ellipse') return axisPoints(n)
  if (n.kind === 'arc') return n.points!
  if (
    (n.kind === 'line' || n.kind === 'arrow' || n.kind === 'pen') &&
    n.points &&
    n.points.length >= 2
  )
    return [n.points[0], n.points[n.points.length - 1]]
  return []
}
function shiftCenter(n: Item, dx: number, dy: number) {
  const sx = n.flipX ? -1 : 1,
    sy = n.flipY ? -1 : 1
  const cos = Math.cos(n.angle),
    sin = Math.sin(n.angle)
  const x = sx * dx * n.scale,
    y = sy * dy * n.scale
  n.x += x * cos - y * sin
  n.y += x * sin + y * cos
}
export function rotateItem(n: Item, center: Point, delta: number): Item {
  const dx = n.x - center.x,
    dy = n.y - center.y
  const cos = Math.cos(delta),
    sin = Math.sin(delta)
  return {
    ...n,
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
    angle: n.angle + delta,
  }
}
export function flipItem(n: Item, center: Point, axis: 'x' | 'y'): Item {
  if (axis === 'x')
    return {
      ...n,
      x: center.x - (n.x - center.x),
      angle: -n.angle,
      flipX: !n.flipX,
    }
  return {
    ...n,
    y: center.y - (n.y - center.y),
    angle: -n.angle,
    flipY: !n.flipY,
  }
}
// Work relative to the start so the circle is stable far from the board origin.
export function arcGeometry([start, through, end]: Point[]) {
  const ax = through.x - start.x,
    ay = through.y - start.y
  const bx = end.x - start.x,
    by = end.y - start.y
  const cross = ax * by - ay * bx
  const a2 = ax * ax + ay * ay,
    b2 = bx * bx + by * by
  // Coincident or collinear handles have no unique circle.
  if (Math.abs(cross) <= 1e-7 * Math.max(a2, b2)) return
  const dx = (by * a2 - ay * b2) / (2 * cross)
  const dy = (ax * b2 - bx * a2) / (2 * cross)
  return {
    x: start.x + dx,
    y: start.y + dy,
    radius: Math.hypot(dx, dy),
    startAngle: Math.atan2(-dy, -dx),
    endAngle: Math.atan2(by - dy, bx - dx),
    counterclockwise: cross < 0,
  }
}
function arcBoundsPoints(points: Point[]) {
  const arc = arcGeometry(points)
  if (!arc) return points
  const { x, y, radius } = arc
  const [start, , end] = points
  const extrema = [
    { x: x - radius, y },
    { x: x + radius, y },
    { x, y: y - radius },
    { x, y: y + radius },
  ]
  // The chosen arc lies on the same side of the chord as the through point.
  const onArc = extrema.filter((p) => {
    const cross = (p.x - start.x) * (end.y - start.y) - (p.y - start.y) * (end.x - start.x)
    return (cross < 0) === arc.counterclockwise
  })
  return points.concat(onArc)
}
// Keep the path fixed in world space while moving its local origin to the new center.
export function centerPath(n: Item) {
  const points = n.vertices ?? n.points!
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const p of n.kind === 'arc' ? arcBoundsPoints(points) : points) {
    left = Math.min(left, p.x)
    right = Math.max(right, p.x)
    top = Math.min(top, p.y)
    bottom = Math.max(bottom, p.y)
  }
  const cx = (left + right) / 2,
    cy = (top + bottom) / 2
  n.w = right - left
  n.h = bottom - top
  shiftCenter(n, cx, cy)
  const centered = points.map((p) => ({ x: p.x - cx, y: p.y - cy }))
  if (n.vertices) n.vertices = centered
  else n.points = centered
}
export function moveControlPoint(n: Item, index: number, start: Point, end: Point): Item {
  const from = local(start, n),
    to = local(end, n)
  const dx = to.x - from.x,
    dy = to.y - from.y
  const next = { ...n }
  if (n.kind === 'ellipse') {
    // Moving one axis end shifts the center halfway and leaves the opposite end anchored.
    if (index === 0 || index === 2) {
      if (!dy) return n
      next.h = Math.abs(n.h + (index === 0 ? -dy : dy))
      shiftCenter(next, 0, dy / 2)
    } else {
      if (!dx) return n
      next.w = Math.abs(n.w + (index === 1 ? dx : -dx))
      shiftCenter(next, dx / 2, 0)
    }
    return next
  }
  const polygon = isEditablePolygon(n)
  const points = polygon ? polygonVertices(n).slice() : n.points!.slice()
  const target = polygon || n.kind === 'arc' || index === 0 ? index : points.length - 1
  const point = points[target]
  points[target] = { x: point.x + dx, y: point.y + dy }
  if (polygon) next.vertices = points
  else next.points = points
  centerPath(next)
  return next
}
export function itemBox(n: Item) {
  const cos = Math.abs(Math.cos(n.angle)),
    sin = Math.abs(Math.sin(n.angle))
  return {
    x: n.x,
    y: n.y,
    w: (n.w * cos + n.h * sin) * n.scale,
    h: (n.w * sin + n.h * cos) * n.scale,
  }
}
export function bounds(nodes: Item[], padded = true) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const n of nodes) {
    const box = itemBox(n)
    const margin = n.kind === 'note' ? 17 : n.kind === 'arrow' ? n.size * 4 + 10 : n.size
    const pad = padded ? margin * n.scale : 0
    const x = box.w / 2 + pad,
      y = box.h / 2 + pad
    left = Math.min(left, n.x - x)
    right = Math.max(right, n.x + x)
    top = Math.min(top, n.y - y)
    bottom = Math.max(bottom, n.y + y)
  }
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top }
}
export function selectionBox(nodes: Item[]): Item | undefined {
  if (nodes.length <= 1) return nodes[0]
  const box = bounds(nodes, false)
  return item('rect', box, box.w, box.h)
}

const selectionMarker = 'data-ling-board-selection'
const selectionPattern = new RegExp(
  `<div\\s+${selectionMarker}\\s*=\\s*(["'])([A-Za-z0-9+/]+={0,2})\\1\\s*><\\/div>`,
  'i',
)
const embeddedImage = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function validPoint(p: unknown): p is Point {
  return record(p) && finite(p.x) && finite(p.y)
}
function validItem(n: unknown): n is Item {
  if (
    !record(n) ||
    !finite(n.x) ||
    !finite(n.y) ||
    !finite(n.w) ||
    !finite(n.h) ||
    !finite(n.scale) ||
    !finite(n.angle) ||
    !finite(n.size) ||
    n.w < 0 ||
    n.h < 0 ||
    n.scale <= 0 ||
    n.size <= 0 ||
    typeof n.color !== 'string' ||
    (n.points !== undefined &&
      (!Array.isArray(n.points) || !n.points.length || !n.points.every(validPoint))) ||
    (n.vertices !== undefined &&
      ((n.kind !== 'rect' && n.kind !== 'triangle' && n.kind !== 'diamond') ||
        !Array.isArray(n.vertices) ||
        n.vertices.length !== (n.kind === 'triangle' ? 3 : 4) ||
        !n.vertices.every(validPoint))) ||
    (n.text !== undefined && typeof n.text !== 'string') ||
    (n.vertical !== undefined && typeof n.vertical !== 'boolean') ||
    (n.flipX !== undefined && typeof n.flipX !== 'boolean') ||
    (n.flipY !== undefined && typeof n.flipY !== 'boolean') ||
    (n.src !== undefined && (typeof n.src !== 'string' || !embeddedImage.test(n.src))) ||
    (n.art !== undefined && (typeof n.art !== 'string' || !Object.hasOwn(dimensions, n.art)))
  )
    return false
  switch (n.kind) {
    case 'image':
      return n.src !== undefined
    case 'sticker':
      return n.art !== undefined
    case 'text':
    case 'note':
      return n.text !== undefined
    case 'arc':
      return Array.isArray(n.points) && n.points.length === 3
    case 'pen':
    case 'line':
    case 'arrow':
      return n.points !== undefined
    default:
      return typeof n.kind === 'string' && ['rect', 'ellipse', 'diamond', 'triangle'].includes(n.kind)
  }
}
function encodeBase64(value: string) {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}
export function encodeSelection(items: Item[]): string {
  return `<div ${selectionMarker}="${encodeBase64(JSON.stringify(items))}"></div>`
}
export function decodeSelection(data: string): Item[] | undefined {
  if (typeof data !== 'string') return
  const match = selectionPattern.exec(data)
  if (!match || match[2].length % 4) return
  try {
    const binary = atob(match[2])
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    const items: unknown = JSON.parse(json)
    if (Array.isArray(items) && items.length && items.every(validItem)) return items
  } catch {
    return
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
      !finite(page.zoom) ||
      page.zoom < 0.05 ||
      page.zoom > 8 ||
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
