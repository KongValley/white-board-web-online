// The starter sheet and the sticker picker share these resolution-independent drawings.
type Pen = CanvasRenderingContext2D
const ink = '#20222a'
const blue = '#3676ff'
const gold = '#ffce37'
const red = '#ff7774'

function path(c: Pen, d: string, fill = '', weight = 3, stroke = ink) {
  const outline = new Path2D(d)
  if (fill) {
    c.fillStyle = fill
    c.fill(outline)
  }
  if (weight) {
    c.strokeStyle = stroke
    c.lineWidth = weight
    c.stroke(outline)
  }
}

function oval(c: Pen, x: number, y: number, rx: number, ry: number, color: string) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}

export function drawMark(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!
  c.lineJoin = c.lineCap = 'round'
  path(
    c,
    'M12 68 Q30 15 40 15 C53 15 19 91 33 91 C45 91 71 9 79 20 C85 29 54 86 68 86 Q76 85 97 45',
    '',
    14,
    '#3765ff',
  )
}

function sun(c: Pen) {
  c.translate(60, 60)
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6)
    path(c, 'M1 -42 Q2 -49 0 -' + [57, 51, 55, 53, 58][i % 5], '', 4.2)
  }
  path(
    c,
    'M-33 1 C-34 -20 -19 -33 0 -33 C20 -34 34 -19 33 2 C32 22 20 33 -1 34 C-23 34 -34 19 -33 1',
    '#ffda49',
    3.7,
  )
  path(c, 'M-13 -8 l0 5 M10 -9 l0 5', '', 4.6)
  oval(c, -20, 4, 5, 3.6, '#ff9960')
  oval(c, 19, 4, 5, 3.6, '#ff9960')
  path(c, 'M-11 6 C-7 17 6 17 11 5', '', 3.5)
}

function star(c: Pen) {
  path(c, 'M19 2 Q21 18 36 21 Q21 24 18 40 Q16 25 2 22 Q16 16 19 2Z', gold, 2.7)
}

function heart(c: Pen) {
  path(c, 'M26 45 C12 35 -5 22 5 10 Q14 -1 25 16 C34 -9 60 5 47 24 Q42 33 26 45Z', '#ff8e9e', 3.3)
  path(c, 'M9 17 Q9 12 14 12', '', 2.7, 'white')
}

function plane(c: Pen) {
  c.setLineDash([7, 8])
  path(c, 'M4 108 C37 104 85 75 64 58 C45 43 28 84 70 87 Q91 88 119 58', '', 2.8)
  c.setLineDash([])
  path(c, 'M101 29 Q159 12 196 4 L165 75 L143 52 L125 63 L127 41Z', '#bcd9ff', 3.5)
  path(c, 'M127 41 L196 4 L137 47 L125 63Z', '#689ffa', 2.8)
  path(c, 'M137 47 L144 53 M150 52 L163 65', '', 2.4)
  path(c, 'M166 58 L177 33 M164 52 L169 42 M115 30 L141 22', '', 2.2, '#76aeff')
}

function pencil(c: Pen) {
  path(c, 'M15 52 C-4 73 41 46 32 63 C26 75 1 90 21 88 Q37 84 46 80', '', 4.2, blue)
  c.translate(48, 79)
  c.rotate(-0.866)
  path(c, 'M0 0 L22 -11 L81 -11 Q89 -10 88 -3 L88 5 Q88 12 80 11 L22 11Z', '#ffb04d')
  path(c, 'M21 -11 L69 -11 L69 1 L22 2Z', '#ffda41', 0)
  path(c, 'M0 0 L22 -11 Q26 -7 22 -4 Q29 -1 23 3 Q28 8 22 11Z', '#fff0cf', 2.7)
  path(c, 'M24 2 L68 1 M23 -5 L68 -5', '', 1.8)
  path(c, 'M0 0 L9 -4 L10 4Z', ink, 2)
  path(c, 'M71 -11 L81 -11 Q89 -10 88 -3 L88 5 Q88 12 80 11 L71 11Z', red)
  path(c, 'M65 -11 L73 -11 L73 11 L65 11Z', '#fffefa', 2.6)
  path(c, 'M22 -11 L65 -11 M22 11 L65 11')
}

function bulb(c: Pen) {
  path(
    c,
    'M55 11 L54 2 M31 19 L23 10 M20 38 L8 35 M21 59 L11 64 M80 18 L88 8 M92 38 L103 35 M90 59 L100 65',
    '',
    3.7,
  )
  path(c, 'M45 75 C46 65 29 61 29 43 C29 10 81 10 82 42 C83 61 68 64 67 75Z', '#ffe150', 3.6)
  path(c, 'M49 72 C48 66 36 55 36 47 Q43 63 66 58 Q60 69 60 72', '#ffc53b', 0)
  path(c, 'M53 74 C53 59 42 47 48 46 C55 44 53 57 62 46 C69 39 59 61 59 74', '', 2.8)
  path(c, 'M43 75 Q57 73 69 74 L67 88 Q56 99 46 89Z', '#99c3f9', 3.3)
  path(c, 'M45 83 L68 80 M48 89 L66 87 M53 94 L60 94')
  path(c, 'M38 40 Q39 32 47 30', '', 4.3, '#fff')
}

function rocket(c: Pen) {
  path(c, 'M30 62 Q20 64 10 91 Q34 85 41 75Z', '#ff9b37', 3)
  path(c, 'M31 69 L21 82 L36 74', '#ffe654', 0)
  path(c, 'M37 38 Q17 34 8 54 Q22 52 28 59 L48 74 Q51 79 47 94 Q70 88 67 62Z', red, 3.3)
  path(c, 'M28 57 L23 63 L41 80 L47 73', '#7d90ae', 3)
  path(c, 'M26 56 Q50 9 95 7 Q94 48 47 76Z', '#fffefb', 3.5)
  path(c, 'M47 73 Q75 51 86 34 Q76 57 47 73', '#abcaff', 0)
  path(c, 'M69 13 Q82 7 95 7 Q95 20 90 33 Q74 27 69 13Z', red)
  path(c, 'M51 37 C57 26 76 34 69 47 C63 59 45 50 51 37', '#73beff', 3.1)
  path(c, 'M55 40 L58 37', '', 3, 'white')
  path(c, 'M87 63 L88 76 M81 70 L94 68 M29 10 L30 21 M24 16 L36 15', '', 2.6)
  oval(c, 102, 51, 2.3, 2.3, ink)
  oval(c, 13, 30, 2, 2, ink)
}

function loop(c: Pen) {
  path(c, 'M4 3 C-3 48 45 62 59 34 C70 10 30 20 39 50 C46 75 82 80 130 59 M108 51 L132 58 L119 79', '', 3.5)
}

// A small set of hand-lettered glyphs for the welcome sheet.
const letters: Record<string, string> = {
  你: 'M27 6 Q18 25 4 37 M17 26 Q15 44 16 72 M45 5 Q40 19 31 29 M42 17 Q63 14 76 15 L70 26 M54 30 Q54 50 52 72 L43 67 M38 42 L28 57 M65 40 L76 54',
  好: 'M25 5 Q20 25 10 46 Q23 50 36 60 M5 27 Q22 25 36 21 Q32 56 7 72 M43 16 Q58 12 71 12 L55 32 Q67 51 57 73 L46 68 M38 41 Q56 37 77 36',
  '，': 'M12 56 Q12 66 3 74',
  白: 'M39 6 L30 23 M13 25 Q13 52 16 72 M14 26 Q46 20 67 22 Q66 48 63 71 M17 48 L55 44 M17 68 Q37 66 63 66',
  板: 'M4 28 L32 23 M22 6 Q20 30 20 71 M19 31 Q12 46 3 54 M22 35 L31 43 M69 6 Q56 12 41 15 Q43 50 30 69 M43 32 L70 28 Q65 57 41 72 M48 40 Q57 58 76 68',
  '！': 'M16 8 L10 47 M9 65 l-1 2',
  随: 'M7 72 L7 14 L22 11 L16 33 Q29 51 14 52 M28 13 L34 21 M26 39 L34 36 L30 61 M21 70 Q30 59 41 66 Q52 71 77 69 M40 19 L74 15 M58 5 Q52 24 39 33 M47 60 L49 31 L70 28 L69 61 L64 58 M49 41 L67 38 M48 50 L68 48',
  手: 'M20 16 L61 6 M14 33 L66 26 M5 50 Q37 44 74 44 M40 14 Q46 56 39 74 L28 67',
  画: 'M7 16 Q40 10 73 11 M24 27 L25 55 L56 53 L57 24 L24 27 M27 41 L54 38 M40 25 L40 53 M10 30 L10 70 L70 67 L71 28',
  记: 'M15 8 L26 19 M5 36 L20 32 L19 67 L33 55 M36 16 L67 13 L64 37 M37 39 L66 36 M38 39 Q35 66 43 68 Q74 75 73 55',
  录: 'M18 12 L60 9 L57 34 M21 24 L59 21 M8 37 L73 33 M40 36 L40 73 L31 69 M15 45 L23 50 M8 66 L32 53 M59 43 L49 51 M43 46 Q56 61 72 65',
  灵: 'M12 12 L64 9 L61 36 M17 25 L60 22 M10 38 L65 34 M39 41 Q39 64 9 73 M15 47 L22 55 M64 44 L56 53 M40 49 Q51 66 73 70',
  感: 'M7 49 Q17 39 14 16 L70 12 M22 26 L40 23 M23 35 L24 47 L39 45 L39 33 L23 35 M47 4 Q50 41 72 48 L75 36 M65 21 L46 46 M59 4 L65 7 M14 57 L7 67 M26 55 Q21 76 56 68 L57 61 M38 53 L45 59 M65 54 L74 63',
  自: 'M40 5 L30 18 M15 19 L16 71 M16 20 L64 17 L62 70 M18 37 L55 33 M18 51 L54 48 M17 68 L62 65',
  由: 'M11 28 L13 70 M11 28 L69 24 L67 69 M13 49 L65 46 M13 67 L66 65 M40 5 L39 64',
  创: 'M27 5 L4 34 M27 7 L47 25 M17 34 L41 31 L36 50 L29 47 M16 34 Q10 78 42 64 L44 56 M54 20 L53 50 M70 6 L68 72 L58 67',
  作: 'M28 6 Q17 25 4 35 M18 24 L17 71 M44 5 L29 31 M39 22 L74 18 M48 23 L46 72 M48 40 L68 37 M48 56 L69 54',
}
export const labels = ['随手画画', '记录灵感', '自由创作']
export function lettering(c: Pen, text: string, size: number, color: string, thickness: number) {
  c.save()
  c.scale(size / 80, size / 80)
  c.transform(1, 0, -0.055, 1, 2, 0)
  for (const char of text) {
    path(c, letters[char], '', thickness, color)
    c.translate('，！'.includes(char) ? 34 : 87, 0)
  }
  c.restore()
}
function greeting(c: Pen) {
  lettering(c, '你好，白板！', 80, ink, 8.7)
  path(c, 'M5 105 C91 87 249 86 393 98 Q403 102 394 104 C260 96 134 99 6 111 Q-3 110 5 105', blue, 0)
  path(c, 'M60 115 Q188 99 336 108', '', 3.1, blue)
}
function shine(c: Pen) {
  path(c, 'M4 20 L12 2 M16 27 L34 15 M20 39 L37 38', '', 5, blue)
}
export const stickers = { sun, plane, pencil, bulb, rocket, heart, star, loop, shine, greeting }
export type Sticker = keyof typeof stickers
export const dimensions: Record<Sticker, [number, number]> = {
  sun: [120, 120],
  plane: [200, 112],
  pencil: [110, 100],
  bulb: [110, 100],
  rocket: [110, 100],
  heart: [54, 48],
  star: [38, 42],
  loop: [136, 84],
  shine: [42, 44],
  greeting: [416, 120],
}
export function drawSticker(c: Pen, name: Sticker, x: number, y: number, w: number, h: number) {
  c.save()
  c.lineJoin = c.lineCap = 'round'
  c.translate(x, y)
  const [width, height] = dimensions[name]
  c.scale(w / width, h / height)
  stickers[name](c)
  c.restore()
}
