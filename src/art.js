// Original screen-print landscape. The drawing is deterministic and independent
// of location. Each ink has a job (sky, snow, sun, distant rock ... foreground).
const inks = {
  Alpenglow: [
    '#f7e9cb',
    '#fff5dd',
    '#fa522d',
    '#e9aa73',
    '#cd8062',
    '#91a4a6',
    '#466783',
    '#274864',
    '#183750',
    '#10273b',
  ],
  'Blue hour': [
    '#19274b',
    '#faecc7',
    '#f7d797',
    '#73567e',
    '#584e80',
    '#91add2',
    '#576eaa',
    '#354c87',
    '#26386d',
    '#121c3c',
  ],
  Juniper: [
    '#e7ecd3',
    '#fff5d9',
    '#eb7941',
    '#aebfa3',
    '#83a89c',
    '#88ad99',
    '#477e78',
    '#275858',
    '#1b4742',
    '#112f30',
  ],
  Ochre: [
    '#fee6b1',
    '#fff1c7',
    '#d64424',
    '#efa94e',
    '#e7813f',
    '#e38b51',
    '#bd5a38',
    '#89352c',
    '#60282a',
    '#351f26',
  ],
}
export const palette = (theme) => inks[theme]
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`
const dot = ([x, y]) => Math.round(x) + ',' + Math.round(y)
const line = (pts) => 'M' + pts.map(dot).join(' ')
const polygon = (pts) => line(pts) + 'Z'
function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}
// Split both coordinates on each recursion so cliffs and snow edges can overhang.
function crag(points, rand, rough = 0.1, depth = 5) {
  const out = [points[0]]
  function divide(a, b, n) {
    if (!n) {
      out.push(b)
      return
    }
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) * rough
    const half = a.map((x, i) => (x + b[i]) / 2 + (rand() - 0.5) * d * 2)
    divide(a, half, n - 1)
    divide(half, b, n - 1)
  }
  points.slice(1).forEach((p, i) => divide(points[i], p, depth))
  return out
}
const land = (pts) => polygon([...pts, [1220, 810], [-20, 810]])
function mountain(rand, c) {
  const ridge = [
    [-30, 435],
    [95, 355],
    [132, 370],
    [291, 272],
    [315, 277],
    [391, 335],
    [453, 307],
    [504, 333],
    [649, 229],
    [668, 242],
    [784, 155],
    [826, 205],
    [857, 214],
    [908, 289],
    [944, 302],
    [1020, 246],
    [1168, 376],
    [1230, 331],
  ]
  const top = crag(ridge, rand, 0.105, 4)
  let svg = path(land(top), c[5])
  let shadow = '',
    snow = '',
    fissures = '',
    light = '',
    hatch = ''
  // Sharp side-lit faces with smaller notches of exposed rock.
  for (let i = 1; i < top.length; i++) {
    const [x, y] = top[i - 1],
      [u, v] = top[i]
    const side = v > y,
      len = (540 - y) * (0.18 + rand() * 0.55)
    const dx = len * (side ? 0.31 + rand() * 0.28 : -0.64 + rand() * 0.35)
    const tip = [x + dx, y + len]
    const tooth = polygon([
      [x, y],
      [u, v],
      [u + (side ? 15 : -20), v + 42],
      tip,
      [x + dx * 0.6 - 8, y + len * 0.65],
    ])
    if (side) shadow += tooth
    else snow += tooth
  }
  svg += path(snow, c[1]) + path(shadow, c[6])
  for (const [i, base, dist] of [
    [3, 210, 202],
    [6, 119, 191],
    [8, 223, 215],
    [10, 241, 325],
    [12, 130, 213],
    [15, 166, 172],
  ]) {
    const [px, py] = ridge[i]
    const left = top.slice((i - 1) * 16, i * 16 + 1)
    const right = top.slice(i * 16, (i + 1) * 16 + 1)
    const spine = crag(
      [
        [px, py],
        [px + 7, py + dist * 0.23],
        [px - 29, py + dist * 0.45],
        [px - 15, py + dist * 0.48],
        [px - 86, py + dist * 0.82],
        [px - 78, py + dist],
      ],
      rand,
      0.17,
      3,
    )
    const face = crag(
      [
        [px + base, py + dist * 0.97],
        [px + base * 0.72, py + dist * 0.95],
        [px + base * 0.37, py + dist * 0.67],
        [px + base * 0.6, py + dist],
        [px + 13, py + dist * 0.71],
        [px - 78, py + dist],
      ],
      rand,
      0.08,
      3,
    )
    svg += path(
      polygon([
        ...left,
        ...spine,
        [px - base * 0.72, py + dist * 0.91],
        [px - base * 0.28, py + dist * 0.34],
        [px - base * 0.79, py + dist * 0.69],
      ]),
      c[1],
    )
    svg += path(
      polygon([...right, [px + base * 0.5, py + dist * 0.48], ...face, ...spine.slice().reverse()]),
      c[6],
    )
    for (let j = 0; j < 65; j++) {
      const f = rand(),
        [x, y] = spine[Math.floor(f * (spine.length - 1))]
      const l = (0.15 + 0.85 * rand()) * (1 - f) * dist * 0.7,
        dx = l * (rand() * 0.65 + 0.48)
      const x0 = x + (rand() + 0.22) * l * 0.56,
        y0 = y + l * 0.21
      const r = rand() * 0.08 * l
      const shard = polygon([
        [x0, y0],
        [x0 + dx * 0.4, y0 + l * 0.49],
        [x0 + dx * 0.37 - r, y0 + l * 0.51],
        [x0 + dx * 0.75, y0 + l],
        [x0 + dx * 0.19 - r, y0 + l * 0.33],
      ])
      if (rand() > 0.3) fissures += shard
      else light += shard
      const ax = x - rand() * l * 0.35,
        ay = y + l * 0.02
      const tx = ax - l * (0.36 + rand() * 0.48)
      hatch += polygon([
        [ax, ay],
        [tx, ay + l],
        [ax + (tx - ax) * 0.32 - r, ay + l * 0.32],
      ])
    }
  }
  return (
    '<defs><clipPath id="ridge">' +
    path(land(top), 'black') +
    '</clipPath></defs><g clip-path="url(#ridge)">' +
    svg +
    path(fissures, c[7]) +
    path(light, c[5]) +
    path(hatch, c[5]) +
    '</g>'
  )
}
function forest(anchors, rand, fill, height) {
  const ridge = crag(anchors, rand, 0.05, 4)
  let trees = ''
  for (let i = 1; i < ridge.length; i++) {
    const [x, y] = ridge[i - 1],
      [u, v] = ridge[i]
    const n = Math.ceil((u - x) / (height * 0.21))
    for (let j = 0; j < n; j++) {
      const t = j / n,
        cx = x + (u - x) * t,
        cy = y + (v - y) * t + 3
      const h = (0.25 + 0.75 * rand()) * height,
        w = (0.09 + rand() * 0.15) * h
      const shape = [[cx, cy - h]]
      for (let k = 1; k <= 5; k++) {
        shape.push(
          [cx + (w * k) / 5, cy - h + (h * k) / 5],
          [cx + (w * k) / 11, cy - h + (h * (k - 0.4)) / 5],
        )
      }
      shape.push([cx, cy + 3])
      trees += polygon([
        ...shape,
        ...shape
          .slice(1, -1)
          .reverse()
          .map(([a, b]) => [2 * cx - a, b + rand() * 2]),
      ])
    }
  }
  return path(land(ridge) + trees, fill)
}
export function grain() {
  const rand = random(432)
  let white = '',
    black = ''
  for (let i = 0; i < 1750; i++) {
    const p =
      'M' + Math.floor(rand() * 160) + ' ' + Math.floor(rand() * 160) + 'h' + (rand() < 0.9 ? 1 : 2)
    if (i % 2) white += p
    else black += p
  }
  return (
    '<defs><pattern id="grain" width="160" height="160" patternUnits="userSpaceOnUse"><path stroke="white" opacity=".19" d="' +
    white +
    '"/><path stroke="black" opacity=".15" d="' +
    black +
    '"/></pattern></defs><rect width="100%" height="100%" fill="url(#grain)"/>'
  )
}
const cache = new Map()
export function scene(theme) {
  const key = theme
  if (cache.has(key)) return cache.get(key)
  const rand = random(285),
    c = palette(theme),
    night = theme === 'Blue hour'
  let svg = `<rect width="1200" height="800" fill="${c[0]}"/>`
  if (night) {
    for (let i = 0; i < 140; i++)
      svg += `<circle cx="${Math.round(rand() * 1200)}" cy="${Math.round(rand() * 335)}" r="${i % 3 === 0 ? 1.5 : 0.7}" fill="${c[1]}"/>`
  }
  svg += `<circle cx="934" cy="165" r="101" fill="${c[2]}"/>`
  // Long wisps of high cloud, carved out of the sun.
  for (const [x, y, w] of [
    [973, 120, 275],
    [1005, 137, 135],
    [821, 178, 127],
    [846, 190, 53],
    [909, 220, 303],
    [1108, 88, 130],
    [478, 235, 175],
    [10, 268, 170],
  ]) {
    svg += path(
      polygon([
        [x, y],
        [x + w * 0.21, y - 3],
        [x + w * 0.29, y - 8],
        [x + w * 0.44, y - 7],
        [x + w * 0.53, y - 12],
        [x + w * 0.69, y - 7],
        [x + w * 0.73, y - 4],
        [x + w, y],
        [x + w * 0.5, y + 1],
      ]),
      night ? c[0] : c[1],
    )
  }
  for (const [x, y, s] of [
    [703, 138, 1],
    [658, 161, 0.65],
    [737, 97, 0.7],
    [679, 100, 0.42],
  ]) {
    svg += `<path transform="translate(${x} ${y}) scale(${s})" d="M-20 -4Q-7 -5 0 0 Q5 -10 22 -12 Q8 -8 1 5 Q-9 -2 -20 -4Z" fill="${night ? c[1] : c[9]}"/>`
  }
  svg += path(
    land(
      crag(
        [
          [-30, 291],
          [64, 326],
          [189, 268],
          [327, 358],
          [514, 243],
          [671, 307],
          [883, 338],
          [1112, 204],
          [1230, 259],
        ],
        rand,
        0.11,
      ),
    ),
    c[3],
  )
  svg += path(
    land(
      crag(
        [
          [-30, 305],
          [92, 365],
          [218, 300],
          [469, 369],
          [558, 305],
          [829, 352],
          [1062, 315],
          [1230, 228],
        ],
        rand,
        0.12,
      ),
    ),
    c[4],
  )
  svg += mountain(rand, c)
  svg += path(
    land(
      crag(
        [
          [-20, 350],
          [172, 424],
          [290, 366],
          [382, 401],
          [565, 465],
          [798, 369],
          [927, 438],
          [1070, 343],
          [1230, 320],
        ],
        rand,
        0.095,
      ),
    ),
    c[7],
  )
  svg += forest(
    [
      [-20, 384],
      [132, 458],
      [250, 469],
      [396, 518],
      [567, 494],
      [726, 452],
      [958, 501],
      [1230, 376],
    ],
    rand,
    c[8],
    14,
  )
  svg += forest(
    [
      [-20, 488],
      [140, 512],
      [270, 573],
      [535, 628],
      [668, 603],
      [839, 565],
      [1002, 495],
      [1230, 460],
    ],
    rand,
    c[9],
    32,
  )
  svg += forest(
    [
      [-20, 524],
      [74, 573],
      [159, 621],
      [266, 681],
      [900, 766],
      [1122, 605],
      [1230, 586],
    ],
    rand,
    c[9],
    106,
  )

  cache.set(key, svg)
  return svg
}
