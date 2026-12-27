import { frame } from './geometry.js'
import { lengthText, heightText, sizes } from './project.js'
import { scene, palette, grain } from './art.js'

export function escapeText(s) {
  return s
    .toWellFormed()
    .replace(/[\x00-\x08\x0b-\x1f\ufffe\uffff]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
const n = (x) => Number(x.toFixed(2))
export function trace(m, map) {
  return m.lines
    .map((line) =>
      line
        .map((p, i) => {
          const [x, y] = map(p)
          return (i ? 'L' : 'M') + n(x) + ' ' + n(y)
        })
        .join(''),
    )
    .join('')
}
export function profile(m, x, y, w, h, stroke, weight = 3) {
  if (m.high === null) return ''
  const range = m.high - m.low
  let d = '',
    fill = ''
  m.lines.forEach((line, k) => {
    const ds = m.offsets[k]
    const u = (i) => n(x + (w * ds[i]) / m.length)
    const run = line
      .map(
        (p, i) => (i ? 'L' : 'M') + u(i) + ' ' + n(y + h * (range ? (m.high - p[2]) / range : 0.5)),
      )
      .join('')
    d += run
    fill += run + 'L' + u(line.length - 1) + ' ' + (y + h) + 'H' + u(0) + 'Z'
  })
  return `<path d="${fill}" fill="${stroke}" opacity=".14"/><path d="${d}" fill="none" stroke="${stroke}" stroke-linejoin="round" stroke-width="${weight}"/>`
}
function label(x, y, size, content, color, spacing = 2, attrs = '') {
  return `<text x="${x}" y="${y}" font-family="Plex,monospace" font-weight="500" font-size="${size}" letter-spacing="${spacing}" fill="${color}" ${attrs}>${escapeText(content)}</text>`
}
export const summit = 'M0 24 17 0 26 13 34 4 49 24H0ZM9 19H23L17 10ZM23 19H40L34 13 29 19Z'
function compass(x, y, c, angle) {
  return `<g transform="translate(${x} ${y}) rotate(${angle})" fill="${c}">${label(0, -35, 17, 'N', c, 0, 'text-anchor="middle"')}<path d="M0 -28L11 14 0 7 -11 14Z M0 -14V4L6 8Z" fill-rule="evenodd"/><path d="M-24 0h9M15 0h9M0 15v8" stroke="${c}" stroke-width="2"/></g>`
}
function metrics(m, e, w, h, c) {
  const { units } = e
  const labels = [['DISTANCE', lengthText(m.length, units)]]
  if (m.high !== null)
    labels.push(['ASCENT', heightText(m.ascent, units)], ['HIGH POINT', heightText(m.high, units)])
  const base = h - 121
  const span = (w - 128) / (labels.length + (m.high !== null ? 1.4 : 0))
  let svg = `<path d="M64 ${base}H${w - 64}" fill="none" stroke="${c[1]}" opacity=".5" stroke-width="1.5"/>`
  labels.forEach(([title, value], i) => {
    const x = 64 + i * span
    const [amount, unit] = value.split(' ')
    const size = Math.min(49, (span - 40) / (amount.length * 0.48 + 1.03))
    svg += label(x, base + 38, 16, title, c[1], 2.7)
    svg += `<text x="${x}" y="${base + 89}" font-family="Barlow,sans-serif" font-weight="800" font-size="${size}" fill="${c[1]}">${amount}<tspan font-size="26"> ${unit}</tspan></text>`
  })
  if (m.high !== null) svg += profile(m, w - 64 - 1.4 * span, h - 92, 1.4 * span, 60, e.color, 3.2)
  return svg
}
// Measure the actual face for proportions. An explicit SVG textLength bound
// keeps the line within its column if an image viewer substitutes fonts.
let typeMeasure
function titleLayout(text, limit) {
  const size = 136
  if (!typeMeasure && typeof document !== 'undefined')
    typeMeasure = document.createElement('canvas').getContext('2d')
  if (typeMeasure) typeMeasure.font = '800 ' + size + 'px Barlow, Impact, sans-serif'
  const natural = typeMeasure?.measureText(text).width ?? [...text].length * size * 0.55
  const scale = Math.min(1, limit / Math.max(natural, 1))
  return { size: n(size * scale), width: n(Math.min(natural, limit)) }
}
// Only the measured public runs and explicitly displayed design fields enter this renderer.
export function poster(m, e, fonts = '') {
  if (!m.length) throw new Error('No visible track.')
  const [w, h] = sizes[e.format],
    c = palette(e.theme),
    ink = e.theme === 'Blue hour' ? c[1] : c[9]
  const s = w / 1200,
    offset = (h - 800 * s) * 0.54
  const title = e.title.trim().toUpperCase(),
    sub = e.subtitle.trim().toUpperCase()
  const maxWidth = h > w ? w - 128 : 0.52 * w
  const heading = titleLayout(title, h > w ? maxWidth : w * 0.48)
  // Account for full-width glyphs and tracking. Cap long lines in SVG units
  // too, since the exported file can be opened with a different fallback font.
  const subWidth = [...sub].reduce(
    (total, ch) => total + (ch.codePointAt(0) > 255 ? 1.23 : 0.81),
    0,
  )
  const subSize = Math.min(20, maxWidth / Math.max(subWidth, 1))
  const fit = `textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"`
  const sceneY = offset + 800 * s
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Illustrated route poster">${fonts}
 <rect width="${w}" height="${h}" fill="${c[0]}"/><rect y="${sceneY - 1}" width="${w}" height="${h - sceneY + 1}" fill="${c[9]}"/>
 <g transform="translate(0 ${offset}) scale(${s})">${scene(e.theme)}</g>${grain()}
 <path transform="translate(65 47)" d="${summit}" fill="${ink}" fill-rule="evenodd"/>
 ${label(131, 68, 18, 'TRAIL SERIES   /   01', ink, 3.1)}
 <text x="61" y="${h > w ? 211 : 191}" fill="${ink}" font-family="Barlow,Impact,sans-serif" font-weight="800" font-size="${heading.size}" textLength="${heading.width}" lengthAdjust="spacingAndGlyphs">${escapeText(title)}</text>
 ${label(66, h > w ? 262 : 233, subSize, sub, ink, subSize * 0.18, subSize < 20 ? fit : '')}`
  const bottom = h - (e.stats ? 174 : 72)
  const top = offset + 295 * s
  const { map } = frame(
    m,
    { x: w * 0.112, y: top, w: w * 0.776, h: bottom - top },
    e.rotation,
    e.scale / 100,
  )
  const d = trace(m, map)
  const marker = (p, finish) => {
    const [x, y] = map(p)
    return `<circle cx="${n(x)}" cy="${n(y)}" r="13" fill="${finish ? e.color : '#fff8e7'}" stroke="${finish ? '#fff8e7' : c[9]}" stroke-width="4"/><circle cx="${n(x)}" cy="${n(y)}" r="6" fill="${finish ? '#fff8e7' : e.color}"/>`
  }
  svg += `<g stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${d}" stroke="#15212b" opacity=".28" stroke-width="${e.width + 7}"/><path d="${d}" stroke="#fff9e8" stroke-width="${e.width + 4}"/><path d="${d}" stroke="${e.color}" stroke-width="${e.width}"/></g>
 ${marker(m.lines[0][0], false)}${marker(m.lines.at(-1).at(-1), true)}
 ${compass(81, h - (e.stats ? 182 : 76), c[1], e.rotation)}
 ${e.stats ? metrics(m, e, w, h, c) : ''}</svg>`
  return { svg, map, w, h }
}
