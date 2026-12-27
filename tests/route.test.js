import test from 'node:test'
import assert from 'node:assert/strict'
import * as io from '../src/import.js'
import * as geo from '../src/geometry.js'
const sample =
  '<gpx version="1.0"><name>HOME_MARKER</name><trk><trkseg><trkpt lon="0" lat="0"><ele>300</ele><time>2003-12-24T03:04:05Z</time></trkpt><trkpt lat="0" lon=".01"><ele>308</ele></trkpt></trkseg><trkseg><trkpt lon=".02" lat="0"><ele>700</ele></trkpt><trkpt lat="0" lon=".03"><ele>695</ele></trkpt></trkseg></trk><trk><trkseg><trkpt lat="0" lon=".04"/><trkpt lat="0" lon=".05"/></trkseg></trk></gpx>'
const lines = [
  [
    [0, 0, 300],
    [0.01, 0, 308],
  ],
  [
    [0.02, 0, 700],
    [0.03, 0, 695],
  ],
]
const near = (x, y, tol = 0.05) => assert.ok(Math.abs(x - y) < tol, x + ' != ' + y)
const route = (points) => geo.measure([points])
test('GPX keeps segment and track boundaries and only position and elevation', () => {
  for (const xml of [
    sample,
    sample.replace('version="1.0"', 'version="1.1" xmlns="http://www.topografix.com/GPX/1/1"'),
    sample
      .replaceAll(/<(\/?)(\w+)/g, '<$1g:$2')
      .replace('version=', 'xmlns:g="http://www.topografix.com/GPX/1/0" version='),
  ]) {
    assert.deepEqual(io.parse(xml), [
      lines,
      [
        [
          [0.04, 0],
          [0.05, 0],
        ],
      ],
    ])
  }
})
test('GeoJSON multi-feature import ignores properties without joining segments', () => {
  const shape = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { secret: 'x' },
        geometry: { type: 'MultiLineString', coordinates: lines },
      },
      {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [0, 0],
            [1, 0],
          ],
        },
      },
    ],
  }
  assert.deepEqual(io.parse(JSON.stringify(shape)), [
    lines,
    [
      [
        [0, 0],
        [1, 0],
      ],
    ],
  ])
})
test('malformed documents, bad fixes and unsupported geometry fail closed', () => {
  for (const raw of [
    '',
    '<gpx>',
    sample.replace('1.0', '1.2'),
    sample.replace('lon="0"', 'lon=""'),
    sample.replace('lon="0"', 'lon="NaN"'),
    sample.replace('lat="0"', 'lat="-92"'),
    sample.replace('lon="0"', 'lon="181"'),
    sample.replace('300', 'abc'),
    sample.replace('trkpt', 'wpt'),
    '<!DOCTYPE gpx>' + sample,
    '{"type":"Point"}',
    '{"type":"LineString","coordinates":[[0,0],[null,1]]}',
    '{"type":"LineString","coordinates":[[0,0],[0,0]]}',
    '{"type":"LineString","coordinates":[[0,0],[20,0]]}',
  ])
    assert.throws(() => io.parse(raw), Error, raw)
})
test('100k fixes are supported, larger inputs rejected before rendering', () => {
  const coords = Array.from({ length: 100000 }, (_, i) => [i / 99999, 0])
  const encode = () => JSON.stringify({ type: 'LineString', coordinates: coords })
  const input = io.parse(encode())
  near(geo.measure(input[0]).length, 111195.08)
  coords.push([1, 0])
  assert.throws(() => io.parse(encode()), /100,000/)
  assert.throws(() => io.parse(' '.repeat(16 * 1024 * 1024 + 1)), /16 MiB/)
})
test('gaps never add distance or ascent; missing elevations suppress aggregate metrics', () => {
  const m = geo.measure(lines)
  near(m.length, 2223.9)
  assert.equal(m.ascent, 8)
  assert.equal(m.high, 700)
  assert.equal(
    geo.measure([
      ...lines,
      [
        [0.04, 0],
        [0.05, 0],
      ],
    ]).ascent,
    null,
  )
  near(geo.at(m, 1500)[0], 0.02349, 0.00001)
})
test('trim interpolates both ends by traveled length and rebuilds extents and ascent', () => {
  const m = geo.publish(geo.measure(lines), { start: 500, end: 1000, zones: [] })
  near(m.length, 723.9)
  near(m.west, 0.0045, 0.00002)
  near(m.east, 0.021, 0.00002)
  near(m.ascent, 4.4)
  assert.equal(m.lines.length, 2)
  assert.equal(geo.publish(m, { start: 700, end: 100, zones: [] }).length, 0)
})
test('zones remove sparse crossings, tangencies, inside fixes and orphan points', () => {
  const m = route([
    [-0.03, 0, 1],
    [-0.01, 0, 2],
    [0.01, 0, 500],
    [0.02, 0, 7],
    [0.03, 0, 8],
  ])
  for (const center of [
    [0, 0],
    [0, 0.001],
  ]) {
    const out = geo.publish(m, { start: 0, end: 0, zones: [{ center, radius: 111.196 }] })
    assert.deepEqual(out.lines, [m.lines[0].slice(0, 2), m.lines[0].slice(2)])
    near(out.length, 4447.8)
    assert.equal(out.ascent, 2)
  }
  const hidden = geo.publish(m, {
    start: 0,
    end: 0,
    zones: [
      { center: [0.01, 0], radius: 100 },
      { center: [-0.02, 0], radius: 5 },
    ],
  })
  assert.deepEqual(hidden.lines, [
    [
      [0.02, 0, 7],
      [0.03, 0, 8],
    ],
  ])
  assert.equal(hidden.high, 8)
  assert.equal(hidden.west, 0.02)
})
test('antimeridian bounds and output avoid a line across the globe', () => {
  const parsed = io.parse(
    '{"type":"LineString","coordinates":[[179.95,1],[179.99,1],[-179.99,1],[-179.95,1]]}',
  )
  const m = geo.measure(parsed[0])
  near(m.length, 11117.8, 1)
  near(m.east - m.west, 0.1, 0.00001)
  assert.equal(m.lines.length, 2)
  for (const line of m.lines) assert.ok(Math.abs(line.at(-1)[0] - line[0][0]) < 1)
  const out = geo.publish(m, { start: 100, end: 100, zones: [{ center: [-180, 1], radius: 500 }] })
  near(out.length, 8694.25, 1)
})
test('public GPX re-import preserves gaps and safe coordinates without other fields', () => {
  const source = geo.measure(io.parse(sample).flat())
  const visible = geo.publish(source, {
    start: 200,
    end: 500,
    zones: [{ center: [0.025, 0], radius: 100 }],
  })
  const xml = io.gpx(visible)
  assert.doesNotMatch(xml, /HOME_MARKER|2003|<time|<name|<metadata|<ele>|<extensions/)
  const m = geo.measure(io.parse(xml).flat())
  assert.equal(m.lines.length, 2)
  near(m.length, 1523.9)
  assert.ok(m.west > 0 && m.east < 0.05)
  assert.throws(() => io.gpx(geo.measure([])))
})

test('multiple masks on a dense track can yield thousands of separate GPX runs', () => {
  const a = [-0.002, 0],
    b = [-0.001, 0],
    c = [0.001, 0],
    d = [0.002, 0]
  const m = route(Array.from({ length: 1500 }, () => [a, b, c, d]).flat())
  const out = geo.publish(m, { start: 0, end: 0, zones: [{ center: [0, 0], radius: 20 }] })
  assert.equal(out.lines.length, 3000)
  assert.equal(io.parse(io.gpx(out))[0].length, 3000)
})
test('zone at the midpoint of a long curved edge rejects crossings in both projections', () => {
  const m = route([
    [-2, 70],
    [2, 70],
  ])
  for (const center of [
    [0, 70],
    [0, 70.01122],
  ]) {
    assert.equal(geo.publish(m, { start: 0, end: 0, zones: [{ center, radius: 30 }] }).length, 0)
  }
  const clear = geo.publish(m, { start: 0, end: 0, zones: [{ center: [0, 69.99], radius: 30 }] })
  assert.equal(clear.length, m.length)
})
test('private map cursor can select a far-side endpoint without jumping across gaps', () => {
  const m = geo.measure(lines)
  const { map } = geo.frame(m, { x: 0, y: 0, w: 100, h: 100 })
  const d = geo.nearest(m, map, ...map([0.02, 0]))
  near(geo.at(m, d)[0], 0.02, 0.0000001)
})

test('trimming near the northern limit stays within round-trip geographic bounds', () => {
  const source = geo.measure(io.parse('{"type":"LineString","coordinates":[[9,85],[15,85]]}')[0])
  const out = geo.publish(source, { start: 1000, end: 500, zones: [] })
  near(out.length, source.length - 1500, 0.1)
  const copy = geo.measure(io.parse(io.gpx(out))[0])
  near(copy.length, out.length, 0.1)
})
test('marked hidden locations never reappear in serialized runs around the date line', () => {
  const points = [
    [179.94, 10],
    [179.96, 10],
    [179.9867, 10],
    [-179.987, 10],
    [-179.96, 10],
    [-179.94, 10],
  ]
  const raw = geo.measure(io.parse(JSON.stringify({ type: 'LineString', coordinates: points }))[0])
  const zones = [{ center: [180, 10], radius: 1600 }]
  const out = geo.publish(raw, { start: 300, end: 200, zones })
  const sanitized = io.gpx(out)
  assert.doesNotMatch(sanitized, /179\.9867|179\.987|179\.940/)
  const clean = geo.measure(io.parse(sanitized)[0])
  assert.equal(clean.lines.length, 2)
  for (const p of clean.lines.flat()) assert.ok(geo.distance(p, [180, 10]) > 1600)
})

test('placing a zone on the displayed line uses the projected cursor, even at high latitude', () => {
  const m = route([
    [9, 85],
    [15, 85],
  ])
  const middle = geo.at(m, m.length * 0.5)
  near(middle[1], 85, 0.0000001)
  near(middle[0], 12, 0.0000001)
})

test('serialized GPX is clear of every overlapping circle along whole edges after rounding', () => {
  const fixes = Array.from({ length: 2001 }, (_, i) => [30 + i / 20000, 4 + Math.sin(i / 95) / 100])
  const zones = [
    { center: fixes[300], radius: 300 },
    { center: fixes[330], radius: 400 },
    { center: fixes[1400], radius: 680 },
  ]
  const publicTrack = geo.publish(route(fixes), { start: 700, end: 600, zones })
  const clean = io.parse(io.gpx(publicTrack))[0]
  assert.equal(clean.length, 3)
  for (const line of clean) {
    for (let i = 1; i < line.length; i++) {
      for (let q = 0; q <= 10; q++) {
        const p = line[i].map((v, j) => v + ((line[i - 1][j] - v) * q) / 10)
        for (const { center, radius } of zones) assert.ok(geo.distance(p, center) > radius)
      }
    }
  }
})

test('a scrub, map pick, trim and GPX round trip agree on a sparse northern traverse', () => {
  const source = route([
    [0, 80, 100],
    [6, 84, 200],
  ])
  const d = 226886
  const scrub = geo.at(source, d)
  const result = geo.publish(source, { start: d, end: 7600, zones: [] })
  const copy = geo.measure(io.parse(io.gpx(result))[0])
  assert.ok(geo.distance(scrub, copy.lines[0][0]) < 0.001)
  near(result.length, source.length - d - 7600, 0.001)
  near(scrub[2], result.lines[0][0][2], 1e-7)
  near(scrub[0] / 6, (scrub[1] - 80) / 4, 1e-10)
  const { map } = geo.frame(source, { x: 0, y: 0, w: 500, h: 200 })
  const picked = geo.nearest(source, map, ...map([3, 82]))
  near(geo.at(source, picked)[0], 3, 1e-9)
  // Independent reference along the displayed coordinate line.
  let sum = 0
  for (let i = 0; i < 10000; i++)
    sum += geo.distance(
      [(3 * i) / 10000, 80 + (2 * i) / 10000],
      [(3 * (i + 1)) / 10000, 80 + (2 * (i + 1)) / 10000],
    )
  near(picked, sum, 0.001)
})
test('a trim never restores a zone crossing on the displayed original edge', () => {
  const source = route([
    [0, 45],
    [0.5, 45.5],
  ])
  const zones = [{ center: [0.25, 45.25], radius: 10 }]
  for (const [start, end] of [
    [0, 0],
    [16998, 0],
    [0, 16998],
    [16998, 16998],
    [42000, 0],
  ]) {
    assert.deepEqual(geo.publish(source, { zones, start, end }).lines, [])
  }
})
test('both original and newly shortened great circles have to clear the zone', () => {
  const source = route([
    [0, 70],
    [4, 70],
  ])
  const apex = (degrees) =>
    (Math.atan(Math.tan((70 * Math.PI) / 180) / Math.cos((degrees * Math.PI) / 180)) * 180) /
    Math.PI
  for (const center of [
    [2, apex(2)],
    [3, apex(1)],
  ]) {
    const zones = [{ center, radius: 10 }]
    const original = geo.publish(source, { zones, start: 0, end: 0 })
    assert.equal(original.lines.length, center[0] === 2 ? 0 : 1)
    const shortened = geo.publish(source, { zones, start: source.length / 2, end: 0 })
    assert.deepEqual(shortened.lines, [])
  }
})
test('GPX precision never collapses an edge into a bridge or destroys unrelated runs', () => {
  const nearZero = [8.4e-9, 4.35e-9]
  const source = geo.measure(
    io.parse(
      JSON.stringify({
        type: 'MultiLineString',
        coordinates: [
          [
            [179.999999991, 0],
            [-179, 0],
          ],
          [
            [-179.5, 0],
            [-179.25, 0],
          ],
        ],
      }),
    )[0],
  )
  const ordinary = geo.measure([
    [[0, 0], nearZero],
    [[-1, 0], [0, 0], nearZero, [1, 0]],
  ])
  for (const [input, expected] of [
    [
      source,
      [
        [
          [-180, 0],
          [-179, 0],
        ],
        [
          [-179.5, 0],
          [-179.25, 0],
        ],
      ],
    ],
    [
      ordinary,
      [
        [
          [-1, 0],
          [0, 0],
        ],
        [
          [8e-9, 4e-9],
          [1, 0],
        ],
      ],
    ],
  ]) {
    const preview = geo.publish(input, { start: 0, end: 0, zones: [] })
    const copy = io.parse(io.gpx(input))[0]
    assert.deepEqual(copy, expected)
    assert.deepEqual(preview.lines, expected)
    assert.equal(io.gpx(geo.measure(copy)), io.gpx(preview))
  }
  const tiny = route([[0, 0], nearZero])
  assert.equal(geo.publish(tiny, { start: 0, end: 0, zones: [] }).length, 0)
  assert.throws(() => io.gpx(tiny), /No track/)
})

test('regional span checks survive rounding, date-line wrapping and exactly six degrees', () => {
  for (const coordinates of [
    [
      [0.18608796049999998, 0],
      [6.1860879605, 0],
    ],
    [
      [0, 2.11395923128],
      [0, 8.113959231279999],
    ],
    [
      [180, 10],
      [180, 10.01],
      [-174, 10.1],
    ],
    [
      [-177.1, -10],
      [176.9, -10],
    ],
  ]) {
    const m = geo.measure(io.parse(JSON.stringify({ type: 'LineString', coordinates }))[0])
    const publicTrack = geo.publish(m, {})
    const roundTrip = io.parse(io.gpx(publicTrack))[0]
    assert.deepEqual(roundTrip, publicTrack.lines)
  }
  assert.throws(() => io.parse('{"type":"LineString","coordinates":[[0,0],[6.00000001,0]]}'), /6°/)
})
test('the maximum 50,000 separate runs retain every break and point after serialization', () => {
  const coordinates = Array.from({ length: 50000 }, (_, i) => [
    [i / 100000, 0],
    [i / 100000, 0.01],
  ])
  const m = geo.measure(io.parse(JSON.stringify({ type: 'MultiLineString', coordinates }))[0])
  const clean = io.parse(io.gpx(geo.publish(m, {})))[0]
  assert.equal(clean.length, 50000)
  assert.deepEqual(clean, coordinates)
})

test('a trim also preserves exclusions caused by rounding at the 10 cm clearance boundary', () => {
  const source = route([
    [0.0100000004, 0],
    [0.05, 0],
  ])
  // The first fix clears the buffer by 0.024 mm before GPX rounding but
  // falls 0.020 mm short after rounding to .01°.
  const center = [0.01 - 250.09998 / ((6371008.8 * Math.PI) / 180), 0]
  const zones = [{ center, radius: 250 }]
  assert.deepEqual(geo.publish(source, { zones }).lines, [])
  assert.deepEqual(geo.publish(source, { zones, start: 20 }).lines, [])
})
