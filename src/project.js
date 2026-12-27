import { validate } from './import.js'
import { measure, at } from './geometry.js'

export const themes = ['Alpenglow', 'Blue hour', 'Juniper', 'Ochre']
export const sizes = { Landscape: [1200, 800], Portrait: [960, 1200], Square: [1080, 1080] }
export const defaults = () => ({
  title: 'Silver Pass',
  subtitle: 'Larch Range  /  Alpine traverse',
  notes: '',
  theme: themes[0],
  format: 'Landscape',
  color: '#ff5126',
  width: 7,
  scale: 94,
  rotation: 0,
  stats: true,
  units: 'km',
  track: 0,
  start: 0,
  end: 0,
  zones: [],
})
// Treat pasted control characters the same on input, save and restore. This
// also recovers version 1 files produced before this normalization existed.
export function cleanText(key, value) {
  const text = value
    .toWellFormed()
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\ufffe\uffff]/gu, ' ')
  return key === 'notes' ? text : text.replace(/[\n\t]/g, ' ')
}
const textFields = ['title', 'subtitle', 'notes']
function normalizeText(edit) {
  const copy = { ...edit }
  for (const key of textFields) copy[key] = cleanText(key, copy[key])
  return copy
}
export const maxTrim = 1e11
export const validTrim = (n) => Number.isInteger(n) && n >= 0 && n <= maxTrim
export function save(tracks, edit) {
  if (!validTrim(edit.start) || !validTrim(edit.end))
    throw new Error('Correct the trim before saving.')
  return JSON.stringify({ switchbackInk: 1, tracks, edit: normalizeText(edit) })
}
export function open(text) {
  const doc = JSON.parse(text)
  if (doc?.switchbackInk !== 1) throw new Error('Unsupported project version.')
  const tracks = validate(doc.tracks),
    e = doc.edit
  const int = (n, a, b) => Number.isInteger(n) && n >= a && n <= b
  const str = (s, n) => typeof s === 'string' && s.length <= n
  if (
    !e ||
    !str(e.title, 42) ||
    !str(e.subtitle, 64) ||
    !str(e.notes, 1200) ||
    !themes.includes(e.theme) ||
    !Object.keys(sizes).includes(e.format) ||
    typeof e.color !== 'string' ||
    !/^#[0-9a-f]{6}$/i.test(e.color) ||
    !int(e.width, 3, 14) ||
    !int(e.scale, 45, 100) ||
    !int(e.rotation, -180, 180) ||
    typeof e.stats !== 'boolean' ||
    !['km', 'mi'].includes(e.units) ||
    !int(e.track, 0, tracks.length) ||
    !validTrim(e.start) ||
    !validTrim(e.end) ||
    !Array.isArray(e.zones) ||
    e.zones.length > 8 ||
    !e.zones.every(
      (z) =>
        int(z?.radius, 10, 5000) &&
        Array.isArray(z.center) &&
        z.center.length === 2 &&
        z.center.every(Number.isFinite) &&
        Math.abs(z.center[0]) <= 180 &&
        Math.abs(z.center[1]) <= 85.1,
    )
  )
    throw new Error('Invalid project controls or privacy settings. No changes made.')
  const edit = Object.fromEntries(Object.keys(defaults()).map((k) => [k, e[k]]))
  edit.zones = e.zones.map(({ center, radius }) => ({ center, radius }))
  return { tracks, edit: normalizeText(edit) }
}
export class History {
  constructor(edit) {
    this.edit = edit
    this.past = []
    this.future = []
  }
  set(patch, group) {
    if (!group || group !== this.group) {
      this.past.push(this.edit)
      if (this.past.length > 80) this.past.shift()
    }
    this.group = group
    this.edit = { ...this.edit, ...patch }
    this.future = []
  }
  finish() {
    this.group = null
  }
  get canUndo() {
    return !!this.past.length
  }
  get canRedo() {
    return !!this.future.length
  }
  undo() {
    this.finish()
    if (!this.canUndo) return
    this.future.push(this.edit)
    this.edit = this.past.pop()
  }
  redo() {
    this.finish()
    if (!this.canRedo) return
    this.past.push(this.edit)
    this.edit = this.future.pop()
  }
}

export const horizontal = (n, units) => n / (units === 'km' ? 1000 : 1609.344)
export function lengthText(n, units) {
  const x = horizontal(n, units)
  if (x < 0.1) return heightText(n, units)
  return x.toFixed(x < 10 ? 2 : 1) + ' ' + units
}
export function heightText(n, units) {
  if (n === null) return '—'
  return (
    Math.round(n * (units === 'km' ? 1 : 3.28084)).toLocaleString('en-US') +
    (units === 'km' ? ' m' : ' ft')
  )
}
export function milestones(m, units) {
  if (!m.length || m.high === null) return []
  return [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const distance = m.length * t
    return {
      distance,
      along: lengthText(distance, units),
      height: heightText(at(m, distance)[2], units),
    }
  })
}
export function story(m, { title, subtitle, notes, units, stats }) {
  const out = [title.trim() || 'Untitled trail', subtitle.trim()]
  if (notes.trim()) out.push('', notes.trim())
  if (stats && m.length) {
    const summary = (section) =>
      [
        lengthText(section.length, units),
        ...(section.high === null
          ? []
          : [
              heightText(section.ascent, units) + ' ascent',
              heightText(section.high, units) + ' high point',
            ]),
      ].join('  ·  ')
    out.push('', summary(m))
    if (m.high !== null) {
      out.push('', 'Elevation along the route')
      for (const point of milestones(m, units)) out.push(point.along + '  ·  ' + point.height)
    }
    if (m.lines.length > 1) {
      out.push('', 'Visible sections')
      m.lines.forEach((line, i) => out.push(i + 1 + '. ' + summary(measure([line]))))
    }
  }
  return out.join('\n').trim()
}

// Draw a fictional traverse on a local grid. Coordinates are generated, never recorded.
export function example() {
  const anchors = [
    [0, 210],
    [60, 193],
    [84, 163],
    [59, 154],
    [111, 134],
    [94, 110],
    [157, 119],
    [194, 97],
    [175, 71],
    [203, 62],
    [192, 44],
    [232, 54],
    [287, 22],
    [316, 33],
    [325, 8],
    [368, 0],
    [400, 26],
    [391, 58],
    [448, 81],
    [411, 101],
    [488, 114],
    [472, 129],
    [508, 132],
    [548, 174],
    [609, 183],
    [637, 157],
    [621, 138],
    [684, 125],
    [662, 108],
    [728, 84],
    [719, 51],
    [781, 36],
    [809, 51],
    [853, 38],
  ]
  const heights = [
    1512, 1698, 1680, 1970, 2150, 2125, 2305, 2280, 2528, 2425, 2360, 2140, 2190, 1950, 1890, 1705,
    1770, 1875, 1815, 1920, 2060, 1990, 2090,
  ]
  const points = []
  for (let i = 0; i <= 660; i++) {
    const t = i / 660,
      u = t * (anchors.length - 1),
      j = Math.min(anchors.length - 2, Math.floor(u)),
      f = u - j
    const xy = anchors[j].map(
      (v, d) =>
        v +
        (anchors[j + 1][d] - v) * f +
        Math.sin(f * Math.PI) *
          (4 * Math.sin(61 * t + 7 * d) +
            3 * Math.sin(332 * t + 2 * d) +
            1.4 * Math.sin(665 * t + d)),
    )
    const z = t * (heights.length - 1),
      k = Math.min(heights.length - 2, Math.floor(z))
    const h =
      heights[k] +
      (heights[k + 1] - heights[k]) * (z - k) +
      12 * Math.sin(142 * t) +
      8 * Math.sin(233 * t) +
      4 * Math.sin(712 * t)
    points.push(
      `<trkpt lat="${(41 - xy[1] * 0.000096).toFixed(7)}" lon="${(-32 + xy[0] * 0.0001272).toFixed(7)}"><ele>${h.toFixed(1)}</ele></trkpt>`,
    )
  }
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="Switchback Ink"><trk><name>Silver Pass • synthetic</name><trkseg>\n' +
    points.join('\n') +
    '\n</trkseg></trk></gpx>\n'
  )
}
