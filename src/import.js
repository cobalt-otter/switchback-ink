import { SaxesParser } from 'saxes'
import { delta, distance, publicRuns, quantize, splitSeam } from './geometry.js'
export const maxBytes = 16 * 1024 * 1024
const fail = (message) => {
  throw new Error(message)
}
const many = 'Use at most 100,000 points, including splits at the date line.'
const number = (s) =>
  typeof s === 'string' && /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s.trim()) ? Number(s) : NaN

function readXml(raw) {
  const tracks = [],
    stack = []
  let uri,
    ele = '',
    points = 0,
    runs = 0
  const xml = new SaxesParser({ xmlns: true })
  xml.on('error', () => fail('Malformed XML. Check that the GPX file is complete.'))
  xml.on('doctype', () => fail('XML document types are unsupported.'))
  xml.on('opentag', (tag) => {
    const name = tag.local,
      parent = stack.at(-1)
    if (stack.length > 48) fail('XML nesting exceeds 48 levels.')
    let type = ''
    if (!stack.length) {
      uri = tag.uri
      if (
        name !== 'gpx' ||
        !['1.0', '1.1'].includes(tag.attributes.version?.value) ||
        (uri && !/^http:\/\/www\.topografix\.com\/GPX\/1\/[01]$/.test(uri))
      )
        fail('Choose a GPX 1.0 or 1.1 file.')
      type = name
    } else if (parent === 'ele') fail('Invalid elevation.')
    else if (tag.uri === uri) {
      if (parent === 'gpx' && name === 'trk') {
        if (tracks.length >= 64) fail('Choose at most 64 tracks.')
        tracks.push([])
        type = name
      } else if (parent === 'trk' && name === 'trkseg') {
        if (++runs > 50000) fail('Choose at most 50,000 segments.')
        tracks.at(-1).push([])
        type = name
      } else if (parent === 'trkseg' && name === 'trkpt') {
        if (++points > 100000) fail(many)
        tracks
          .at(-1)
          .at(-1)
          .push([number(tag.attributes.lon?.value), number(tag.attributes.lat?.value)])
        type = name
      } else if (parent === 'trkpt' && name === 'ele') {
        ele = ''
        type = name
      }
    } else if (parent === 'trkseg' && name === 'trkpt') fail('Inconsistent track point namespace.')
    stack.push(type)
  })
  const text = (s) => {
    if (stack.at(-1) === 'ele') ele += s
  }
  xml.on('text', text)
  xml.on('cdata', text)
  xml.on('closetag', () => {
    if (stack.pop() === 'ele') tracks.at(-1).at(-1).at(-1).push(number(ele))
  })
  xml.write(raw).close()
  return tracks
}
function readJson(raw) {
  let obj
  try {
    obj = JSON.parse(raw)
  } catch {
    fail('Invalid JSON. Choose a GeoJSON line file.')
  }
  if (obj?.crs) fail('Only WGS84 longitude and latitude are supported.')
  const features = obj?.type === 'FeatureCollection' ? obj.features : [obj]
  if (!Array.isArray(features)) fail('Invalid feature list.')
  return features.map((f) => {
    const g = f?.type === 'Feature' ? f.geometry : f
    if (f?.crs || g?.crs) fail('Reproject to WGS84 first.')
    if (g?.type === 'LineString') return [g.coordinates]
    if (g?.type === 'MultiLineString') return g.coordinates
    fail('Use only GeoJSON LineString or MultiLineString geometry.')
  })
}
export function validate(tracks) {
  if (!Array.isArray(tracks) || !tracks.length || tracks.length > 64)
    fail('Choose 1–64 tracks. GPX routes and waypoints alone are unsupported.')
  let points = 0,
    segments = 0,
    origin,
    west = Infinity,
    east = -Infinity,
    south = Infinity,
    north = -Infinity
  const result = tracks.map((track) => {
    if (!Array.isArray(track) || !track.length) fail('Each track needs a segment.')
    return track.flatMap((line) => {
      if (!Array.isArray(line) || line.length < 2) fail('Each segment needs at least two fixes.')
      points += line.length
      if (points > 100000) fail(many)
      const unique = []
      for (const p of line) {
        if (
          !Array.isArray(p) ||
          ![2, 3].includes(p.length) ||
          !p.every(Number.isFinite) ||
          Math.abs(p[0]) > 180 ||
          Math.abs(p[1]) > 85
        )
          fail('Invalid fix. Use longitude ±180°, latitude ±85° and optional numeric elevation.')
        if (p.length === 3 && Math.abs(p[2]) > 12000)
          fail('Elevation must be within ±12,000 metres.')
        // Compare on the same grid as exported GPX. One nanodegree of
        // tolerance covers rounding and the half-open +180° boundary.
        const [lon, lat] = quantize(p)
        origin ??= lon
        const x = Math.round(delta(lon - origin) * 1e9)
        const y = Math.round(lat * 1e9)
        west = Math.min(west, x)
        east = Math.max(east, x)
        south = Math.min(south, y)
        north = Math.max(north, y)
        if (east - west > 6_000_000_001 || north - south > 6_000_000_001)
          fail('Choose a regional route spanning at most 6° on each axis.')
        if (!unique.length || distance(unique.at(-1), p) >= 0.001) unique.push(p)
      }
      if (unique.length < 2) fail('A segment has no measurable distance.')
      const runs = splitSeam(unique)
      if (!runs.length) fail('Segment is too short at the date line.')
      segments += runs.length
      points += runs.reduce((n, r) => n + r.length, 0) - unique.length
      if (points > 100000) fail(many)
      if (segments > 50000) fail('Choose at most 50,000 segments including date line splits.')
      return runs
    })
  })
  return result
}
export function parse(raw) {
  if (raw.length > maxBytes || new TextEncoder().encode(raw).length > maxBytes)
    fail('Use a file up to 16 MiB.')
  const s = raw.trim()
  if (!s) fail('This file is empty.')
  return validate(s.startsWith('<') ? readXml(s) : readJson(s))
}
export function gpx(m) {
  const runs = publicRuns(m)
  if (!runs.length) fail('No track remains.')
  const body = runs
    .map(
      (line) =>
        '<trkseg>\n' +
        line
          .map(([lon, lat]) => `<trkpt lat="${lat.toFixed(9)}" lon="${lon.toFixed(9)}"/>`)
          .join('\n') +
        '\n</trkseg>',
    )
    .join('\n')
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Switchback Ink" xmlns="http://www.topografix.com/GPX/1/1"><trk>\n' +
    body +
    '\n</trk></gpx>\n'
  )
}
