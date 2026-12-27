import { at, distance, nearest } from './geometry.js'

// A zone is a geographic position. The range is a control for moving that
// position, not the source of truth when another track becomes active.
export function zonePosition(m, map, center) {
  const start = distance(center, m.lines[0][0]) < 0.001
  const finish = distance(center, m.lines.at(-1).at(-1)) < 0.001
  const along = start ? 0 : finish ? m.length : nearest(m, map, ...map(center))
  const offTrack = distance(center, at(m, along)) >= 0.001
  return { start, finish, along, offTrack }
}

// Integer pointer coordinates can make a click on one endpoint closer to
// another. Return choices instead of guessing when their hit areas overlap.
export function mapChoices(m, map, x, y, ctm) {
  let best = Infinity
  const hits = new Map()
  for (let i = 0; i < m.lines.length; i++) {
    const line = m.lines[i]
    for (const first of [true, false]) {
      const point = first ? line[0] : line.at(-1)
      const [u, v] = map(point),
        dx = u - x,
        dy = v - y
      const squared = (ctm.a * dx + ctm.c * dy) ** 2 + (ctm.b * dx + ctm.d * dy) ** 2
      if (squared > 3 ** 2) continue
      best = Math.min(best, squared)
      // Identical positions, including +180 and −180, need just one circle.
      const id = (point[0] === 180 ? -180 : point[0]) + ',' + point[1]
      const endpoint = first ? i === 0 : i === m.lines.length - 1
      const label = first ? 'Start' : 'Finish'
      if (!hits.has(id) || endpoint) {
        hits.set(id, { point, label: endpoint ? label : 'Segment ' + (i + 1) + ' · ' + label })
      }
    }
  }
  if (hits.size > 1 || best <= 1.5 ** 2) return [...hits.values()]
  return [{ point: at(m, nearest(m, map, x, y)) }]
}
