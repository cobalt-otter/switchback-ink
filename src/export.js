import { poster, trace } from './poster.js'
import { frame } from './geometry.js'
import { story, lengthText } from './project.js'
import { gpx } from './import.js'

export function download(data, type, name) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export function mapPreview(m) {
  const { map } = frame(m, { x: 24, y: 24, w: 432, h: 226 })
  return `<svg viewBox="0 0 480 274" role="img" aria-label="Visible track segments"><path d="${trace(m, map)}" fill="none" stroke="#db4827" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}
async function raster(image, w, h) {
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0, w, h)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed.'))), 'image/png'),
  )
}
const $ = (id) => document.getElementById(id)
export function showExport(m, e, first = 'png', zoneNotice = '') {
  if (!m.length) return
  const share = $('share'),
    dl = $('download'),
    consent = $('consent'),
    preview = $('preview')
  const { svg, w, h } = poster(m, e, FONT_EMBED)
  const image = new Image()
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  image.src = url
  image.alt = 'Public poster'
  const text = story(m, e)
  const buttons = [...share.querySelectorAll('[data-kind]')]
  let kind
  function show(next) {
    kind = next
    for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.kind === kind)
    consent.checked = false
    consent.parentElement.hidden = kind !== 'gpx'
    consent.onchange = () => {
      dl.disabled = !consent.checked
    }
    dl.disabled = kind === 'gpx'
    dl.textContent = 'Download ' + (kind === 'story' ? 'TXT' : kind.toUpperCase())
    $('download-error').textContent = ''
    $('warning').textContent =
      kind === 'gpx'
        ? 'Exact coordinates can reveal places. Times, elevation and metadata are stripped. Some apps reconnect separate segments.'
        : 'Route shapes and your own text can identify places. Check the preview before sharing.'
    if (zoneNotice) $('warning').textContent = zoneNotice + ' ' + $('warning').textContent
    if (kind === 'story') {
      const pre = document.createElement('pre')
      pre.textContent = text
      preview.replaceChildren(pre)
      $('file-detail').textContent = 'Plain text · Title, subtitle, notes and enabled statistics'
    } else if (kind === 'gpx') {
      preview.innerHTML = mapPreview(m)
      $('file-detail').textContent =
        lengthText(m.length, e.units) +
        ' · ' +
        m.lines.length +
        ' segment(s) · ' +
        m.count.toLocaleString('en-US') +
        ' points'
    } else {
      preview.replaceChildren(image)
      $('file-detail').textContent =
        kind === 'png'
          ? `${3 * w} × ${3 * h} px · High resolution`
          : 'Scalable vector · Embedded Latin fonts'
    }
  }
  for (const b of buttons) b.onclick = () => show(b.dataset.kind)
  dl.onclick = async () => {
    try {
      if (kind === 'png') {
        dl.disabled = true
        const blob = await raster(image, w * 3, h * 3)
        download(blob, 'image/png', 'trail-poster.png')
      } else if (kind === 'svg') download(svg, 'image/svg+xml', 'trail-poster.svg')
      else if (kind === 'gpx' && consent.checked)
        download(gpx(m), 'application/gpx+xml', 'public-track.gpx')
      else if (kind === 'story') download(text, 'text/plain', 'trail-story.txt')
    } catch {
      $('download-error').textContent = 'Export failed. Try vector SVG, or use another browser.'
    } finally {
      dl.disabled = kind === 'gpx' && !consent.checked
    }
  }
  share.onclose = () => {
    URL.revokeObjectURL(url)
    preview.replaceChildren()
    dl.onclick = null
    for (const b of buttons) b.onclick = null
  }
  show(first)
  share.showModal()
}
