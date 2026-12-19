import './style.css'
import {
  createIcons,
  createElement,
  type IconNode,
  Download,
  Layers,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Plus,
  Minus,
  Scan,
  Undo2,
  Redo2,
  Maximize,
  Minimize,
  Pencil,
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Columns2,
  Square,
  Shapes,
  Diamond,
  Triangle,
  Circle,
  MousePointer2,
  Hand,
  Eraser,
  Type,
  StickyNote,
  Image,
  Smile,
  CloudCheck,
  CloudOff,
  Trash2,
  Copy,
  FolderOpen,
  PenLine,
  Grid2x2,
  Dot,
  FileJson,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  BringToFront,
  SendToBack,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  BoxSelect,
  Check,
  Slash,
  Spline,
} from 'lucide'
import { drawMark, drawSticker, dimensions, type Sticker } from './art'
import {
  item,
  sticker,
  initial,
  origin,
  local,
  bounds,
  itemBox,
  selectionBox,
  rotateItem,
  flipItem,
  controlPoints,
  moveControlPoint,
  centerPath,
  load,
  save,
  blank,
  paper,
  parseBoard,
  encodeSelection,
  decodeSelection,
  type Board,
  type Point,
  type Item,
  type Mode,
  type Shape,
} from './model'
import {
  paint,
  drawSelection,
  drawMarquee,
  rotationHandle,
  inMarquee,
  background,
  hit,
  frame,
  measure,
  png,
} from './render'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = el<HTMLCanvasElement>('board')
const ctx = canvas.getContext('2d')!
const options = el('options'),
  popup = el('popup'),
  tip = el('tooltip')
const editor = el<HTMLTextAreaElement>('editor'),
  dialog = document.querySelector('dialog')!
const picker = el<HTMLInputElement>('picker')
const file = el<HTMLInputElement>('imageFile'),
  boardFile = el<HTMLInputElement>('boardFile')
const colors = ['#22252c', '#3667fa', '#9256f5', '#f44961', '#ff8a36', '#ffca28', '#27be83', '#27bce0']
const colorNames = ['墨黑', '蓝色', '紫色', '红色', '橙色', '黄色', '绿色', '天蓝']
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const screenCenter = () => ({ x: innerWidth / 2, y: innerHeight / 2 })
let board: Board,
  mode: Mode = 'pen',
  selected: Item[] = []
let color = colors[0],
  size = 4,
  paperColor = paper[0],
  textSize = 28,
  space = false
const page = () => board.pages[board.active]
const past: Board[] = [],
  future: Board[] = []
const buttons = new Map<string, HTMLButtonElement>()
let toastTimer = 0,
  tipTimer = 0,
  pendingFrame = 0,
  saveTimer = 0
function say(message: string) {
  const toast = el('toast')
  toast.textContent = message
  toast.hidden = false
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toast.hidden = true), 2150)
}
function icon(node: IconNode) {
  return createElement(node, { 'aria-hidden': 'true' })
}
function button(
  parent: HTMLElement,
  label: string,
  node: IconNode | null,
  action: () => void,
  showText = false,
) {
  const b = document.createElement('button')
  b.ariaLabel = label
  if (node) b.append(icon(node))
  if (showText) b.append(label)
  b.onclick = action
  parent.append(b)
  return b
}
const divider = (parent: HTMLElement) => parent.append(document.createElement('hr'))
function saveIcon(ok: boolean) {
  const b = el('save')
  b.classList.toggle('error', !ok)
  b.ariaLabel = ok ? '已自动保存到本机' : '保存失败，点击重试'
  b.replaceChildren(icon(ok ? CloudCheck : CloudOff))
}
async function persist() {
  clearTimeout(saveTimer)
  saveTimer = 0
  try {
    await save(drag?.before ?? board)
    saveIcon(true)
  } catch {
    saveIcon(false)
    say('本机保存失败，请导出白板文件备份')
  }
}
function scheduleSave() {
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(persist, 180)
}
function viewChanged() {
  el('zoomLevel').textContent = Math.round(page().zoom * 100) + '%'
  draw()
  scheduleSave()
}
function world(p: Point) {
  const { center, zoom } = page()
  return { x: center.x + (p.x - innerWidth / 2) / zoom, y: center.y + (p.y - innerHeight / 2) / zoom }
}
function render() {
  pendingFrame = 0
  const p = page(),
    ratio = devicePixelRatio
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  background(ctx, p, board.background, innerWidth, innerHeight)
  ctx.translate(innerWidth / 2, innerHeight / 2)
  ctx.scale(p.zoom, p.zoom)
  ctx.translate(-p.center.x, -p.center.y)
  for (const n of p.items) paint(ctx, n, draw)
  const rotating = drag?.kind === 'rotate' && selected.length > 1
    ? { ...drag.center, angle: drag.delta }
    : undefined
  drawSelection(ctx, selected, p.zoom, rotating)
  if (drag?.kind === 'marquee') drawMarquee(ctx, drag.start, drag.end, p.zoom)
}
function draw() {
  if (!pendingFrame) pendingFrame = requestAnimationFrame(render)
}
function resize() {
  canvas.width = Math.ceil(innerWidth * devicePixelRatio)
  canvas.height = Math.ceil(innerHeight * devicePixelRatio)
  closeMenu()
  properties()
  draw()
}
function setZoom(zoom: number, focus = screenCenter(), at = world(focus)) {
  const p = page()
  p.zoom = clamp(zoom, 0.05, 8)
  p.center = { x: at.x - (focus.x - innerWidth / 2) / p.zoom, y: at.y - (focus.y - innerHeight / 2) / p.zoom }
  viewChanged()
}
function fit() {
  if (!page().items.length) return setZoom(1, screenCenter(), origin)
  const box = bounds(page().items)
  const margin = innerWidth > 850 ? 190 : 36
  setZoom(Math.min(2, (innerWidth - margin) / box.w, (innerHeight - 200) / box.h), screenCenter(), box)
}
// Snapshots share unchanged objects and image data. Replace items before editing them.
function snapshot(): Board {
  return { ...board, pages: board.pages.map((p) => ({ ...p, items: p.items.slice() })) }
}
function commit(before: Board) {
  past.push(before)
  if (past.length > 100) past.shift()
  future.length = 0
  update()
  persist()
}
function change(action: () => void) {
  const before = snapshot()
  action()
  commit(before)
}
function undo(redo = false) {
  const prev = (redo ? future : past).pop()
  if (!prev) return
  const stack = redo ? past : future
  stack.push(snapshot())
  board = prev
  selected = []
  update()
  persist()
}
// Keep the selection in page order so copying and moving layers preserve stacking.
function replaceSelection(next: Item[]) {
  const replacements = new Map(selected.map((n, i) => [n, next[i]]))
  page().items = page().items.map((n) => replacements.get(n) ?? n)
  selected = next
}
function alter(values: Partial<Item>) {
  if (selected.length !== 1) return
  const next = { ...selected[0], ...values }
  if (next.kind === 'text' || next.kind === 'note') measure(ctx, next)
  change(() => replaceSelection([next]))
}
function add(content: Item | Item[]) {
  const nodes = Array.isArray(content) ? content : [content]
  change(() => {
    page().items = page().items.concat(nodes)
    selected = nodes
    mode = 'select'
  })
}
function unselectedItems() {
  const chosen = new Set(selected)
  return page().items.filter((n) => !chosen.has(n))
}
function remove() {
  if (!selected.length) return
  change(() => {
    page().items = unselectedItems()
    selected = []
  })
}
function shiftItems(nodes: Item[], dx: number, dy: number) {
  return nodes.map((n) => ({ ...n, x: n.x + dx, y: n.y + dy }))
}
function duplicate() {
  const offset = 24 / page().zoom
  if (selected.length) add(shiftItems(selected, offset, offset))
}
function selectAll() {
  selected = page().items.slice()
  mode = 'select'
  update()
}
function reorder(front: boolean) {
  const rest = unselectedItems()
  const next = front ? rest.concat(selected) : selected.concat(rest)
  if (next.some((n, i) => n !== page().items[i])) change(() => (page().items = next))
}
const rotationStep = Math.PI / 12
function transformSelection(transform: (n: Item, center: Point) => Item) {
  const center = selectionBox(selected)!
  change(() => replaceSelection(selected.map((n) => transform(n, center))))
}
function transformControls() {
  const rotate = () => transformSelection((n, center) => rotateItem(n, center, rotationStep))
  const horizontal = () => transformSelection((n, center) => flipItem(n, center, 'x'))
  const vertical = () => transformSelection((n, center) => flipItem(n, center, 'y'))
  if (innerWidth <= 850 || innerHeight <= 580) {
    const control = button(options, '旋转与翻转', RotateCw, () =>
      menu(control, () => {
        entry('顺时针旋转 15°', RotateCw, rotate)
        entry('水平翻转', FlipHorizontal2, horizontal)
        entry('垂直翻转', FlipVertical2, vertical)
      }),
    )
    control.className = 'more'
    return
  }
  button(options, '旋转', RotateCw, rotate)
  button(options, '水平翻转', FlipHorizontal2, horizontal)
  button(options, '垂直翻转', FlipVertical2, vertical)
}
function arrange(axis: 'x' | 'y', edge: -1 | 0 | 1 | 'distribute') {
  const group = selectionBox(selected)!
  const size = axis === 'x' ? 'w' : 'h'
  const next = selected.map((n) => ({ ...n }))
  const boxes = next.map((n) => ({ n, extent: itemBox(n)[size] }))
  if (edge === 'distribute') {
    boxes.sort((a, b) => a.n[axis] - b.n[axis])
    const first = boxes[0],
      last = boxes.at(-1)!
    const start = first.n[axis] - first.extent / 2
    const end = last.n[axis] + last.extent / 2
    const total = boxes.reduce((sum, box) => sum + box.extent, 0)
    const gap = (end - start - total) / (boxes.length - 1)
    let cursor = start + first.extent + gap
    for (const { n, extent } of boxes.slice(1, -1)) {
      n[axis] = cursor + extent / 2
      cursor += extent + gap
    }
  } else {
    for (const { n, extent } of boxes) n[axis] = group[axis] + edge * (group[size] - extent) / 2
  }
  if (next.some((n, i) => n[axis] !== selected[i][axis])) change(() => replaceSelection(next))
}
function arrangeMenu() {
  entry('左对齐', AlignStartVertical, () => arrange('x', -1))
  entry('水平居中', AlignCenterVertical, () => arrange('x', 0))
  entry('右对齐', AlignEndVertical, () => arrange('x', 1))
  divider(popup)
  entry('顶端对齐', AlignStartHorizontal, () => arrange('y', -1))
  entry('垂直居中', AlignCenterHorizontal, () => arrange('y', 0))
  entry('底端对齐', AlignEndHorizontal, () => arrange('y', 1))
  if (selected.length >= 3) {
    divider(popup)
    entry('水平等间距', AlignHorizontalSpaceBetween, () => arrange('x', 'distribute'))
    entry('垂直等间距', AlignVerticalSpaceBetween, () => arrange('y', 'distribute'))
  }
}
function update() {
  el('name').textContent = board.name
  document.title = board.name + ' · 灵感白板'
  el<HTMLButtonElement>('undo').disabled = !past.length
  el<HTMLButtonElement>('redo').disabled = !future.length
  el('zoomLevel').textContent = Math.round(page().zoom * 100) + '%'
  el('pageList').querySelector('span')!.textContent = '第 ' + (board.active + 1) + ' 页'
  for (const [key, b] of buttons) {
    const active = key === mode || (key === 'shapes' && shapes.some((s) => s[0] === mode))
    b.classList.toggle('active', active)
    b.ariaPressed = String(active)
  }
  canvas.style.cursor =
    space || mode === 'hand' ? 'grab' : mode === 'select' ? 'default' : mode === 'text' ? 'text' : 'crosshair'
  properties()
  draw()
}
function use(tool: Mode) {
  mode = tool
  selected = []
  closeMenu()
  update()
}
const directions = [
  { label: '横排', short: '横排', icon: ArrowRight, angle: 0, vertical: false },
  { label: '竖排 · 文字直立', short: '竖排', icon: Columns2, angle: 0, vertical: true },
  { label: '从下往上', short: '向上', icon: ArrowUp, angle: -Math.PI / 2, vertical: false },
  { label: '从上往下', short: '向下', icon: ArrowDown, angle: Math.PI / 2, vertical: false },
]
let textDirection = directions[0]
function directionControl(single?: Item) {
  const current = single
    ? directions.find((d) => d.vertical === !!single.vertical && Math.cos(single.angle - d.angle) > 0.99999)
    : textDirection
  const control = button(options, '文字方向', null, () =>
    menu(control, () => {
      for (const direction of directions) {
        entry(
          direction.label,
          direction.icon,
          () => {
            if (single) alter({ angle: direction.angle, vertical: direction.vertical })
            else {
              textDirection = direction
              properties()
            }
          },
          current === direction,
        )
      }
    }),
  )
  control.id = 'direction'
  control.append(current?.short ?? '方向', icon(ChevronDown))
}
function properties() {
  options.replaceChildren()
  const single = selected.length === 1 ? selected[0] : undefined
  const kind = single?.kind ?? mode
  const note = kind === 'note'
  const editable = !['image', 'sticker', 'select', 'eraser', 'hand'].includes(kind)
  if (editable) {
    const palette = note ? paper : colors
    const current = single?.color ?? (note ? paperColor : color)
    const apply = (value: string) => {
      if (single) return alter({ color: value })
      if (note) paperColor = value
      else color = value
      properties()
    }
    for (const [i, value] of [...palette, ''].entries()) {
      const b = button(
        options,
        value ? (note ? '便签颜色 ' + (i + 1) : colorNames[i]) : '自定义颜色',
        null,
        () => {
          if (value) return apply(value)
          picker.value = current
          picker.onchange = () => apply(picker.value)
          picker.click()
        },
      )
      const match = value === current || (!value && !palette.includes(current))
      b.className = 'swatch' + (match ? ' active' : '')
      b.style.setProperty('--color', current)
      const dot = document.createElement('i')
      if (value || match) dot.style.background = value || current
      else dot.className = 'rainbow'
      b.append(dot)
    }
    if (!note && (!single || innerWidth > 850)) {
      divider(options)
      const text = kind === 'text'
      const weight = single?.size ?? (text ? textSize : size)
      for (const [i, value] of (text ? [18, 28, 42] : [2, 4, 8]).entries()) {
        const b = button(options, (text ? '字号 ' : '笔画 ') + value, null, () => {
          if (single) return alter({ size: value })
          if (text) textSize = value
          else size = value
          properties()
        })
        b.className = 'weight' + (weight === value ? ' active' : '')
        const dot = document.createElement('i')
        dot.style.width = dot.style.height = 5 + i * 4 + 'px'
        b.append(dot)
      }
    }
  }
  if ((single && editable) || kind === 'text') divider(options)
  if (kind === 'text') directionControl(single)
  if (selected.length > 1) {
    const count = document.createElement('span')
    count.className = 'selection-count'
    count.textContent = '已选 ' + selected.length + ' 项'
    options.append(count)
    divider(options)
    const align = button(options, '对齐与分布', AlignStartVertical, () => menu(align, arrangeMenu))
  }
  if (selected.length) {
    if (single && (note || kind === 'text')) button(options, '编辑文字', PenLine, () => edit(single))
    transformControls()
    if (innerWidth > 850 || !editable) {
      button(options, '置于顶层', BringToFront, () => reorder(true))
      button(options, '置于底层', SendToBack, () => reorder(false))
    }
    button(options, '创建副本', Copy, duplicate)
    button(options, '删除', Trash2, remove).className = 'danger'
  }
}
let anchor: HTMLElement | undefined
function closeMenu() {
  popup.hidden = true
  anchor = undefined
}
function menu(target: HTMLElement, fill: () => void) {
  if (anchor === target) return closeMenu()
  anchor = target
  popup.replaceChildren()
  fill()
  popup.hidden = false
  const r = target.getBoundingClientRect()
  const side = target.parentElement === el('tools') && r.left < 90 && r.bottom < innerHeight - 90
  const x = side ? r.right + 18 : r.left > innerWidth / 2 ? r.right - popup.offsetWidth : r.left
  const y = side ? r.top : r.top > innerHeight / 2 ? r.top - popup.offsetHeight - 12 : r.bottom + 12
  popup.style.left = clamp(x, 8, innerWidth - popup.offsetWidth - 8) + 'px'
  popup.style.top = clamp(y, 8, innerHeight - popup.offsetHeight - 8) + 'px'
}
function entry(label: string, node: IconNode, action: () => void, active = false) {
  const b = button(
    popup,
    label,
    node,
    () => {
      closeMenu()
      action()
    },
    true,
  )
  b.classList.toggle('active', active)
  return b
}
function ask(title: string, message: string, ok: string, action: (value: string) => void, rename = false) {
  const input = el<HTMLInputElement>('rename')
  dialog.querySelector('h2')!.textContent = title
  el('message').textContent = message
  input.hidden = !rename
  input.value = board.name
  const cancel = dialog.querySelector<HTMLButtonElement>('button')!
  cancel.hidden = ok === '知道了'
  cancel.onclick = () => dialog.close('cancel')
  dialog.querySelector('.primary')!.textContent = ok
  dialog.returnValue = 'cancel'
  dialog.onclose = () => {
    if (dialog.returnValue === 'ok') action(input.value.trim())
  }
  dialog.showModal()
  if (rename) input.select()
}
function help() {
  ask(
    '快捷键与帮助',
    [
      'V  选择　 H  抓手　 P  画笔　 E  橡皮擦',
      'R  矩形　 O  椭圆　 A  箭头　 L  直线',
      'C  弧线　 T  文字　 N  便签　 Delete  删除',
      '',
      '按住空格拖动画布，滚轮或双指缩放。',
      '从空白处拖动框选，按住 Shift 点选可增减选项。拖动外框四角可等比缩放。',
      '拖动选框上方的圆形箭头可自由旋转，按住 Shift 可吸附到 15° 的倍数。选中后可在工具栏水平或垂直翻转。',
      '拖动蓝色圆点可调整矩形、三角形和菱形的顶点，改变椭圆的宽高，或移动直线、箭头和画笔笔迹的端点。',
      '画弧线时拖出起点和终点，再拖动弧上的蓝点调整弯曲方向和弧度。三个点都可单独移动。',
      '方向键微移，按住 Shift 每次移动 10 像素。',
      '双击编辑文字和便签，Enter 完成，Shift + Enter 换行。可直接粘贴文字或图片。',
      '',
      'Ctrl + A 全选　 Ctrl + D 创建副本',
      'Ctrl + C 复制　 Ctrl + X 剪切　 Ctrl + V 粘贴',
      'Ctrl + Z 撤销　 Ctrl + Shift + Z 重做',
      'Ctrl + S 导出白板文件　 Mac 请使用 ⌘ 键',
    ].join('\n'),
    '知道了',
    () => {},
  )
}
function newPage() {
  change(() => {
    board.active = board.pages.push(blank()) - 1
    selected = []
    mode = 'pen'
  })
}
function pages() {
  board.pages.forEach((_, i) => {
    const row = document.createElement('div')
    row.className = 'row'
    popup.append(row)
    button(
      row,
      '第 ' + (i + 1) + ' 页',
      board.active === i ? Check : Layers,
      () => {
        closeMenu()
        board.active = i
        selected = []
        update()
        persist()
      },
      true,
    ).classList.toggle('active', board.active === i)
    if (board.pages.length > 1)
      button(row, '删除第 ' + (i + 1) + ' 页', Trash2, () => {
        closeMenu()
        ask('删除第 ' + (i + 1) + ' 页？', '这一页的所有内容将一起删除。', '删除', () =>
          change(() => {
            board.pages.splice(i, 1)
            if (board.active > i || board.active === board.pages.length) board.active--
            selected = []
          }),
        )
      })
  })
  divider(popup)
  entry('新建空白页', Plus, newPage)
}
function files() {
  entry('重命名白板', PenLine, () =>
    ask(
      '重命名白板',
      '',
      '确定',
      (name) => {
        if (name) change(() => (board.name = name))
      },
      true,
    ),
  )
  entry('导入白板文件', FolderOpen, () => boardFile.click())
  entry('新建空白页', Plus, newPage)
  entry('全选本页', BoxSelect, selectAll)
  divider(popup)
  for (const [value, label, node] of [
    ['dots', '点阵背景', Dot],
    ['grid', '方格背景', Grid2x2],
    ['plain', '纯白背景', Square],
  ] as const) {
    entry(label, node, () => change(() => (board.background = value)), board.background === value)
  }
  divider(popup)
  entry('快捷键与帮助', CircleHelp, help)
  entry('清空本页', Trash2, () =>
    ask('清空本页？', '可以使用撤销恢复本页内容。', '清空', () =>
      change(() => {
        board.pages[board.active] = blank()
        selected = []
      }),
    ),
  ).classList.add('danger')
}
function download(blob: Blob, suffix: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = board.name + suffix
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function exportBoard() {
  download(new Blob([JSON.stringify(board)], { type: 'application/json' }), '.json')
}
async function exportImage(items: Item[], suffix: string) {
  if (!items.length) return say('当前页为空')
  try {
    download(await png({ ...page(), items }), suffix + '.png')
  } catch {
    say('图片导出失败')
  }
}
function exportsMenu() {
  entry('当前页图片 PNG', Image, () => exportImage(page().items, '-第' + (board.active + 1) + '页'))
  if (selected.length) entry('选中内容 PNG', BoxSelect, () => exportImage(selected, '-选区'))
  entry('全部页面 JSON', FileJson, exportBoard)
}
boardFile.onchange = async () => {
  const f = boardFile.files?.[0]
  if (!f) return
  boardFile.value = ''
  try {
    const imported = parseBoard(await f.text())
    ask('打开白板文件？', '将用「' + imported.name + '」替换当前白板，可通过撤销恢复。', '打开', () =>
      change(() => {
        board = imported
        selected = []
      }),
    )
  } catch {
    say('无法读取此白板文件')
  }
}
async function insertImage(f: File, pos = page().center) {
  const url = URL.createObjectURL(f)
  const current = page()
  try {
    const img = document.createElement('img')
    img.src = url
    await img.decode()
    const buffer = document.createElement('canvas')
    const scale = Math.min(1, 2560 / Math.max(img.width, img.height))
    buffer.width = Math.max(1, Math.round(img.width * scale))
    buffer.height = Math.max(1, Math.round(img.height * scale))
    buffer.getContext('2d')!.drawImage(img, 0, 0, buffer.width, buffer.height)
    if (page() !== current) return
    const ratio =
      Math.min(1, (innerWidth * 0.55) / buffer.width, (innerHeight * 0.55) / buffer.height) / page().zoom
    add({
      ...item('image', pos, buffer.width * ratio, buffer.height * ratio),
      src: buffer.toDataURL('image/webp', 0.93),
    })
  } catch {
    say('图片读取失败，请选择其他图片')
  } finally {
    URL.revokeObjectURL(url)
  }
}
file.onchange = () => {
  if (file.files?.[0]) insertImage(file.files[0])
  file.value = ''
}
canvas.ondragover = (e) => e.preventDefault()
canvas.ondrop = (e) => {
  e.preventDefault()
  const f = e.dataTransfer?.files[0]
  if (f) insertImage(f, world(e))
}
function copyItems(e: ClipboardEvent) {
  if (!board || !editor.hidden || dialog.open || drag || !selected.length || !e.clipboardData) return
  const text = selected.map((n) => n.text).filter(Boolean).join('\n')
  e.clipboardData.setData('text/plain', text || '灵感白板选区')
  e.clipboardData.setData('text/html', encodeSelection(selected))
  e.preventDefault()
  closeMenu()
  if (e.type === 'cut') remove()
}
document.addEventListener('copy', copyItems)
document.addEventListener('cut', copyItems)
function pasteItems(nodes: Item[]) {
  const { center, zoom, items } = page()
  const box = selectionBox(nodes)!
  const visible =
    Math.abs(box.x - center.x) * zoom < innerWidth / 2 - 48 &&
    Math.abs(box.y - center.y) * zoom < innerHeight / 2 - 48
  const dx = visible ? 0 : center.x - box.x
  const dy = visible ? 0 : center.y - box.y
  const position = (x: number, y: number) => Math.round(x * zoom) + ',' + Math.round(y * zoom)
  const occupied = new Set(items.map((n) => position(n.x, n.y)))
  let offset = 0
  while (occupied.has(position(nodes[0].x + dx + offset, nodes[0].y + dy + offset))) {
    offset += 24 / zoom
    if (offset * zoom >= Math.min(innerWidth, innerHeight) / 2) {
      offset = 0
      break
    }
  }
  add(shiftItems(nodes, dx + offset, dy + offset))
}
document.addEventListener('paste', (e) => {
  const data = e.clipboardData
  if (!board || !editor.hidden || dialog.open || drag || !data) return
  const nodes = decodeSelection(data.getData('text/html'))
  const image = Array.from(data.files).find((f) => f.type.startsWith('image/'))
  const text = data.getData('text/plain').replace(/\r\n?/g, '\n').trim()
  if (!nodes?.length && !image && !text) return
  e.preventDefault()
  closeMenu()
  if (nodes?.length) return pasteItems(nodes)
  if (image) return insertImage(image)
  const n = item('text', page().center, 0, 0, color, textSize)
  n.text = text
  n.vertical = textDirection.vertical
  n.angle = textDirection.angle
  measure(ctx, n)
  pasteItems([n])
})
const shapes: [Shape, string, IconNode][] = [
  ['rect', '矩形  R', Square],
  ['ellipse', '椭圆  O', Circle],
  ['triangle', '三角形', Triangle],
  ['diamond', '菱形', Diamond],
  ['line', '直线  L', Slash],
  ['arc', '弧线  C', Spline],
]
function shapeMenu() {
  for (const [shape, name, node] of shapes) entry(name, node, () => use(shape), shape === mode)
}
function stamps() {
  const grid = document.createElement('div')
  grid.className = 'stamps'
  popup.append(grid)
  const names = ['太阳', '纸飞机', '铅笔', '灯泡', '火箭', '爱心', '星星', '弯箭头', '光芒', '你好，白板！']
  for (const [i, key] of (Object.keys(dimensions) as Sticker[]).entries()) {
    const b = button(grid, names[i], null, () => {
      closeMenu()
      add(sticker(key, page().center, 1 / page().zoom))
    })
    const stamp = document.createElement('canvas')
    stamp.width = stamp.height = 120
    const [w, h] = dimensions[key],
      ratio = 110 / Math.max(w, h)
    drawSticker(
      stamp.getContext('2d')!,
      key,
      (120 - w * ratio) / 2,
      (120 - h * ratio) / 2,
      w * ratio,
      h * ratio,
    )
    b.append(stamp)
  }
}
function setup() {
  createIcons({ icons: { Download, Layers, ChevronUp, ChevronDown, Plus, CircleHelp } })
  drawMark(el('mark'))
  const tools = el('tools'),
    history = el('history'),
    zoom = el('zoom')
  function tool(name: Mode | 'image' | 'shapes' | 'stickers', label: string, node: IconNode) {
    const b = button(tools, label, node, () => {
      if (name === 'shapes') return menu(b, shapeMenu)
      if (name === 'stickers') return menu(b, stamps)
      if (name === 'image') return file.click()
      use(name)
    })
    if (name === 'shapes') b.className = 'more'
    buttons.set(name, b)
  }
  tool('select', '选择  V', MousePointer2)
  tool('hand', '抓手  H', Hand)
  divider(tools)
  tool('pen', '画笔  P', Pencil)
  tool('eraser', '橡皮擦  E', Eraser)
  tool('shapes', '形状', Shapes)
  tool('arrow', '箭头  A', ArrowUpRight)
  tool('text', '文字  T', Type)
  tool('note', '便签  N', StickyNote)
  tool('image', '插入图片', Image)
  divider(tools)
  tool('stickers', '贴纸', Smile)
  button(history, '撤销  Ctrl Z', Undo2, () => undo()).id = 'undo'
  button(history, '重做  Ctrl Shift Z', Redo2, () => undo(true)).id = 'redo'
  divider(history)
  const fullscreen = button(history, '全屏', Maximize, async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      say('当前浏览器不支持全屏')
    }
  })
  fullscreen.id = 'fullscreen'
  document.onfullscreenchange = () => {
    fullscreen.replaceChildren(icon(document.fullscreenElement ? Minimize : Maximize))
    fullscreen.ariaLabel = document.fullscreenElement ? '退出全屏' : '全屏'
  }
  button(zoom, '缩小', Minus, () => setZoom(page().zoom / 1.2))
  button(zoom, '恢复 100%', null, () => setZoom(1)).id = 'zoomLevel'
  button(zoom, '放大', Plus, () => setZoom(page().zoom * 1.2))
  divider(zoom)
  button(zoom, '适应内容', Scan, fit)
  el('help').onclick = help
  el('files').onclick = () => menu(el('files'), files)
  el('export').onclick = () => menu(el('export'), exportsMenu)
  el('pageList').onclick = () => menu(el('pageList'), pages)
  el('addPage').onclick = newPage
  el('save').onclick = async () => {
    await persist()
    if (!el('save').classList.contains('error')) say('已保存到本机浏览器')
  }
}
function hideTip() {
  clearTimeout(tipTimer)
  tip.hidden = true
}
document.addEventListener('pointerover', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b?.ariaLabel || b.textContent || e.pointerType !== 'mouse' || !popup.hidden) return
  hideTip()
  tipTimer = window.setTimeout(() => {
    const rect = b.getBoundingClientRect()
    tip.textContent = b.ariaLabel
    tip.hidden = false
    const side = b.parentElement === el('tools') && innerWidth > 850 && innerHeight > 580
    const x = side ? rect.right + 18 : rect.left + (rect.width - tip.offsetWidth) / 2
    tip.style.left = clamp(x, 8, innerWidth - tip.offsetWidth - 8) + 'px'
    tip.style.top = (side ? rect.top + 5 : rect.top < 80 ? rect.bottom + 14 : rect.top - 44) + 'px'
  }, 430)
})
document.addEventListener('pointerout', hideTip)
document.addEventListener(
  'pointerdown',
  (e) => {
    hideTip()
    const target = e.target as HTMLElement
    if (anchor && !popup.contains(target) && !anchor.contains(target)) {
      closeMenu()
      if (target === canvas) e.stopPropagation()
    }
  },
  true,
)
function edit(n: Item, fresh = false) {
  const p = page(),
    note = n.kind === 'note'
  if (fresh && !note) {
    n.angle = textDirection.angle
    n.vertical = textDirection.vertical
  }
  editor.value = n.text ?? ''
  editor.placeholder = note ? '写下你的想法' : '输入文字'
  editor.hidden = false
  const fontSize = clamp(n.size * p.zoom * n.scale, 16, 60)
  editor.style.fontSize = fontSize + 'px'
  editor.style.background = note ? n.color : '#ffffff'
  editor.style.color = note ? '#20232b' : n.color
  const sideways = !note && Math.abs(Math.cos(n.angle)) < 0.001
  const upright = !!n.vertical
  const length = Math.max(220, (upright ? n.h : n.w) * p.zoom * n.scale + 36)
  const thickness = Math.min(200, Math.max(96, fontSize * 3))
  const width = Math.min(innerWidth - 24, upright || sideways ? thickness : length)
  const height = Math.min(innerHeight - 24, upright || sideways ? length : thickness)
  const x = innerWidth / 2 + (n.x - p.center.x) * p.zoom
  const y = innerHeight / 2 + (n.y - p.center.y) * p.zoom
  editor.style.writingMode = upright ? 'vertical-rl' : 'horizontal-tb'
  editor.style.transform = sideways ? 'rotate(' + n.angle + 'rad)' : ''
  editor.style.width = (sideways ? height : width) + 'px'
  editor.style.height = (sideways ? width : height) + 'px'
  const left = clamp(fresh && !note ? x - 10 : x - width / 2, 12, innerWidth - width - 12)
  const top = clamp(fresh ? y - 10 : y - height / 2, 12, innerHeight - height - 12)
  editor.style.left = left + (width - editor.offsetWidth) / 2 + 'px'
  editor.style.top = top + (height - editor.offsetHeight) / 2 + 'px'
  let cancel = false
  editor.onkeydown = (e) => {
    if (e.isComposing) return
    if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
      e.preventDefault()
      e.stopPropagation()
      cancel = e.key === 'Escape'
      editor.blur()
    }
  }
  editor.onblur = () => {
    editor.hidden = true
    const text = editor.value.trim()
    if (cancel || (!fresh && text === n.text)) return
    if (!text && !note) {
      if (!fresh) remove()
      return
    }
    if (fresh) {
      n.text = text
      measure(ctx, n)
      if (!note) {
        n.x += (sideways ? n.h : n.w) / 2
        n.y += (sideways ? n.w : n.h) / 2
      }
      add(n)
    } else alter({ text })
  }
  editor.focus()
  editor.select()
}
type SelectionDrag =
  | { kind: 'marquee'; end: Point; base: Set<Item> }
  | { kind: 'control'; original: Item; index: number }
  | { kind: 'rotate'; originals: Item[]; center: Item; delta: number }
  | { kind: 'move' | 'resize'; originals: Item[]; center: Point }
type Drag = { start: Point; before: Board } & (
  | SelectionDrag
  | { kind: 'pan' }
  | { kind: 'erase' }
  | { kind: 'draw'; node: Item }
)
let drag: Drag | undefined
const pointers = new Map<number, Point>()
let pinch: { distance: number; focus: Point; zoom: number } | undefined
const coords = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
function erase(q: Point) {
  const n = hit(ctx, page(), q, true)
  if (n) page().items.splice(page().items.indexOf(n), 1)
}
function selectionHandle(q: Point, touch = false, shift = false) {
  const box = selectionBox(selected)
  if (!box) return
  const group = selected.length > 1
  if (distance(q, rotationHandle(box, page().zoom, group)) * page().zoom < (touch ? 20 : 14))
    return { kind: 'rotate' as const, center: box }
  if (shift) return
  const f = frame(box, page().zoom, group),
    p = local(q, box)
  const radius = (touch ? 18 : 12) / page().zoom / box.scale
  const cornerDistance = Math.hypot(Math.abs(p.x) - f.x, Math.abs(p.y) - f.y)
  if (!group) {
    // A control point can sit next to a resize handle. Pick whichever is closer.
    let nearest = Math.min(radius, cornerDistance)
    let index = -1
    for (const [i, point] of controlPoints(box).entries()) {
      const d = distance(p, point)
      if (d < nearest) {
        nearest = d
        index = i
      }
    }
    if (index >= 0) return { kind: 'control' as const, original: box, index }
  }
  // At small sizes the corner hit targets overlap the body, especially for a single pen dot.
  if (cornerDistance < radius && cornerDistance < Math.hypot(p.x, p.y)) return { kind: 'resize' as const }
}
function startSelection(start: Point, before: Board, e: PointerEvent) {
  const touch = e.pointerType === 'touch'
  let handle = selectionHandle(start, touch, e.shiftKey)
  if (handle?.kind === 'rotate') {
    drag = { ...handle, start, before, originals: selected, delta: 0 }
    return
  }
  if (!handle) {
    const target = hit(ctx, page(), start)
    if (!target) {
      if (!e.shiftKey) selected = []
      drag = { kind: 'marquee', start, end: start, before, base: new Set(selected) }
      return
    }
    if (e.shiftKey) {
      const chosen = new Set(selected)
      if (chosen.has(target)) chosen.delete(target)
      else chosen.add(target)
      selected = page().items.filter((n) => chosen.has(n))
      return
    }
    if (!selected.includes(target)) {
      selected = [target]
      const direct = selectionHandle(start, touch)
      if (direct?.kind === 'control') handle = direct
    }
  }
  if (handle?.kind === 'control') {
    drag = { ...handle, start, before }
    return
  }
  drag = {
    kind: handle ? 'resize' : 'move',
    start,
    before,
    originals: selected,
    center: selectionBox(selected)!,
  }
}
function rotationDelta(center: Item, start: Point, end: Point, snap: boolean) {
  if (distance(start, end) * page().zoom < 1) return 0
  // Measure the signed turn directly from the starting ray.
  const x = start.x - center.x,
    y = start.y - center.y
  const dx = end.x - center.x,
    dy = end.y - center.y
  let delta = Math.atan2(x * dy - y * dx, x * dx + y * dy)
  if (snap) {
    const angle = Math.round((center.angle + delta) / rotationStep) * rotationStep
    delta = angle - center.angle
  }
  return Math.abs(delta) < 1e-10 ? 0 : delta
}
function showAngle(e: PointerEvent, angle: number) {
  tip.textContent = Math.round((angle * 1800) / Math.PI) / 10 + '°'
  tip.hidden = false
  tip.style.left = clamp(e.clientX + 20, 8, innerWidth - tip.offsetWidth - 8) + 'px'
  tip.style.top = clamp(e.clientY - 44, 8, innerHeight - tip.offsetHeight - 8) + 'px'
}
function dragSelection(action: SelectionDrag & { start: Point }, q: Point, e: PointerEvent) {
  const { start } = action
  if (action.kind === 'control') {
    const { original, index } = action
    const next = distance(start, q) * page().zoom < 1
      ? original
      : moveControlPoint(original, index, start, q)
    if (selected[0] !== next) replaceSelection([next])
    return
  }
  if (action.kind === 'marquee') {
    action.end = q
    selected = page().items.filter((n) => action.base.has(n) || inMarquee(n, start, q))
    return
  }
  if (action.kind === 'rotate') {
    const { originals, center } = action
    if (distance(q, center) * page().zoom < 2) return
    const delta = rotationDelta(center, start, q, e.shiftKey)
    if (e.type === 'pointermove') showAngle(e, center.angle + delta)
    if (action.delta === delta) return
    action.delta = delta
    // Reuse the preview items so the image cache survives each pointer move.
    if (selected === originals) replaceSelection(originals.map((n) => ({ ...n })))
    selected.forEach((n, i) => Object.assign(n, delta ? rotateItem(originals[i], center, delta) : originals[i]))
    return
  }
  const { originals, center } = action
  if (selected === originals) {
    if (distance(start, q) * page().zoom < 2) return
    replaceSelection(originals.map((n) => ({ ...n })))
  }
  let ratio = 1
  if (action.kind === 'resize') {
    ratio = distance(q, center) / Math.max(0.01, distance(start, center))
    for (const n of originals) ratio = clamp(ratio, 0.04 / n.scale, 50 / n.scale)
  }
  selected.forEach((n, i) => {
    const from = originals[i]
    if (action.kind === 'move') {
      n.x = from.x + (q.x - start.x)
      n.y = from.y + (q.y - start.y)
    } else {
      n.x = center.x + (from.x - center.x) * ratio
      n.y = center.y + (from.y - center.y) * ratio
      n.scale = from.scale * ratio
    }
  })
}
function cancelDrag() {
  if (!drag) return
  if (drag.kind === 'rotate') hideTip()
  board = drag.before
  drag = undefined
  selected = []
  update()
}
// The canvas handles drags and pinch itself. A browser fling can swallow the next toolbar tap.
canvas.addEventListener('touchmove', (e) => {
  if (e.cancelable) e.preventDefault()
}, { passive: false })
canvas.onpointerdown = (e) => {
  if (e.button > 1 || !board) return
  if (!editor.hidden) {
    editor.blur()
    return
  }
  e.preventDefault()
  canvas.setPointerCapture(e.pointerId)
  const point = coords(e),
    p = page()
  pointers.set(e.pointerId, point)
  if (pointers.size > 1) {
    cancelDrag()
    const [a, b] = pointers.values()
    pinch = { distance: Math.max(1, distance(a, b)), focus: world(middle(a, b)), zoom: page().zoom }
    return
  }
  const q = world(point)
  const before = snapshot()
  if (space || mode === 'hand' || e.button === 1) {
    drag = { kind: 'pan', start: point, before }
    canvas.style.cursor = 'grabbing'
  } else if (mode === 'select') {
    startSelection(q, before, e)
    update()
    if (drag?.kind === 'control' || drag?.kind === 'rotate') canvas.style.cursor = 'grabbing'
  } else if (mode === 'text' || mode === 'note') {
    const note = mode === 'note'
    edit(item(mode, q, note ? 190 : 0, note ? 180 : 0, note ? paperColor : color, note ? 22 : textSize), true)
  } else if (mode === 'eraser') {
    drag = { kind: 'erase', start: q, before }
    erase(q)
  } else {
    const n = item(mode, q, 0, 0, color, size)
    if (mode === 'arc') n.points = [origin, origin, origin]
    if (['pen', 'arrow', 'line'].includes(mode)) n.points = [origin]
    p.items.push(n)
    drag = { kind: 'draw', start: q, before, node: n }
  }
  draw()
}
function extend(n: Item, start: Point, q: Point, lock: boolean) {
  let dx = q.x - start.x,
    dy = q.y - start.y
  if (n.kind === 'pen') {
    const point = { x: dx, y: dy }
    if (distance(n.points!.at(-1)!, point) * page().zoom > 0.8) n.points!.push(point)
    return
  }
  if (lock && !n.points) {
    const s = Math.max(Math.abs(dx), Math.abs(dy))
    dx = dx < 0 ? -s : s
    dy = dy < 0 ? -s : s
  } else if (lock) {
    const step = Math.PI / 4,
      angle = Math.round(Math.atan2(dy, dx) / step) * step
    const length = Math.hypot(dx, dy)
    dx = Math.cos(angle) * length
    dy = Math.sin(angle) * length
  }
  if (n.kind === 'arc') {
    // Bow out by a quarter of the chord length, perpendicular to the drag.
    n.x = start.x
    n.y = start.y
    n.points = [origin, { x: dx / 2 + dy / 4, y: dy / 2 - dx / 4 }, { x: dx, y: dy }]
    centerPath(n)
    return
  }
  n.x = start.x + dx / 2
  n.y = start.y + dy / 2
  n.w = Math.abs(dx)
  n.h = Math.abs(dy)
  if (n.points)
    n.points = [
      { x: -dx / 2, y: -dy / 2 },
      { x: dx / 2, y: dy / 2 },
    ]
}
canvas.onpointermove = (e) => {
  if (!board) return
  const q = world(e)
  if (!pointers.has(e.pointerId)) {
    if (mode === 'select' && !space) {
      const handle = selectionHandle(q, false, e.shiftKey)
      if (handle?.kind === 'control' || handle?.kind === 'rotate') canvas.style.cursor = 'grab'
      else if (handle) canvas.style.cursor = 'nwse-resize'
      else canvas.style.cursor = hit(ctx, page(), q) ? 'move' : 'default'
    }
    return
  }
  pointers.set(e.pointerId, coords(e))
  if (pinch && pointers.size >= 2) {
    const [a, b] = pointers.values()
    setZoom((pinch.zoom * distance(a, b)) / pinch.distance, middle(a, b), pinch.focus)
    return
  }
  if (!drag) return
  const { kind, start, before } = drag
  if (kind === 'pan') {
    const from = before.pages[before.active].center
    page().center = { x: from.x - (e.x - start.x) / page().zoom, y: from.y - (e.y - start.y) / page().zoom }
  } else if (kind === 'erase') {
    const count = Math.ceil((distance(q, start) * page().zoom) / 7)
    for (let i = 1; i <= count; i++)
      erase({ x: start.x + ((q.x - start.x) * i) / count, y: start.y + ((q.y - start.y) * i) / count })
    drag.start = q
  } else if (kind === 'draw') {
    extend(drag.node, start, q, e.shiftKey)
  } else dragSelection(drag, q, e)
  draw()
}
canvas.onpointerup = (e) => {
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinch = undefined
  if (!drag) return
  const action = drag
  const { kind, before, start } = action
  drag = undefined
  if (kind === 'pan') {
    update()
    viewChanged()
    return
  }
  if (kind === 'draw') {
    const { node } = action
    extend(node, start, world(e), e.shiftKey)
    if (node.kind === 'pen') centerPath(node)
    else if (node.w + node.h < 3 / page().zoom)
      extend(node, world(e), { x: node.x + 128, y: node.y + (node.points ? 0 : 96) }, false)
    if (node.kind !== 'pen') {
      mode = 'select'
      selected = [node]
    }
  } else if (kind === 'erase') {
    if (before.pages[before.active].items.length === page().items.length) return
  } else {
    dragSelection(action, world(e), e)
    if (action.kind === 'rotate') hideTip()
    if (action.kind === 'marquee') return update()
    if (action.kind === 'control') {
      if (selected[0] === action.original) return update()
      return commit(before)
    }
    const unchanged = selected.every((n, i) => {
      const original = action.originals[i]
      return (
        n.x === original.x && n.y === original.y && n.scale === original.scale && n.angle === original.angle
      )
    })
    if (unchanged) return update()
  }
  commit(before)
}
canvas.onpointercancel = (e) => {
  pointers.delete(e.pointerId)
  pinch = undefined
  cancelDrag()
}
canvas.ondblclick = (e) => {
  if (mode !== 'select' || e.shiftKey || space || !editor.hidden) return
  if (selectionHandle(world(e))) return
  const target = hit(ctx, page(), world(e))
  if (target?.kind === 'text' || target?.kind === 'note') {
    selected = [target]
    update()
    edit(target)
  } else if (!target) edit(item('text', world(e), 0, 0, color, textSize), true)
}
canvas.onwheel = (e) => {
  e.preventDefault()
  if (!board || drag || !editor.hidden) return
  setZoom(page().zoom * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.0015)), e)
}
const keys: Record<string, Mode> = {
  v: 'select',
  h: 'hand',
  p: 'pen',
  e: 'eraser',
  r: 'rect',
  o: 'ellipse',
  a: 'arrow',
  c: 'arc',
  l: 'line',
  n: 'note',
  t: 'text',
}
const nudges: Record<string, Point> = {
  arrowup: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 },
  arrowleft: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 },
}
let lastNudge: Item[] | undefined
window.onkeydown = (e) => {
  if (!board || dialog.open || !editor.hidden || e.isComposing) return
  const key = e.key.toLowerCase()
  if (key === 'escape' && anchor) return closeMenu()
  if (key === 'escape') {
    cancelDrag()
    use('select')
    return
  }
  if (drag || pinch || e.altKey) return
  if (e.ctrlKey || e.metaKey) {
    if (!['z', 'y', 's', 'd', 'a'].includes(key)) return
    e.preventDefault()
    closeMenu()
    if (key === 'a') selectAll()
    else if (key === 's') exportBoard()
    else if (key === 'd') duplicate()
    else undo(key === 'y' || e.shiftKey)
  } else if (nudges[key] && selected.length) {
    e.preventDefault()
    closeMenu()
    const step = (e.shiftKey ? 10 : 1) / page().zoom
    const delta = nudges[key]
    const next = shiftItems(selected, delta.x * step, delta.y * step)
    if (e.repeat && selected === lastNudge) {
      replaceSelection(next)
      draw()
      scheduleSave()
    } else {
      change(() => replaceSelection(next))
    }
    lastNudge = selected
  } else if (key === ' ') {
    e.preventDefault()
    space = true
    canvas.style.cursor = 'grab'
  } else if (keys[key]) use(keys[key])
  else if (key === 'delete' || key === 'backspace') {
    closeMenu()
    remove()
  }
}
window.onkeyup = (e) => {
  if (nudges[e.key.toLowerCase()]) lastNudge = undefined
  if (e.key === ' ' && space) {
    space = false
    update()
  }
}
window.onblur = () => {
  lastNudge = undefined
  if (space && board) {
    space = false
    update()
  }
}
window.addEventListener('pagehide', () => {
  if (!editor.hidden) editor.blur()
  if (board && saveTimer) persist()
})
async function start() {
  try {
    board = await load()
    saveIcon(true)
  } catch {
    board = initial()
    saveIcon(false)
    say('本机存储不可用，请导出白板文件备份')
  }
  setup()
  resize()
  update()
  window.onresize = resize
}
start()
