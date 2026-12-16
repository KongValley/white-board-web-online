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
  BringToFront,
  Check,
  Slash,
} from 'lucide'
import { drawMark, drawSticker, dimensions, type Sticker } from './art'
import {
  item,
  sticker,
  initial,
  origin,
  local,
  bounds,
  load,
  save,
  blank,
  paper,
  parseBoard,
  type Board,
  type Point,
  type Item,
  type Mode,
  type Shape,
} from './model'
import { paint, selection, background, hit, frame, measure, png } from './render'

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
  selected: Item | undefined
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
    await save(board)
    saveIcon(true)
  } catch {
    saveIcon(false)
    say('本机保存失败，请导出白板文件备份')
  }
}
function viewChanged() {
  el('zoomLevel').textContent = Math.round(page().zoom * 100) + '%'
  draw()
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(persist, 180)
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
  if (selected) selection(ctx, selected, p.zoom)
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
  selected = undefined
  update()
  persist()
}
function alter(values: Partial<Item>) {
  if (!selected) return
  const old = selected
  change(() => {
    selected = { ...old, ...values }
    if (selected.kind === 'text' || selected.kind === 'note') measure(ctx, selected)
    page().items[page().items.indexOf(old)] = selected
  })
}
function add(n: Item) {
  change(() => {
    page().items.push(n)
    selected = n
    mode = 'select'
  })
}
function remove() {
  if (selected)
    change(() => {
      page().items = page().items.filter((n) => n !== selected)
      selected = undefined
    })
}
function duplicate() {
  if (selected) add({ ...selected, x: selected.x + 24 / page().zoom, y: selected.y + 24 / page().zoom })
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
  selected = undefined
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
function directionControl() {
  const current = selected
    ? directions.find(
        (d) => d.vertical === !!selected!.vertical && Math.cos(selected!.angle - d.angle) > 0.99999,
      )
    : textDirection
  const control = button(options, '文字方向', null, () =>
    menu(control, () => {
      for (const direction of directions) {
        entry(
          direction.label,
          direction.icon,
          () => {
            if (selected) alter({ angle: direction.angle, vertical: direction.vertical })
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
  const kind = selected?.kind ?? mode
  const note = kind === 'note'
  const editable = !['image', 'sticker', 'select', 'eraser', 'hand'].includes(kind)
  if (editable) {
    const palette = note ? paper : colors
    const current = selected?.color ?? (note ? paperColor : color)
    const apply = (value: string) => {
      if (selected) return alter({ color: value })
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
    if (!note && (!selected || innerWidth > 850)) {
      divider(options)
      const text = kind === 'text'
      const weight = selected?.size ?? (text ? textSize : size)
      for (const [i, value] of (text ? [18, 28, 42] : [2, 4, 8]).entries()) {
        const b = button(options, (text ? '字号 ' : '笔画 ') + value, null, () => {
          if (selected) return alter({ size: value })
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
  if ((selected && editable) || kind === 'text') divider(options)
  if (kind === 'text') directionControl()
  if (selected) {
    if (note || kind === 'text') button(options, '编辑文字', PenLine, () => edit(selected!))
    if (innerWidth > 850 || !editable) {
      button(options, '旋转', RotateCw, () => alter({ angle: selected!.angle + Math.PI / 12 }))
      button(options, '置于顶层', BringToFront, () =>
        change(() => {
          page().items = page()
            .items.filter((n) => n !== selected)
            .concat(selected!)
        }),
      )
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
    'V  选择　 H  抓手　 P  画笔　 E  橡皮擦\nR  矩形　 O  椭圆　 A  箭头　 L  直线\nT  文字　 N  便签　 Delete  删除\n\n按住空格拖动画布，滚轮或双指缩放。\n用选择工具拖动物件，双击编辑文字和便签。\nEnter 完成编辑，Shift + Enter 换行。\n拖放或粘贴图片可直接插入。\n\nCtrl + Z 撤销　 Ctrl + Shift + Z 重做\nCtrl + D 创建副本　 Ctrl + S 导出白板文件',
    '知道了',
    () => {},
  )
}
function newPage() {
  change(() => {
    board.active = board.pages.push(blank()) - 1
    selected = undefined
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
        selected = undefined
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
            selected = undefined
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
        selected = undefined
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
function exportsMenu() {
  entry('当前页图片 PNG', Image, async () => {
    if (!page().items.length) return say('当前页为空')
    try {
      download(await png(page()), '-第' + (board.active + 1) + '页.png')
    } catch {
      say('图片导出失败')
    }
  })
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
        selected = undefined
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
window.onpaste = (e) => {
  if (!board || !editor.hidden || dialog.open || drag) return
  const image = e.clipboardData?.files[0]
  if (image) insertImage(image)
}
const shapes: [Shape, string, IconNode][] = [
  ['rect', '矩形  R', Square],
  ['ellipse', '椭圆  O', Circle],
  ['triangle', '三角形', Triangle],
  ['diamond', '菱形', Diamond],
  ['line', '直线  L', Slash],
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
type Drag = {
  kind: 'pan' | 'move' | 'resize' | 'draw' | 'erase'
  start: Point
  before: Board
  node?: Item
  original?: Item
}
let drag: Drag | undefined
const pointers = new Map<number, Point>()
let pinch: { distance: number; focus: Point; zoom: number } | undefined
const coords = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
function erase(q: Point) {
  const n = hit(ctx, page(), q, true)
  if (n) page().items.splice(page().items.indexOf(n), 1)
}
function corner(q: Point) {
  if (!selected) return false
  const f = frame(selected, page().zoom),
    p = local(q, selected)
  return Math.hypot(Math.abs(p.x) - f.x, Math.abs(p.y) - f.y) * page().zoom * selected.scale < 12
}
function cancelDrag() {
  if (!drag) return
  board = drag.before
  drag = undefined
  selected = undefined
  update()
}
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
    const resize = corner(q)
    const original = resize ? selected : hit(ctx, p, q)
    selected = undefined
    if (original) {
      selected = { ...original }
      p.items[p.items.indexOf(original)] = selected
      drag = { kind: resize ? 'resize' : 'move', start: q, before, node: selected, original }
    }
    update()
  } else if (mode === 'text' || mode === 'note') {
    const note = mode === 'note'
    edit(item(mode, q, note ? 190 : 0, note ? 180 : 0, note ? paperColor : color, note ? 22 : textSize), true)
  } else if (mode === 'eraser') {
    drag = { kind: 'erase', start: q, before }
    erase(q)
  } else {
    const n = item(mode, q, 0, 0, color, size)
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
    if (mode === 'select' && !space)
      canvas.style.cursor = corner(q) ? 'nwse-resize' : hit(ctx, page(), q) ? 'move' : 'default'
    return
  }
  pointers.set(e.pointerId, coords(e))
  if (pinch && pointers.size >= 2) {
    const [a, b] = pointers.values()
    setZoom((pinch.zoom * distance(a, b)) / pinch.distance, middle(a, b), pinch.focus)
    return
  }
  if (!drag) return
  const { kind, start, before, original, node } = drag
  if (kind === 'pan') {
    const from = before.pages[before.active].center
    page().center = { x: from.x - (e.x - start.x) / page().zoom, y: from.y - (e.y - start.y) / page().zoom }
  } else if (kind === 'erase') {
    const count = Math.ceil((distance(q, start) * page().zoom) / 7)
    for (let i = 1; i <= count; i++)
      erase({ x: start.x + ((q.x - start.x) * i) / count, y: start.y + ((q.y - start.y) * i) / count })
    drag.start = q
  } else if (kind === 'move') {
    node!.x = original!.x + q.x - start.x
    node!.y = original!.y + q.y - start.y
  } else if (kind === 'resize') {
    node!.scale = clamp(
      (original!.scale * distance(q, original!)) / Math.max(0.01, distance(start, original!)),
      0.04,
      50,
    )
  } else if (kind === 'draw') {
    extend(node!, start, q, e.shiftKey)
  }
  draw()
}
function centerPath(n: Item) {
  let left = 0,
    right = 0,
    top = 0,
    bottom = 0
  for (const p of n.points!) {
    left = Math.min(left, p.x)
    right = Math.max(right, p.x)
    top = Math.min(top, p.y)
    bottom = Math.max(bottom, p.y)
  }
  const dx = (left + right) / 2,
    dy = (top + bottom) / 2
  n.w = right - left
  n.h = bottom - top
  n.x += dx
  n.y += dy
  n.points = n.points!.map((p) => ({ x: p.x - dx, y: p.y - dy }))
}
canvas.onpointerup = (e) => {
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinch = undefined
  if (!drag) return
  const { kind, before, node, original, start } = drag
  drag = undefined
  if (kind === 'pan') {
    update()
    viewChanged()
    return
  }
  if (kind === 'draw' && node) {
    extend(node, start, world(e), e.shiftKey)
    if (node.kind === 'pen') centerPath(node)
    else if (node.w + node.h < 3 / page().zoom)
      extend(node, world(e), { x: node.x + 128, y: node.y + (node.points ? 0 : 96) }, false)
  }
  if (kind === 'erase' && before.pages[before.active].items.length === page().items.length) return
  if (node && original && node.x === original.x && node.y === original.y && node.scale === original.scale)
    return
  commit(before)
}
canvas.onpointercancel = (e) => {
  pointers.delete(e.pointerId)
  pinch = undefined
  cancelDrag()
}
canvas.ondblclick = (e) => {
  if (mode !== 'select') return
  const target = hit(ctx, page(), world(e))
  if (target?.kind === 'text' || target?.kind === 'note') edit(target)
  else if (!target) edit(item('text', world(e), 0, 0, color, textSize), true)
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
  l: 'line',
  n: 'note',
  t: 'text',
}
window.onkeydown = (e) => {
  if (!board || dialog.open || !editor.hidden || e.isComposing) return
  const key = e.key.toLowerCase()
  if (key === 'escape' && anchor) return closeMenu()
  if (key === 'escape') {
    cancelDrag()
    use('select')
    return
  }
  if (drag) return
  if (e.ctrlKey || e.metaKey) {
    if (!['z', 'y', 's', 'd'].includes(key)) return
    e.preventDefault()
    if (key === 's') exportBoard()
    else if (key === 'd') duplicate()
    else undo(key === 'y' || e.shiftKey)
  } else if (key === ' ') {
    e.preventDefault()
    space = true
    canvas.style.cursor = 'grab'
  } else if (keys[key]) use(keys[key])
  else if (key === 'delete' || key === 'backspace') remove()
}
window.onkeyup = (e) => {
  if (e.key === ' ' && space) {
    space = false
    update()
  }
}
window.onblur = () => {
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
