// All lengths in metres. Each line is a separate run, even at matching endpoints.
const R = 6371008.8,
  rad = Math.PI / 180
export function delta(x) {
  return x > 180 ? x - 360 : x < -180 ? x + 360 : x
}
export function distance(a, b) {
  const h =
    Math.sin(((a[1] - b[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin((delta(a[0] - b[0]) * rad) / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}
function between(a, b, t) {
  if (t <= 0) return a
  if (t >= 1) return b
  // Spherical interpolation on the shorter arc. These edges never span the seam.
  const angle = distance(a, b) / R
  if (!angle) return a
  const f = Math.sin((1 - t) * angle),
    g = Math.sin(t * angle)
  const xa = f * Math.cos(a[1] * rad),
    xb = g * Math.cos(b[1] * rad)
  const x = xa * Math.cos(a[0] * rad) + xb * Math.cos(b[0] * rad)
  const y = xa * Math.sin(a[0] * rad) + xb * Math.sin(b[0] * rad)
  const z = f * Math.sin(a[1] * rad) + g * Math.sin(b[1] * rad)
  const p = [Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad]
  if (a.length === 3 && b.length === 3) p.push(a[2] + t * (b[2] - a[2]))
  return p
}

// Use paired open ends at the dateline so even linear GPX readers have no world-spanning edge.
export function splitSeam(line) {
  const runs = []
  let run = [line[0]]
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i]
    if (Math.abs(a[0] - b[0]) > 180) {
      const sign = a[0] > 0 ? 1 : -1
      const dx = delta(b[0] - a[0])
      const t = dx ? (sign * 180 - a[0]) / dx : 0
      const edge = [sign * 180, a[1] + (b[1] - a[1]) * t]
      if (a.length === 3 && b.length === 3) edge.push(a[2] + t * (b[2] - a[2]))
      if (distance(a, edge) > 0.001) run.push(edge)
      if (run.length > 1) runs.push(run)
      const twin = [-sign * 180, ...edge.slice(1)]
      run = distance(twin, b) > 0.001 ? [twin] : []
    }
    run.push(b)
  }
  if (run.length > 1) runs.push(run)
  return runs
}
// The route follows the straight lines drawn in the local projection. For
// longitude and latitude linear in t, spherical speed is R * hypot(dLat,
// dLon * cos(lat(t))). Integrate that speed using four-point Gauss-Legendre
// quadrature. Inputs have a span of at most six degrees per axis. The shortest
// great-circle distance above is still the radial distance used by masks.
function travel(a, b, t = 1) {
  const dx = (b[0] - a[0]) * rad,
    dy = (b[1] - a[1]) * rad
  if (!dx) return R * Math.abs(dy) * t
  if (!dy) return R * Math.abs(dx) * Math.cos(a[1] * rad) * t
  const half = t / 2,
    mid = a[1] * rad + dy * half
  const speed = (lat) => Math.hypot(dy, dx * Math.cos(lat))
  const pair = (x) => speed(mid - dy * half * x) + speed(mid + dy * half * x)
  return (
    R *
    half *
    (0.34785484513745385 * pair(0.8611363115940526) + 0.6521451548625461 * pair(0.3399810435848563))
  )
}
export function measure(lines) {
  let length = 0,
    ascent = 0,
    high = -Infinity,
    low = Infinity,
    west = Infinity,
    east = -Infinity,
    south = Infinity,
    north = -Infinity,
    complete = true,
    count = 0
  const origin = lines[0]?.[0][0] ?? 0
  const offsets = lines.map((line) => {
    const ds = new Float64Array(line.length)
    for (let i = 0; i < line.length; i++) {
      const p = line[i],
        x = origin + delta(p[0] - origin)
      west = Math.min(west, x)
      east = Math.max(east, x)
      south = Math.min(south, p[1])
      north = Math.max(north, p[1])
      if (i) length += travel(line[i - 1], p)
      ds[i] = length
      if (p.length === 3) {
        high = Math.max(high, p[2])
        low = Math.min(low, p[2])
        if (i) ascent += Math.max(0, p[2] - line[i - 1][2])
      } else complete = false
      count++
    }
    return ds
  })
  return {
    lines,
    offsets,
    length,
    count,
    west,
    east,
    south,
    north,
    origin,
    ascent: complete && count ? ascent : null,
    high: complete && count ? high : null,
    low: complete && count ? low : null,
  }
}
// Invert the same length integral for the scrubber, milestones, cuts and zone
// positioning. Elevation is linear in distance, matching the profile chart.
function pointAlong(a, b, fraction) {
  if (fraction <= 0) return a
  if (fraction >= 1) return b
  let t = fraction
  if (a[0] !== b[0] && a[1] !== b[1]) {
    const target = travel(a, b) * fraction
    let lo = 0,
      hi = 1
    for (let i = 0; i < 44; i++) {
      const mid = (lo + hi) / 2
      if (travel(a, b, mid) < target) lo = mid
      else hi = mid
    }
    t = (lo + hi) / 2
  }
  const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  if (a.length === 3 && b.length === 3) p.push(a[2] + (b[2] - a[2]) * fraction)
  return p
}
export function at(m, d) {
  for (let k = 0; k < m.lines.length; k++) {
    const ds = m.offsets[k],
      line = m.lines[k]
    if (d > ds.at(-1)) continue
    let lo = 0,
      hi = ds.length - 1
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1
      if (ds[mid] < d) lo = mid
      else hi = mid
    }
    return pointAlong(line[lo], line[hi], (d - ds[lo]) / (ds[hi] - ds[lo]))
  }
  return m.lines.at(-1)?.at(-1)
}
// Certify clearance for both common interpretations of a GPX edge. An arc
// touching the disk has endpoint distances summing to at most length + 2r.
// The latitude/longitude path length bound uses max cos(latitude) on the interval.
// Subdivide uncertain cases, failing closed when the budget runs out.
function clear(a, b, c, r, da, db, mode, depth) {
  if (da <= r || db <= r) return false
  const lat = a[1] * b[1] <= 0 ? 0 : Math.min(Math.abs(a[1]), Math.abs(b[1]))
  const bound = R * rad * Math.hypot(a[1] - b[1], delta(a[0] - b[0]) * Math.cos(lat * rad))
  if (da + db > bound + 2 * r) return true
  if (!depth) return false
  const p = mode === 'arc' ? between(a, b, 0.5) : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const dp = distance(p, c)
  return clear(a, p, c, r, da, dp, mode, depth - 1) && clear(p, b, c, r, dp, db, mode, depth - 1)
}
function safe(a, b, { center, radius }) {
  const da = distance(a, center),
    db = distance(b, center),
    r = radius + 0.1
  return clear(a, b, center, r, da, db, 'linear', 12) && clear(a, b, center, r, da, db, 'arc', 12)
}
// Canonical public coordinates use the same precision as the GPX writer.
// GPX longitude must be strictly below +180. Retain elevation only for the
// poster/profile. Reuse a fix if no rounding was needed.
export function quantize(p) {
  const lon = Math.min(179.999999999, Number(p[0].toFixed(9))) || 0
  const lat = Number(p[1].toFixed(9)) || 0
  if (lon === p[0] && lat === p[1]) return p
  return p.length === 3 ? [lon, lat, p[2]] : [lon, lat]
}
function publicEdge(a, b, zones) {
  const qa = quantize(a),
    qb = quantize(b)
  if (distance(qa, qb) < 0.001) return null
  for (const zone of zones) {
    if (!safe(a, b, zone)) return null
    if ((a !== qa || b !== qb) && !safe(qa, qb, zone)) return null
  }
  return [qa, qb]
}
export function publicRuns(m, { start = 0, end = 0, zones = [] } = {}) {
  const stop = m.length - end,
    lines = []
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < 0 || stop <= start)
    return lines
  m.lines.forEach((line, k) => {
    const ds = m.offsets[k]
    let run = null
    for (let i = 1; i < line.length; i++) {
      const l = ds[i - 1],
        h = ds[i]
      if (h <= start || l >= stop) continue
      const from = line[i - 1],
        to = line[i]
      // A trim must never restore an excluded edge. A shortened edge
      // can also have a different great circle. Certify both before and
      // after cutting, each at original and serialized precision.
      let edge = publicEdge(from, to, zones)
      if (edge && (l < start || h > stop)) {
        const a = l < start ? pointAlong(from, to, (start - l) / (h - l)) : from
        const b = h > stop ? pointAlong(from, to, (stop - l) / (h - l)) : to
        edge = publicEdge(a, b, zones)
      }
      if (!edge) {
        // Simply skipping a rounded-away fix could connect its neighbours.
        run = null
        continue
      }
      if (!run) {
        run = [edge[0]]
        lines.push(run)
      }
      run.push(edge[1])
    }
  })
  return lines
}
export function publish(m, edits) {
  return measure(publicRuns(m, edits))
}
// Local equirectangular drawing. Bounds always come from the supplied runs.
export function frame(m, { x, y, w, h }, angle = 0, scale = 1) {
  const lat = (m.north + m.south) / 2,
    lon = (m.west + m.east) / 2
  const ca = Math.cos(angle * rad),
    sa = Math.sin(angle * rad)
  const sx = rad * R * Math.cos(lat * rad),
    sy = rad * R
  function rotate(p) {
    const u = (m.origin + delta(p[0] - m.origin) - lon) * sx,
      v = (lat - p[1]) * sy
    return [u * ca - v * sa, u * sa + v * ca]
  }
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity
  for (const line of m.lines)
    for (const p of line) {
      const [u, v] = rotate(p)
      l = Math.min(l, u)
      r = Math.max(r, u)
      t = Math.min(t, v)
      b = Math.max(b, v)
    }
  const ratio = scale * Math.min(w / (r - l || 0.00001), h / (b - t || 0.00001))
  function map(p) {
    const [u, v] = rotate(p)
    return [x + w / 2 + (u - (r + l) / 2) * ratio, y + h / 2 + (v - (b + t) / 2) * ratio]
  }
  return { map, ratio }
}
export function nearest(m, map, x, y) {
  let best = Infinity,
    hit
  m.lines.forEach((line, k) => {
    let [ax, ay] = map(line[0])
    for (let i = 1; i < line.length; i++) {
      const [bx, by] = map(line[i]),
        dx = bx - ax,
        dy = by - ay
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
      const d = (ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2
      if (d < best) {
        best = d
        hit = { k, i, t }
      }
      ax = bx
      ay = by
    }
  })
  if (!hit) return 0
  const { k, i, t } = hit,
    ds = m.offsets[k],
    line = m.lines[k]
  if (t === 1) return ds[i]
  const along = ds[i - 1] + travel(line[i - 1], line[i], t)
  // At a gap, identify the beginning of the later run rather than the end
  // of its predecessor, which has the same cumulative distance.
  if (k > 0 && i === 1 && along === ds[0]) return along + Math.max(1e-9, along * Number.EPSILON)
  return Math.min(ds[i], along)
}
