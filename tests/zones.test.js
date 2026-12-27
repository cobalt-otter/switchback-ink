import { test } from 'node:test'
import assert from 'node:assert/strict'
import { measure, frame, at, distance } from '../src/geometry.js'
import * as zones from '../src/zones.js'

const identity = { a: 1, b: 0, c: 0, d: 1 }
test('a centre in a gap is off track even if the radius reaches the next segment', () => {
  const m = measure([
    [
      [0, 0],
      [0.01, 0],
    ],
    [
      [0.012, 0],
      [0.02, 0],
    ],
  ])
  const { map } = frame(m, { x: 0, y: 0, w: 400, h: 180 })
  assert.ok(zones.zonePosition(m, map, [0.011, 0]).offTrack)
  assert.ok(!zones.zonePosition(m, map, [0.012, 0]).offTrack)
  assert.ok(!zones.zonePosition(m, map, [0.017, 0]).offTrack)
})
test('revisiting the same exact finish places it at the end of the Along slider', () => {
  const m = measure([
    [
      [0, 0],
      [0.01, 0],
      [0.02, 0],
      [0.01, 0],
    ],
  ])
  const { map } = frame(m, { x: 0, y: 0, w: 400, h: 180 })
  const result = zones.zonePosition(m, map, [0.01, 0])
  assert.ok(result.finish && !result.start && !result.offTrack)
  assert.equal(result.along, m.length)
})
test('date-line twins are one physical target, but unrelated segment ends stay distinct', () => {
  const seam = measure([
    [
      [179.99, 0],
      [180, 0],
    ],
    [
      [-180, 0],
      [-179.99, 0],
    ],
  ])
  const { map } = frame(seam, { x: 0, y: 0, w: 400, h: 180 })
  const twins = zones.mapChoices(seam, map, ...map([180, 0]), identity)
  assert.equal(twins.length, 1)
  assert.equal(distance(twins[0].point, [180, 0]), 0)
  const gap = measure([
    [
      [0, 0],
      [0.49, 0],
    ],
    [
      [0.5, 0],
      [1, 0],
    ],
  ])
  const project = frame(gap, { x: 0, y: 0, w: 200, h: 180 }).map
  const ends = zones.mapChoices(gap, project, ...project([0.49, 0]), identity)
  assert.deepEqual(
    ends.map((o) => o.point),
    [
      [0.49, 0],
      [0.5, 0],
    ],
  )
  assert.notEqual(ends[0].label, ends[1].label)
})
test('the off-track check accepts interpolated centres at high latitude and rejects fixed centres after a switch', () => {
  const m = measure([
    [
      [-1, 80],
      [4, 84],
    ],
  ])
  const { map } = frame(m, { x: 0, y: 0, w: 400, h: 180 })
  for (const fraction of [0.00001, 0.01, 0.5, 0.97, 0.99999]) {
    const p = at(m, fraction * m.length)
    assert.ok(!zones.zonePosition(m, map, p).offTrack)
    assert.ok(zones.zonePosition(m, map, [p[0] + 0.01, p[1]]).offTrack)
  }
})
