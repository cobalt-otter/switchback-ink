import { parse, maxBytes } from './import.js'
import { at, measure, nearest, frame, publish } from './geometry.js'
import {
  cleanText,
  validTrim,
  defaults,
  themes,
  sizes,
  example,
  History,
  open,
  save,
  lengthText,
  heightText,
  horizontal,
  milestones,
} from './project.js'
import { scene } from './art.js'
import { mapChoices, zonePosition } from './zones.js'
import { poster, profile, trace } from './poster.js'
import { icon } from './icons.js'
import { download, showExport } from './export.js'

const $ = (id) => document.getElementById(id)
const all = (selector) => [...document.querySelectorAll(selector)]
const click = (id, fn) => $(id).addEventListener('click', fn)
const pressed = (el, value) => el.setAttribute('aria-pressed', String(value))
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
const strokeColors = ['#ff5126', '#efba36', '#42ad91', '#4484d6', '#162f43', '#fff7e2']
const colorNames = ['Vermilion', 'Saffron', 'Jade', 'Blue', 'Midnight', 'Cream']
let history, tracks, raw, visible, drawing, mapFrame
let sample = false,
  zoom = 1,
  selected = 0,
  cursor = 0,
  tab = 'design',
  toastTimer
const edit = () => history.edit
function notify(message) {
  $('toast').textContent = message
  $('toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('toast').hidden = true), 4400)
}
function setRange(id, value, max = null) {
  const el = $(id)
  if (max !== null) el.max = max
  el.value = value
  const fraction = (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min) || 1)
  el.style.setProperty('--fill', fraction * 100 + '%')
}
function controls() {
  for (const i of all('[data-icon]')) i.outerHTML = icon(i.dataset.icon)
  $('notices').textContent = CREDITS
  for (const theme of themes) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="350 10 850 635">' + scene(theme) + '</svg>'
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const b = document.createElement('button')
    b.dataset.theme = theme
    b.innerHTML = `<img alt="" src="${url}"><span>${icon('check')}</span>${theme}`
    b.onclick = () => change({ theme })
    $('themes').append(b)
  }
  for (const format of Object.keys(sizes)) {
    const b = document.createElement('button')
    b.dataset.format = format
    b.innerHTML = icon(format.toLowerCase()) + format
    b.onclick = () => {
      zoom = 1
      change({ format })
    }
    $('formats').append(b)
  }
  $('colors').innerHTML =
    strokeColors
      .map(
        (color, i) =>
          `<button data-color="${color}" style="background:${color}" title="${colorNames[i]}" aria-label="${colorNames[i]}"></button>`,
      )
      .join('') +
    '<label id="custom" title="Custom route color"><input type="color" id="color" aria-label="Custom route color"></label>'
  for (const b of all('[data-color]')) b.onclick = () => change({ color: b.dataset.color })
  $('trims').innerHTML = ['start', 'end']
    .map(
      (id, i) =>
        `<div class="row control"><label for="${id}">${i ? 'End' : 'Start'}</label><input type="range" min="0" id="${id}-range" aria-label="${id} trim in metres"><input type="text" id="${id}" inputmode="numeric" required pattern="[0-9]+" autocomplete="off" class="trim-distance" aria-describedby="trim-help"></div>`,
    )
    .join('')
  for (const b of all('[data-unit]')) b.onclick = () => change({ units: b.dataset.unit })
  for (const b of all('[data-tab]')) b.onclick = () => switchTab(b.dataset.tab)
  for (const key of [
    'title',
    'subtitle',
    'notes',
    'color',
    'width',
    'scale',
    'rotation',
    'start',
    'end',
    'stats',
    'track',
  ]) {
    const input = $(key)
    input.oninput = () => {
      let value = input.type === 'checkbox' ? input.checked : input.value
      if (['range', 'select-one'].includes(input.type)) value = Number(value)
      if (key === 'start' || key === 'end') {
        // Preserve invalid drafts in history. They cannot fall back to a prior
        // value on blur, tab switches, undo, or unrelated edits.
        if (/^[0-9]+$/.test(value) && validTrim(Number(value))) value = Number(value)
      } else if (['title', 'subtitle', 'notes'].includes(key)) {
        value = cleanText(key, value)
        if (input.value !== value) input.value = value
      }
      change({ [key]: value }, key)
    }
    input.onchange = () => history.finish()
  }
  for (const key of ['start', 'end']) {
    $(key + '-range').oninput = (event) => change({ [key]: Number(event.target.value) }, key)
    $(key + '-range').onchange = () => history.finish()
  }
  click('reset-frame', () => change({ scale: 94, rotation: 0 }))
  click('reset-privacy', () => change({ start: 0, end: 0, zones: [] }))
  click('adjust', () => {
    if (document.body.classList.contains('focus')) focus()
    switchTab('privacy')
    document.querySelector('#trims [aria-invalid="true"]')?.focus()
  })
  click('add-zone', () => addZone(at(raw, raw.length / 2)))
  click('undo', () => undo(false))
  click('redo', () => undo(true))
  click('focus', focus)
  click('fit', () => zoomTo(1))
  click('less', () => zoomTo(zoom - 0.25))
  click('more', () => zoomTo(zoom + 0.25))
  const share = (kind) => showExport(visible, edit(), kind, $('zone-notice').textContent)
  click('export', () => share('png'))
  click('read-story', () => share('story'))
  click('endpoint-cancel', () => $('endpoint-choice').close())
  new ResizeObserver(resize).observe($('viewport'))
}
function switchTab(next) {
  tab = next
  for (const b of all('[data-tab]')) {
    const active = b.dataset.tab === next
    pressed(b, active)
    $(b.dataset.tab).hidden = !active
  }
  document.querySelector('.inspector').scrollTop = 0
  if (tab === 'privacy') renderZones()
}
function setSource(input, initial, isSample = false) {
  $('endpoint-choice').close()
  tracks = input
  sample = isSample
  history = new History(initial)
  zoom = 1
  selected = 0
  $('sample-flag').hidden = !sample
  $('track-field').hidden = tracks.length < 2
  $('track').innerHTML =
    '<option value="0">All tracks</option>' +
    tracks.map((_, i) => `<option value="${i + 1}">Track ${i + 1}</option>`).join('')
  switchTab('design')
  refresh()
}
function loadExample() {
  setSource(
    parse(example()),
    {
      ...defaults(),
      notes:
        'The last switchback opened onto a ridge of pale stone. From the pass, we could see the trail curling back through the larches.',
    },
    true,
  )
}
function change(patch, group) {
  const before = edit()
  if (Object.keys(patch).every((k) => patch[k] === before[k])) return
  history.set(patch, group)
  refresh(before)
}
function undo(redo) {
  if (redo) history.redo()
  else history.undo()
  refresh()
}
function refresh(previous) {
  const e = edit(),
    sourceChanged = !previous || previous.track !== e.track
  if (sourceChanged) {
    raw = measure(e.track ? tracks[e.track - 1] : tracks.flat())
    mapFrame = frame(raw, { x: 27, y: 25, w: 376, h: 150 })
  }
  const changed =
    sourceChanged ||
    e.start !== previous.start ||
    e.end !== previous.end ||
    e.zones !== previous.zones
  const invalid = !validTrim(e.start) || !validTrim(e.end)
  if (changed) visible = invalid ? measure([]) : publish(raw, e)
  $('trim-error').hidden = !invalid
  const tooShort = !invalid && !visible.length && !e.start && !e.end && !e.zones.length
  $('adjust').hidden = tooShort
  $('save').disabled = invalid
  $('empty').querySelector('h2').textContent = invalid ? 'Check trim distances' : 'No visible route'
  $('empty').querySelector('p').textContent = invalid
    ? 'Preview and export are paused until you correct the highlighted fields.'
    : tooShort
      ? 'No edge reaches 1 mm at GPX precision. Try a longer route.'
      : 'Reduce a trim or move an exclusion zone.'
  $('project-title').textContent = e.title.trim() || 'Untitled trail'
  $('project').setAttribute('aria-label', 'Project menu · ' + $('project-title').textContent)
  $('undo').disabled = !history.canUndo
  $('redo').disabled = !history.canRedo
  for (const key of ['title', 'subtitle', 'notes', 'track', 'color']) {
    if ($(key).value !== String(e[key])) $(key).value = e[key]
  }
  for (const b of all('[data-theme],[data-unit],[data-format],[data-color]')) {
    const [name] = Object.keys(b.dataset)
    pressed(b, b.dataset[name] === e[name === 'unit' ? 'units' : name])
  }
  const custom = !strokeColors.includes(e.color)
  $('custom').classList.toggle('chosen', custom)
  $('custom').style.setProperty('--custom', custom ? e.color : 'white')
  $('stats').checked = e.stats
  for (const [key, suffix] of [
    ['width', ' px'],
    ['scale', '%'],
    ['rotation', '°'],
  ]) {
    setRange(key, e[key])
    document.querySelector('output[for="' + key + '"]').value = e[key] + suffix
  }
  for (const key of ['start', 'end']) {
    const valid = validTrim(e[key])
    $(key).setAttribute('aria-invalid', String(!valid))
    $(key).setAttribute('aria-describedby', valid ? 'trim-help' : 'trim-error')
    if ($(key).value !== String(e[key])) $(key).value = e[key]
    setRange(key + '-range', valid ? e[key] : $(key + '-range').value, Math.ceil(raw.length))
  }
  $('active-dot').hidden = !(invalid || e.zones.length || e.start || e.end)
  $('reset-privacy').disabled = $('active-dot').hidden
  $('retained').textContent = invalid
    ? 'Correct the trim distances to see the public track.'
    : lengthText(visible.length, e.units) +
      ' of ' +
      lengthText(raw.length, e.units) +
      ' visible · ' +
      visible.lines.length +
      ' segment' +
      (visible.lines.length === 1 ? '' : 's')
  if (changed || previous.units !== e.units) renderZones()
  if (changed || previous.units !== e.units || previous.stats !== e.stats) {
    const list = e.stats ? milestones(visible, e.units) : []
    $('chapters').innerHTML = list.length ? '<h3>Elevation along the route</h3>' : ''
    for (const point of list) {
      const button = document.createElement('button')
      button.innerHTML =
        icon('target', 15) + '<span>' + point.along + '</span><span>' + point.height + '</span>'
      button.onclick = () => scrub(point.distance)
      $('chapters').append(button)
    }
  }
  $('sheet').hidden = !visible.length
  $('empty').hidden = !!visible.length
  $('read-story').disabled = $('export').disabled = !visible.length
  renderPoster()
  if (changed || previous.units !== e.units) renderChart()
  hideCursor()
}
function renderPoster() {
  drawing = visible.length ? poster(visible, edit()) : null
  $('print').innerHTML = drawing?.svg || ''
  resize()
}
function zoomTo(value) {
  zoom = clamp(value, 0.5, 3)
  resize()
  const view = $('viewport')
  view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2
  view.scrollTop = (view.scrollHeight - view.clientHeight) / 2
}
function resize() {
  const view = $('viewport'),
    s = getComputedStyle(view)
  $('fit').textContent = zoom === 1 ? 'Fit' : Math.round(zoom * 100) + '%'
  $('less').disabled = !drawing || zoom <= 0.5
  $('more').disabled = !drawing || zoom >= 3
  if (!drawing) return
  const x = view.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
  const y = view.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)
  const scale = Math.min(x / drawing.w, y / drawing.h) * zoom
  $('sheet').style.width = drawing.w * scale + 'px'
  $('sheet').style.height = drawing.h * scale + 'px'
}
function focus() {
  const state = document.body.classList.toggle('focus')
  $('focus').innerHTML = icon(state ? 'shrink' : 'expand')
  $('focus').setAttribute('aria-label', state ? 'Exit focus mode' : 'Focus mode')
  if (state) window.scrollTo(0, 0)
  zoomTo(1)
}

function renderChart() {
  const m = visible,
    u = edit().units
  cursor = 0
  $('profile').tabIndex = m.length ? 0 : -1
  $('profile').setAttribute('aria-valuenow', '0')
  $('profile').removeAttribute('aria-valuetext')
  $('summary').innerHTML = m.length
    ? `<span>${icon('route')}${lengthText(m.length, u)}</span>` +
      (m.high === null
        ? ''
        : `<span title="Ascent">${icon('ascent')}${heightText(m.ascent, u)}</span>`)
    : ''
  if (!m.length) {
    $('chart').replaceChildren()
    return
  }
  const parts = [0, 0.5, 1]
  let html =
    m.high === null
      ? '<div class="missing">Elevation unavailable · Scrub by distance</div>'
      : parts
          .map(
            (t) =>
              `<div class="grid" style="top:${t * 100}%"></div><span class="level" style="top:${t * 100}%">${heightText(m.high - (m.high - m.low) * t, u)}</span>`,
          )
          .join('')
  const dx = horizontal(m.length, u)
  const step = dx > 0 ? 10 ** Math.floor(Math.log10(dx / 4)) : 1
  const gap = step * [1, 2, 2.5, 5, 10].find((n) => n * step >= dx / 6)
  const labels = [0]
  for (let x = gap; x < dx * 0.86; x += gap) labels.push(x / dx)
  labels.push(1)
  html += labels
    .map(
      (t) =>
        `<span class="tick" style="left:${t * 100}%">${t === 0 ? '0' : Number((t * dx).toPrecision(3))}${t === 1 ? ' ' + u : ''}</span>`,
    )
    .join('')
  const svg = profile(m, 0, 0, 1000, 100, '#e45029', 2.2)
  $('chart').innerHTML =
    html + '<svg viewBox="0 0 1000 100" preserveAspectRatio="none">' + svg + '</svg>'
}
function hideCursor() {
  $('cursor').hidden = $('rule').hidden = $('reading').hidden = true
  $('summary').hidden = false
}
function scrub(d) {
  if (!drawing) return
  cursor = clamp(d, 0, visible.length)
  const p = at(visible, cursor),
    [x, y] = drawing.map(p),
    fraction = cursor / visible.length
  $('cursor').hidden = $('rule').hidden = $('reading').hidden = false
  $('summary').hidden = true
  $('cursor').style.left = (x / drawing.w) * 100 + '%'
  $('cursor').style.top = (y / drawing.h) * 100 + '%'
  $('rule').style.left = fraction * 100 + '%'
  const t =
    visible.high === null || visible.high === visible.low
      ? 0.5
      : (visible.high - p[2]) / (visible.high - visible.low)
  $('rule').style.setProperty('--y', t * 100 + '%')
  const read =
    lengthText(cursor, edit().units) +
    (visible.high !== null ? '  ·  ' + heightText(p[2], edit().units) : '')
  $('reading').textContent = read
  $('profile').setAttribute('aria-valuenow', (100 * fraction).toFixed(2))
  $('profile').setAttribute('aria-valuetext', read)
}
function pointer(el, fn, done) {
  let active = false
  el.onpointerdown = (evt) => {
    if (!evt.isPrimary || evt.button !== 0) return
    active = true
    el.setPointerCapture(evt.pointerId)
    fn(evt)
  }
  el.onpointermove = (evt) => {
    if (evt.isPrimary && (active || (!done && evt.pointerType === 'mouse'))) fn(evt)
  }
  el.onpointerup =
    el.onpointercancel =
    el.onlostpointercapture =
      (evt) => {
        if (!evt.isPrimary) return
        if (active && done) done(evt)
        active = false
      }
  if (!done)
    el.onpointerleave = (evt) => {
      if (!active && evt.pointerType === 'mouse') hideCursor()
    }
}
function interactions() {
  pointer($('profile'), (evt) => {
    const box = $('profile').getBoundingClientRect()
    scrub(((evt.clientX - box.x) / box.width) * visible.length)
  })
  pointer($('print'), (evt) => {
    if (!drawing) return
    const box = $('sheet').getBoundingClientRect()
    scrub(
      nearest(
        visible,
        drawing.map,
        ((evt.clientX - box.x) * drawing.w) / box.width,
        ((evt.clientY - box.y) * drawing.h) / box.height,
      ),
    )
  })
  $('profile').onkeydown = (evt) => {
    const step = visible.length * (evt.shiftKey ? 0.1 : 0.01)
    const pos = {
      ArrowLeft: cursor - step,
      ArrowRight: cursor + step,
      ArrowUp: cursor + step,
      ArrowDown: cursor - step,
      Home: 0,
      End: visible.length,
    }
    if (Object.hasOwn(pos, evt.key)) {
      evt.preventDefault()
      scrub(pos[evt.key])
    }
  }
  $('profile').onblur = hideCursor
  document.addEventListener('keydown', (evt) => {
    if (document.querySelector('dialog[open]')) return
    if (evt.key === 'Escape') {
      menu(false)
      hideCursor()
      if (document.body.classList.contains('focus')) focus()
    }
    if (evt.target.matches('input:not([type=range]),textarea,select')) return
    if (evt.ctrlKey || evt.metaKey) {
      const k = evt.key.toLowerCase()
      if (k === 'z' || k === 'y') {
        evt.preventDefault()
        undo(k === 'y' || evt.shiftKey)
      }
    } else if (evt.key === 'f' && !evt.altKey) focus()
  })
}
function addZone(point) {
  if (edit().zones.length >= 8) return
  selected = edit().zones.length
  change({ zones: [...edit().zones, { center: point.slice(0, 2), radius: 250 }] })
}
function updateZone(i, patch, key) {
  selected = i
  const zones = edit().zones.slice()
  zones[i] = { ...zones[i], ...patch }
  change({ zones }, key)
}
function moveZone(point) {
  if (!edit().zones.length) addZone(point)
  else updateZone(selected, { center: point.slice(0, 2) })
}
function renderZones() {
  const zones = edit().zones
  selected = clamp(selected, 0, Math.max(0, zones.length - 1))
  $('add-zone').disabled = zones.length >= 8
  const { map, ratio } = mapFrame
  $('zone-map').innerHTML =
    `<svg viewBox="0 0 430 200" aria-hidden="true"><path d="${trace(raw, map)}" fill="none" stroke="#9a9e9b" stroke-width="3.6" stroke-dasharray="6 4"/><path d="${trace(visible, map)}" fill="none" stroke="#233e4b" stroke-width="4" stroke-linejoin="round"/>` +
    zones
      .map(({ center, radius }, i) => {
        const [x, y] = map(center),
          c = i === selected ? '#d54721' : '#864727'
        return `<circle cx="${x}" cy="${y}" r="${radius * ratio}" fill="${c}" fill-opacity=".22" stroke="${c}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="5" fill="${c}"/><text x="${x + 8}" y="${y - 10}" font-size="16" fill="${c}">${i + 1}</text>`
      })
      .join('') +
    '<g id="zone-guide" visibility="hidden" pointer-events="none" stroke="#a33214"><circle fill="#f4542433" stroke-width="2"/><circle r="5" fill="#f45424" stroke="white" stroke-width="2"/></g></svg>'
  if ($('zones').children.length !== zones.length) {
    $('zones').innerHTML = zones
      .map(
        (_, i) =>
          `<div class="zone" role="group" aria-label="Zone ${i + 1}">
 <div class="row"><button class="select-zone">${icon('target')}Zone ${i + 1}</button>
 <button class="remove-zone" aria-label="Remove zone ${i + 1}">${icon('close', 16)}</button></div>
 <div class="row"><label for="radius${i}">Radius</label><input type="range" min="10" max="5000" step="1" id="radius${i}"><output id="radius-label${i}"></output></div>
 <div class="row position"><label for="position${i}">Along</label><input type="range" min="0" max="10000" id="position${i}"><output id="position-label${i}"></output></div>
 <div class="row anchors">
 <button class="zone-start" aria-label="Move zone ${i + 1} to Start">Start</button>
 <button class="zone-finish" aria-label="Move zone ${i + 1} to Finish">Finish</button>
 </div></div>`,
      )
      .join('')
    all('.zone').forEach((el, i) => {
      el.querySelector('.select-zone').onclick = () => {
        selected = i
        renderZones()
      }
      el.querySelector('.remove-zone').onclick = () =>
        change({ zones: edit().zones.filter((_, j) => i !== j) })
      $('radius' + i).oninput = (e) => updateZone(i, { radius: +e.target.value }, 'radius' + i)
      const position = $('position' + i)
      const anchor = (finish) => {
        const point = finish ? raw.lines.at(-1).at(-1) : raw.lines[0][0]
        updateZone(i, { center: point.slice(0, 2) })
      }
      el.querySelector('.zone-start').onclick = () => anchor(false)
      el.querySelector('.zone-finish').onclick = () => anchor(true)
      position.onkeydown = (evt) => {
        // Native ranges emit no input event when already at their limit.
        if (evt.key !== 'Home' && evt.key !== 'End') return
        evt.preventDefault()
        if (!evt.repeat) anchor(evt.key === 'End')
      }
      position.oninput = () => {
        const fraction = position.valueAsNumber / 10000
        updateZone(i, { center: at(raw, raw.length * fraction).slice(0, 2) }, 'position' + i)
      }
      // A direct tap on an unchanged thumb is a placement. A click
      // forwarded from the label only requests focus.
      position.onpointerup = (evt) => {
        if (evt.isPrimary && evt.button === 0 && el.classList.contains('off-track')) {
          position.oninput()
          history.finish()
        }
      }
      el.onchange = () => history.finish()
    })
  }
  const off = []
  all('.zone').forEach((el, i) => {
    el.classList.toggle('current', selected === i)
    pressed(el.querySelector('.select-zone'), selected === i)
    const { radius, center } = zones[i]
    const { start, finish, offTrack, along } = zonePosition(raw, map, center)
    if (offTrack) off.push(i + 1)
    el.classList.toggle('off-track', offTrack)
    pressed(el.querySelector('.zone-start'), start)
    pressed(el.querySelector('.zone-finish'), finish)
    const position = offTrack
      ? 'Off track'
      : start && finish
        ? 'Both ends'
        : lengthText(along, edit().units)
    setRange('radius' + i, radius)
    setRange('position' + i, Math.round((along / raw.length) * 10000))
    $('radius' + i).setAttribute('aria-valuetext', radius + ' metres')
    $('radius-label' + i).value = radius + ' m'
    $('position-label' + i).value = position
    $('position' + i).setAttribute(
      'aria-valuetext',
      offTrack ? 'Off track. Home moves to Start, End moves to Finish.' : position,
    )
  })
  const notice =
    off.length === 0
      ? ''
      : (off.length === 1 ? 'Zone ' + off[0] + ' is' : 'Zones ' + off.join(', ') + ' are') +
        ' centred off track. Check which sections remain visible.'
  if ($('zone-notice').textContent !== notice) $('zone-notice').textContent = notice
}
// Ambiguous map taps do not change the current zone or its undo history.
// Paginate dense collections instead of mounting thousands of controls.
function chooseEndpoint(choices) {
  const dialog = $('endpoint-choice'),
    list = $('endpoint-list')
  // The tap that opens the dialog can synthesize a click on whichever
  // control appears under that finger. Require a new pointer gesture inside
  // the dialog. Keyboard and assistive activations have a click count of zero.
  const guard = new AbortController()
  const capture = { capture: true, signal: guard.signal }
  let armed = false
  dialog.addEventListener(
    'pointerdown',
    (event) => {
      if (event.isPrimary && event.button === 0) armed = true
    },
    capture,
  )
  dialog.addEventListener(
    'click',
    (event) => {
      if (!armed && event.detail > 0) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    },
    capture,
  )
  const size = 8
  let page = 0
  function render() {
    const buttons = choices.slice(page * size, (page + 1) * size).map(({ point, label }) => {
      const button = document.createElement('button')
      button.className = 'btn'
      button.textContent = label
      button.onclick = () => {
        dialog.close()
        moveZone(point)
      }
      return button
    })
    list.replaceChildren(...buttons)
    $('endpoint-prev').disabled = !page
    $('endpoint-next').disabled = (page + 1) * size >= choices.length
    $('endpoint-page').textContent = page + 1 + ' / ' + Math.ceil(choices.length / size)
  }
  $('endpoint-pages').hidden = choices.length <= size
  $('endpoint-prev').onclick = () => {
    page--
    render()
    list.firstElementChild.focus()
  }
  $('endpoint-next').onclick = () => {
    page++
    render()
    list.firstElementChild.focus()
  }
  dialog.onclose = () => {
    guard.abort()
    list.replaceChildren()
    $('endpoint-prev').onclick = $('endpoint-next').onclick = null
    dialog.onclose = null
  }
  render()
  dialog.showModal()
}

let gesture
pointer(
  $('zone-map'),
  (evt) => {
    const ctm = $('zone-map').querySelector('svg').getScreenCTM()
    if (!ctm) return
    const { x, y } = new DOMPoint(evt.clientX, evt.clientY).matrixTransform(ctm.inverse())
    const choices = mapChoices(raw, mapFrame.map, x, y, ctm)
    // Preview the gesture only. A cancelled or ambiguous drag must not move
    // an existing exclusion zone to an intermediate location.
    const guide = $('zone-guide')
    const [u, v] = choices.length === 1 ? mapFrame.map(choices[0].point) : [x, y]
    guide.setAttribute('transform', 'translate(' + u + ' ' + v + ')')
    guide.firstElementChild.setAttribute(
      'r',
      (edit().zones[selected]?.radius ?? 250) * mapFrame.ratio,
    )
    guide.setAttribute('visibility', 'visible')
    gesture = { choices, guide }
  },
  (evt) => {
    const pick = gesture
    gesture = null
    if (!pick || !pick.guide.isConnected) return
    pick.guide.setAttribute('visibility', 'hidden')
    if (evt.type !== 'pointerup') return
    if (pick.choices.length === 1) moveZone(pick.choices[0].point)
    else chooseEndpoint(pick.choices)
  },
)
function menu(show) {
  $('project-list').hidden = !show
  $('project').setAttribute('aria-expanded', String(show))
}
async function importFile(file) {
  if (!file) return
  try {
    if (file.size > maxBytes) throw new Error('Choose a file up to 16 MiB.')
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    const isProject = /\.ink\.json$/i.test(file.name) || /^\s*\{\s*"switchbackInk"\s*:/.test(raw)
    if (isProject) {
      const { tracks, edit } = open(raw)
      setSource(tracks, edit)
      notify('Private project opened.')
    } else {
      const tracks = parse(raw)
      setSource(tracks, { ...defaults(), title: 'Untitled trail', subtitle: '' })
      switchTab('story')
      notify('Route imported. Source names and times discarded.')
    }
  } catch (err) {
    notify(
      err instanceof SyntaxError || err instanceof TypeError
        ? 'Cannot open file. Use a supported UTF-8 route or project.'
        : err.message,
    )
  }
}
function files() {
  click('project', () => menu($('project-list').hidden))
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#project')) menu(false)
  })
  click('save', () => {
    download(save(tracks, edit()), 'application/json', 'private-project.ink.json')
    notify('Private file contains the full route. Keep it off shared drives.')
  })
  click('demo', loadExample)
  click('sample', () => download(example(), 'application/gpx+xml', 'silver-pass.gpx'))
  // Rebuild a pristine copy from the static shell and the two bundled assets.
  // Never serialize the live editor DOM, which can contain private tracks.
  const js = document.currentScript.textContent
  const css = $('bundle-style').textContent
  click('offline', () => {
    // Carry only the build-time script digest into the clean offline shell.
    const policy = document.querySelector('meta[http-equiv="Content-Security-Policy"]').content
    const rule = policy.match(/script-src 'sha256-[A-Za-z0-9+/=]+'/)
    if (!rule) return notify('The bundled script integrity rule is missing. Use the release file.')
    const app = SHELL.replace("script-src 'unsafe-inline'", rule[0])
      .replace('/* STYLES */', () => css)
      .replace('/* APP */', () => js)
    download(app, 'text/html', 'switchback-ink.html')
  })
  for (const key of ['about', 'help']) click(key, () => $('guide').showModal())
  for (const b of all('.close')) b.onclick = () => b.closest('dialog').close()
  for (const key of ['open', 'import']) click(key, () => $('files').click())
  $('files').onchange = (event) => {
    importFile(event.target.files[0])
    event.target.value = ''
  }
  document.ondragover = (e) => {
    e.preventDefault()
    if (e.dataTransfer.types.includes('Files') && !document.querySelector('dialog[open]'))
      $('drop').hidden = false
  }
  document.ondragleave = (e) => {
    if (!e.relatedTarget) $('drop').hidden = true
  }
  document.ondrop = (e) => {
    e.preventDefault()
    $('drop').hidden = true
    if (!document.querySelector('dialog[open]')) importFile(e.dataTransfer.files[0])
  }
}
controls()
interactions()
files()
loadExample()
// Refit the first print once its embedded typeface is available.
document.fonts.ready.then(renderPoster)
