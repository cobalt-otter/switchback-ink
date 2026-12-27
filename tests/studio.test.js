import { embed } from '../scripts/fonts.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as studio from '../src/project.js'
import * as art from '../src/poster.js'
import { measure, publish, frame, nearest } from '../src/geometry.js'
import { parse } from '../src/import.js'
import { SaxesParser } from 'saxes'
const tracks = [
  [
    [
      [30.1234567, 3.58987654, 9378],
      [30.13, 3.58, 120],
      [30.14, 3.6, 150],
      [30.15, 3.6, 123],
      [30.16, 3.58, 80],
    ],
  ],
]
test('saved project restores private geometry, text and masks; malformed masks fail closed', () => {
  const edit = {
    ...studio.defaults(),
    title: 'One ridge',
    notes: 'Above the cloud',
    zones: [{ center: [30.14, 3.6], radius: 188 }],
    end: 9,
  }
  const data = studio.save(tracks, edit)
  assert.deepEqual(studio.open(data), { tracks, edit })
  for (const change of [
    { theme: '</style>' },
    { track: 2 },
    { start: -1 },
    { end: '123' },
    { color: 'red" onload="x' },
    { zones: [{ center: [null, 0], radius: 10 }] },
    { zones: null },
    { notes: [] },
    { scale: 0 },
    { stats: 'yes' },
  ])
    assert.throws(() => studio.open(studio.save(tracks, { ...edit, ...change })))
})
test('undo coalesces continuous input and clears the future on a divergent edit', () => {
  const h = new studio.History(studio.defaults())
  h.set({ title: 'one' })
  h.set({ end: 20 }, 'slide')
  h.set({ end: 50 }, 'slide')
  h.undo()
  assert.equal(h.edit.end, 0)
  h.redo()
  assert.equal(h.edit.end, 50)
  h.undo()
  h.set({ start: 10 })
  assert.equal(h.canRedo, false)
  assert.equal(h.edit.title, 'one')
})
test('projected scrubbing recovers distances on rotated and disjoint segments', () => {
  const m = measure([
    [
      [0, 0],
      [0, 0.01],
    ],
    [
      [0.01, 0.01],
      [0.02, 0.01],
    ],
  ])
  const { map } = frame(m, { x: 20, y: 20, w: 360, h: 160 }, 60, 0.9)
  assert.ok(Math.abs(nearest(m, map, ...map([0.015, 0.01])) - 1667.93) < 0.1)
})
test('poster is standalone XML using only public geometry, text, stats and no active markup', () => {
  const edit = {
    ...studio.defaults(),
    title: '<script> & rock',
    notes: 'PrivateDraft',
    start: 2000,
  }
  const visible = publish(measure(tracks.flat()), edit)
  const { svg } = art.poster(visible, edit, embed)
  new SaxesParser({ xmlns: true }).write(svg).close()
  assert.match(svg, /&lt;SCRIPT&gt; &amp; ROCK/)
  assert.doesNotMatch(svg, /30\.1234567|3\.58987654|9378 m|PrivateDraft|<script|NaN|Infinity/)
  assert.match(svg, /150/)
  assert.doesNotMatch(art.poster(visible, { ...edit, stats: false }).svg, /HIGH POINT/)
  assert.throws(() => art.poster(measure([]), edit))
})
test('same retained route produces identical poster and story regardless of removed data', () => {
  const edit = { ...studio.defaults(), zones: [{ center: [30.13, 3.58], radius: 100 }] }
  const a = publish(measure(tracks.flat()), edit)
  const b = measure([tracks[0][0].slice(2)])
  assert.equal(art.poster(a, edit).svg, art.poster(b, { ...edit, zones: [] }).svg)
  assert.equal(studio.story(a, edit), studio.story(b, { ...edit, zones: [] }))
  assert.doesNotMatch(studio.story(a, edit), /9,378|30\.1234567/)
})
test('synthetic sample can be imported as a local GPX with a varied elevation profile', () => {
  const m = measure(parse(studio.example()).flat())
  assert.ok(
    m.length > 10000 && m.length < 50000 && m.ascent > 500 && m.ascent < 3000 && m.count > 250,
  )
})

test('route story includes public distance chapters with exact end stats and respects the stats switch', () => {
  const m = measure([
    [
      [0, 0, 100],
      [0, 0.01, 120],
      [0, 0.02, 90],
      [0, 0.03, 140],
      [0, 0.04, 130],
    ],
  ])
  const e = studio.defaults()
  const output = studio.story(m, e)
  assert.match(output, /1\.11 km.*120 m/)
  assert.match(output, /2\.22 km.*90 m/)
  assert.match(output, /3\.34 km.*140 m/)
  assert.match(output, /4\.45 km.*130 m/)
  assert.doesNotMatch(studio.story(m, { ...e, stats: false }), /km|ascent/)
  assert.doesNotMatch(
    studio.story(
      measure([
        [
          [0, 0],
          [0, 0.01],
        ],
      ]),
      e,
    ),
    /ascent|high point|elevation/,
  )
})

test('control characters normalize consistently in the editor, saved projects and old project files', () => {
  const edit = {
    ...studio.defaults(),
    start: 501,
    title: 'Climb\u000bnow',
    subtitle: 'North\u001eEast',
    notes: 'This\fthat\nA\tB\u0000\uffff',
  }
  const saved = studio.save(tracks, edit)
  const expected = {
    ...edit,
    title: 'Climb now',
    subtitle: 'North East',
    notes: 'This that\nA\tB  ',
  }
  assert.deepEqual(JSON.parse(saved).edit, expected)
  assert.deepEqual(studio.open(saved), { tracks, edit: expected })
  assert.deepEqual(studio.open(JSON.stringify({ switchbackInk: 1, tracks, edit })), {
    tracks,
    edit: expected,
  })
})
