import { drawSticker, labels, lettering } from './art'
import { bounds, local, type Page, type Board, type Point, type Item } from './model'

type Pen = CanvasRenderingContext2D
const images = new WeakMap<Item, HTMLImageElement>()
export function imageFor(n: Item, refresh: () => void) {
  let img = images.get(n)
  if (!img) {
    img = new Image()
    img.onload = refresh
    img.src = n.src!
    images.set(n, img)
  }
  return img
}
function textLines(c: Pen, n: Item) {
  const lines: string[] = []
  for (const row of n.text!.split('\n')) {
    let line = ''
    for (const char of row) {
      if (line && c.measureText(line + char).width > n.w - 30) {
        lines.push(line)
        line = ''
      }
      line += char
    }
    lines.push(line)
  }
  return lines
}
export function font(n: Item) {
  return '500 ' + n.size + 'px "Microsoft YaHei", "PingFang SC", sans-serif'
}
// Keep emoji sequences and combining marks together in upright columns.
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh') : null
function glyphs(line: string) {
  return segmenter ? Array.from(segmenter.segment(line), (part) => part.segment) : Array.from(line)
}
export function measure(c: Pen, n: Item) {
  c.font = font(n)
  if (n.kind === 'note') {
    const rows = textLines(c, n).length
    n.h = Math.max(n.art ? 184 : 180, rows * n.size * 1.4 + (n.art ? 140 : 36))
  } else if (n.vertical) {
    const columns = n.text!.split('\n')
    n.w = columns.length * n.size * 1.4
    n.h = columns.reduce((count, column) => Math.max(count, glyphs(column).length), 1) * n.size * 1.1
  } else {
    const lines = n.text!.split('\n')
    n.w = lines.reduce((w, line) => Math.max(w, c.measureText(line).width), 1)
    n.h = lines.length * n.size * 1.4
  }
}
function drawNote(c: Pen, n: Item) {
  const { w, h, color } = n
  const zoom = Math.hypot(c.getTransform().a, c.getTransform().b)
  c.save()
  c.fillStyle = color
  c.shadowColor = '#2d354222'
  c.shadowOffsetY = 5 * zoom
  c.shadowBlur = 9 * zoom
  c.beginPath()
  c.roundRect(-w / 2, -h / 2, w, h, 2)
  c.fill()
  c.shadowBlur = 2 * zoom
  c.shadowOffsetY = 1 * zoom
  c.fill()
  c.restore()
  const light = c.createLinearGradient(0, -h / 2, 0, h / 2)
  light.addColorStop(0, '#ffffff07')
  light.addColorStop(0.8, '#ffffff2b')
  light.addColorStop(1, '#ffffff10')
  c.fillStyle = light
  c.fill()
  if (n.art) {
    drawSticker(c, n.art, -55, 18 - h / 2, 110, 100)
    c.save()
    c.translate(-2, -h / 2)
    c.rotate(n.art === 'bulb' ? -0.085 : 0.025)
    c.beginPath()
    c.moveTo(-39, -12)
    c.lineTo(39, -12)
    for (let y = -12; y <= 12; y += 2) c.lineTo(y % 4 ? 37 : 39, y)
    c.lineTo(-39, 12)
    for (let y = 12; y >= -12; y -= 2) c.lineTo(y % 4 ? -37 : -39, y)
    c.fillStyle =
      ({ pencil: '#efd8a895', bulb: '#c6b7e68c', rocket: '#91d5bf8f' } as Record<string, string>)[n.art] ??
      '#ffffff90'
    c.fill()
    c.restore()
  }
  c.fillStyle = '#20232b'
  if (n.art && labels.includes(n.text!)) {
    c.translate(-55, 37)
    lettering(c, n.text!, 26, '#22232c', 7.4)
    return
  }
  c.font = font(n)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const lines = textLines(c, n)
  lines.forEach((line, i) =>
    c.fillText(line, 0, (i - (lines.length - 1) / 2) * n.size * 1.4 + (n.art ? 50 : 0)),
  )
}
function shape(n: Item) {
  const path = new Path2D()
  const x = n.w / 2,
    y = n.h / 2
  if (n.points) {
    const pts = n.points
    const end = pts[pts.length - 1]
    path.moveTo(pts[0].x, pts[0].y)
    if (pts.length === 1) path.lineTo(end.x + 0.01, end.y)
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i],
        b = pts[i + 1]
      path.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2)
    }
    path.lineTo(end.x, end.y)
    if (n.kind === 'arrow') {
      const dx = end.x - pts[0].x,
        dy = end.y - pts[0].y
      const a = Math.atan2(dy, dx)
      const length = Math.min(Math.hypot(dx, dy) * 0.45, n.size * 3 + 10)
      for (const angle of [a - 0.5, a + 0.5]) {
        path.moveTo(end.x, end.y)
        path.lineTo(end.x - length * Math.cos(angle), end.y - length * Math.sin(angle))
      }
    }
  } else if (n.kind === 'rect') path.roundRect(-x, -y, n.w, n.h, 3)
  else if (n.kind === 'ellipse') path.ellipse(0, 0, x, y, 0, 0, 2 * Math.PI)
  else {
    path.moveTo(0, -y)
    if (n.kind === 'diamond') {
      path.lineTo(x, 0)
      path.lineTo(0, y)
      path.lineTo(-x, 0)
    } else {
      path.lineTo(x, y)
      path.lineTo(-x, y)
    }
    path.closePath()
  }
  return path
}
export function hit(c: Pen, page: Page, p: Point, erase = false) {
  for (let i = page.items.length - 1; i >= 0; i--) {
    const n = page.items[i],
      q = local(p, n)
    const pad = (erase ? 9 : 5) / page.zoom / n.scale + n.size / 2
    if (Math.abs(q.x) > n.w / 2 + pad || Math.abs(q.y) > n.h / 2 + pad) continue
    if (['note', 'image', 'sticker', 'text'].includes(n.kind)) return n
    c.save()
    c.resetTransform()
    c.lineWidth = pad * 2
    c.lineCap = 'round'
    const outline = shape(n)
    const inside =
      c.isPointInStroke(outline, q.x, q.y) || (!erase && !n.points && c.isPointInPath(outline, q.x, q.y))
    c.restore()
    if (inside) return n
  }
}
export function paint(c: Pen, n: Item, refresh: () => void) {
  c.save()
  c.translate(n.x, n.y)
  c.rotate(n.angle)
  c.scale(n.scale, n.scale)
  c.lineJoin = c.lineCap = 'round'
  c.fillStyle = c.strokeStyle = n.color
  c.lineWidth = n.size
  const x = -n.w / 2,
    y = -n.h / 2
  switch (n.kind) {
    case 'image': {
      const img = imageFor(n, refresh)
      if (img.naturalWidth) c.drawImage(img, x, y, n.w, n.h)
      break
    }
    case 'note':
      drawNote(c, n)
      break
    case 'text':
      c.font = font(n)
      c.textBaseline = 'middle'
      if (n.vertical) {
        c.textAlign = 'center'
        n.text!.split('\n').forEach((column, i) => {
          const center = n.w / 2 - (i + 0.5) * 1.4 * n.size
          glyphs(column).forEach((char, j) => c.fillText(char, center, y + (j + 0.5) * 1.1 * n.size))
        })
      } else {
        n.text!.split('\n').forEach((s, i) => c.fillText(s, x, y + (i + 0.5) * 1.4 * n.size))
      }
      break
    case 'sticker':
      drawSticker(c, n.art!, x, y, n.w, n.h)
      break
    default:
      c.stroke(shape(n))
  }
  c.restore()
}
export function frame(n: Item, zoom: number) {
  return { x: n.w / 2 + 7 / n.scale / zoom, y: n.h / 2 + 7 / n.scale / zoom }
}
export function selection(c: Pen, n: Item, zoom: number) {
  c.save()
  c.translate(n.x, n.y)
  c.rotate(n.angle)
  c.scale(n.scale, n.scale)
  const { x, y } = frame(n, zoom)
  c.strokeStyle = '#3968ff'
  c.fillStyle = 'white'
  c.lineWidth = 1.6 / n.scale / zoom
  c.strokeRect(-x, -y, x * 2, y * 2)
  for (const a of [-x, x])
    for (const b of [-y, y]) {
      c.beginPath()
      c.arc(a, b, 4.5 / zoom / n.scale, 0, Math.PI * 2)
      c.fill()
      c.stroke()
    }
  c.restore()
}
export function background(c: Pen, page: Page, style: Board['background'], w: number, h: number) {
  c.fillStyle = '#fcfcfd'
  c.fillRect(0, 0, w, h)
  if (style === 'plain') return
  let step = 22 * page.zoom
  while (step < 14) step *= 2
  while (step > 40) step /= 2
  const left = (w / 2 - page.center.x * page.zoom) % step,
    top = (h / 2 - page.center.y * page.zoom) % step
  c.beginPath()
  if (style === 'dots') {
    c.fillStyle = '#d8dbe2'
    for (let x = left; x < w; x += step)
      for (let y = top; y < h; y += step) {
        c.moveTo(x + 1, y)
        c.arc(x, y, 0.92, 0, Math.PI * 2)
      }
    c.fill()
  } else {
    c.strokeStyle = '#e5e8ed'
    for (let x = left; x < w; x += step) {
      c.moveTo(x, 0)
      c.lineTo(x, h)
    }
    for (let y = top; y < h; y += step) {
      c.moveTo(0, y)
      c.lineTo(w, y)
    }
    c.stroke()
  }
}
export async function png(page: Page) {
  const canvas = document.createElement('canvas')
  const box = bounds(page.items)
  const scale = Math.min(2, 8192 / Math.max(box.w + 96, box.h + 96))
  canvas.width = Math.ceil((box.w + 96) * scale)
  canvas.height = Math.ceil((box.h + 96) * scale)
  const c = canvas.getContext('2d')!
  c.fillStyle = 'white'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.translate(canvas.width / 2, canvas.height / 2)
  c.scale(scale, scale)
  c.translate(-box.x, -box.y)
  const nodes = page.items.slice()
  await Promise.all(nodes.filter((n) => n.kind === 'image').map((n) => imageFor(n, () => {}).decode()))
  for (const n of nodes) paint(c, n, () => {})
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject())))
}
