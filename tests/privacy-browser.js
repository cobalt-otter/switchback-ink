import assert from 'node:assert/strict'
import { before, after, test } from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { parse } from '../src/import.js'
import { measure, distance } from '../src/geometry.js'
import { mapPreview } from '../src/export.js'

const engines = { chromium, firefox, webkit }
const engine = process.env.PRIVACY_ENGINE || 'chromium'
assert.ok(Object.hasOwn(engines, engine), 'Unknown PRIVACY_ENGINE')
let browser
before(async () => {
  browser = await engines[engine].launch()
})
after(async () => browser?.close())

async function studio(t, coordinates, mobile = false, viewport = { width: 390, height: 844 }) {
  const page = await browser.newPage(
    mobile
      ? { viewport, hasTouch: true, isMobile: engine !== 'firefox' }
      : { viewport: { width: 1280, height: 900 } },
  )
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(8000)
  await page.context().setOffline(true)
  await page.goto(pathToFileURL('dist/index.html').href)
  if (coordinates) {
    await page.locator('#files').setInputFiles({
      name: 'synthetic.geojson',
      mimeType: 'application/geo+json',
      buffer: Buffer.from(JSON.stringify({ type: 'LineString', coordinates })),
    })
    await page.waitForFunction(() => document.querySelector('#title').value === 'Untitled trail')
    await page.click('[data-tab="privacy"]')
  }
  return page
}

async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)])
  return readFile(await file.path(), 'utf8')
}
async function project(page) {
  await page.click('#project')
  return JSON.parse(await download(page, '#save'))
}
async function exported(page) {
  await page.click('#export')
  await page.click('[data-kind="gpx"]')
  const preview = await page.locator('#preview path').getAttribute('d')
  await page.check('#consent')
  const text = await download(page, '#download')
  await page.click('#share .close')
  const track = measure(parse(text).flat())
  assert.equal(
    preview,
    mapPreview(track).match(/<path d="([^"]+)"/)[1],
    'preview is the serialized track',
  )
  return track
}

async function selectEnd(page, mobile, last) {
  const path = page.locator('#zone-map path').first()
  await path.scrollIntoViewIfNeeded()
  const [x, y] = await path.evaluate((el, last) => {
    const point = el
      .getPointAtLength(last ? el.getTotalLength() : 0)
      .matrixTransform(el.getScreenCTM())
    return [point.x, point.y]
  }, last)
  if (mobile) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
}
for (const mobile of [false, true]) {
  for (const last of [false, true]) {
    test(
      (mobile ? 'phone' : 'desktop') +
        ' hides the clicked ' +
        (last ? 'finish' : 'start') +
        ' in the downloaded GPX',
      async (t) => {
        const fixes = Array.from({ length: last ? 10001 : 4001 }, (_, i) => [i / 10000, 0])
        const page = await studio(t, fixes, mobile)
        if (last) await page.click('#add-zone')
        await selectEnd(page, mobile, last)
        const target = last ? fixes.at(-1) : fixes[0]
        const center = (await project(page)).edit.zones[0].center
        const result = await exported(page)
        const closest = Math.min(...result.lines.flat().map((p) => distance(target, p)))
        assert.ok(
          closest > 250 && closest < 262,
          'nearest exported point ' +
            closest +
            ' m, zone offset ' +
            distance(target, center) +
            ' m',
        )
        assert.deepEqual(center, target)
      },
    )
  }
}
const straight = [
  [0, 0],
  [0.05, 0],
  [0.1, 0],
]
test('pasting a fractional trim fails visibly and stays blocked through blur, other edits and alternate export entry points', async (t) => {
  const page = await studio(t, straight)
  const start = page.locator('#start')
  for (const [old, draft] of [
    ['0', '500.5'],
    ['250', '600.9'],
  ]) {
    await start.fill(old)
    await start.selectText()
    // Insert the entire value in one event, without accessing the OS clipboard.
    await page.keyboard.insertText(draft)
    await page.keyboard.press('Tab')
    assert.equal(await start.inputValue(), draft)
    assert.equal(await start.getAttribute('aria-invalid'), 'true')
    assert.ok(await page.locator('#trim-error').isVisible())
    assert.ok(await page.isDisabled('#export'))
    assert.equal(await page.locator('#print svg').count(), 0)
    await page.fill('#end', '50')
    await page.click('[data-tab="story"]')
    await page.fill('#title', 'Still blocked')
    assert.ok(await page.isDisabled('#read-story'))
    assert.ok(await page.isDisabled('#save'))
    await page.click('[data-tab="privacy"]')
    assert.equal(await start.inputValue(), draft)
    await start.fill('601')
    const result = await exported(page)
    assert.ok(Math.abs(distance(straight[0], result.lines[0][0]) - 601) < 0.001)
  }
})
test('invalid keyboard trims never fall back to old values, including when both fields are invalid', async (t) => {
  const page = await studio(t, straight)
  const end = page.locator('#end')
  await end.fill('250')
  await end.selectText()
  await end.pressSequentially('600.9')
  await end.blur()
  assert.ok(await page.isDisabled('#export'))
  await page.fill('#start', '')
  await end.fill('601')
  assert.ok(await page.isDisabled('#export'))
  await page.fill('#start', '0')
  const track = await exported(page)
  assert.ok(Math.abs(distance(straight.at(-1), track.lines.at(-1).at(-1)) - 601) < 0.001)
  for (const draft of ['-4', '100000000001', '']) {
    await end.fill(draft)
    await end.blur()
    assert.ok(await page.isDisabled('#export'))
  }
  await page.focus('#end-range')
  await page.keyboard.press('Home')
  assert.equal(await end.inputValue(), '0')
  assert.ok(await page.isEnabled('#export'))
  await page.fill('#start', '-9')
  await page.click('#reset-privacy')
  assert.ok(await page.isEnabled('#export'))
})
test('private projects containing pasted control characters reopen with masks and readable text', async (t) => {
  const page = await studio(t, straight)
  await page.fill('#start', '501')
  await page.click('[data-tab="story"]')
  // Firefox's native fill removes these bytes before the app receives them.
  await page.locator('#notes').evaluate((field) => {
    field.value = 'This\fthat\u000bline\u001eend\nNext line'
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const saved = await project(page)
  await page.fill('#notes', 'Unsaved changes')
  await page.locator('#files').setInputFiles({
    name: 'scratch.ink.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(saved)),
  })
  await page.waitForFunction(() =>
    /opened|Invalid/.test(document.querySelector('#toast').textContent),
  )
  assert.equal(await page.inputValue('#notes'), 'This that line end\nNext line')
  assert.equal(await page.inputValue('#start'), '501')
})
test('native field notes editing preserves normal text and line breaks on reopen', async (t) => {
  const page = await studio(t)
  const notes = 'In the pass\nSecond ridge · day 2'
  await page.click('[data-tab="story"]')
  await page.fill('#notes', notes)
  const saved = await project(page)
  await page.fill('#notes', 'Unsaved changes')
  await page.locator('#files').setInputFiles({
    name: 'notes.ink.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(saved)),
  })
  await page.waitForFunction(() =>
    /opened|Invalid/.test(document.querySelector('#toast').textContent),
  )
  assert.equal(await page.inputValue('#notes'), notes)
})
test('portrait preview and exported SVG fit a full-length Chinese subtitle', async (t) => {
  const page = await studio(t)
  await page.click('[data-format="Portrait"]')
  await page.click('[data-tab="story"]')
  const text = '生活记录'.repeat(16)
  await page.fill('#subtitle', text)
  await page.evaluate(() => document.fonts.ready)
  const bounds = async (selector) =>
    page
      .locator(selector + ' text')
      .filter({ hasText: text })
      .evaluate((el) => {
        const b = el.getBBox()
        return [b.x, b.x + b.width]
      })
  const live = await bounds('#print')
  await page.click('#export')
  await page.click('[data-kind="svg"]')
  const data = await download(page, '#download')
  await page.evaluate((markup) => {
    const svg = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement
    svg.id = 'saved'
    document.body.append(svg)
  }, data)
  for (const [left, right] of [live, await bounds('#saved')]) {
    assert.ok(left >= 0 && right <= 960, 'Subtitle bounds ' + left + ' … ' + right)
  }
})
test('a tiny date-line run disappearing at GPX precision leaves the public preview and download in agreement', async (t) => {
  const page = await studio(t, [
    [179.999999991, 0],
    [-179, 0],
  ])
  const result = await exported(page)
  assert.deepEqual(result.lines, [
    [
      [-180, 0],
      [-179, 0],
    ],
  ])
  assert.match(await page.textContent('#retained'), /1 segment$/)
})
test('a ten-metre midpoint zone stays excluded after trimming the sparse crossing', async (t) => {
  const page = await studio(t, [
    [0, 45],
    [0.5, 45.5],
  ])
  await page.click('#add-zone')
  await page.focus('#radius0')
  await page.keyboard.press('Home')
  assert.ok(await page.isDisabled('#export'))
  await page.fill('#start', '16998')
  assert.ok(await page.isDisabled('#export'))
  assert.equal(await page.locator('#print svg').count(), 0)
  await page.click('.remove-zone')
  const track = await exported(page)
  assert.ok(track.length > 50000)
})
test('a sparse polar trim begins at the same public location as a placed distance marker', async (t) => {
  const page = await studio(t, [
    [0, 80],
    [6, 84],
  ])
  await page.click('#add-zone')
  const marker = (await project(page)).edit.zones[0].center
  await page.click('.remove-zone')
  const original = await exported(page)
  await page.fill('#start', String(Math.ceil(original.length / 2)))
  const cropped = await exported(page)
  assert.ok(distance(cropped.lines[0][0], marker) < 1.001)
  assert.ok(Math.abs(cropped.length - (original.length - Math.ceil(original.length / 2))) < 0.001)
})

test('dragging across a letterboxed private map moves an interior zone to the rendered line', async (t) => {
  const page = await studio(
    t,
    Array.from({ length: 2001 }, (_, i) => [i / 10000, 0]),
  )
  await page.click('#add-zone')
  await page.locator('#zone-map').evaluate((el) => {
    el.style.height = '85px'
    el.style.aspectRatio = 'auto'
  })
  const path = page.locator('#zone-map path').first()
  await path.scrollIntoViewIfNeeded()
  const [middle, quarter] = await path.evaluate((el) =>
    [0.5, 0.25].map((t) => {
      const p = el.getPointAtLength(el.getTotalLength() * t).matrixTransform(el.getScreenCTM())
      return [p.x, p.y]
    }),
  )
  await page.mouse.move(...middle)
  await page.mouse.down()
  await page.mouse.move(...quarter, { steps: 3 })
  await page.mouse.up()
  const center = (await project(page)).edit.zones[0].center
  const target = [0.05, 0]
  assert.ok(distance(target, center) < 150)
  const result = await exported(page)
  assert.equal(result.lines.length, 2)
  assert.ok(result.lines[0].at(-1)[0] < target[0] && result.lines[1][0][0] > target[0])
})
test('a track with no representable public edges explains why export is disabled', async (t) => {
  const page = await studio(t, [
    [0, 0],
    [8.4e-9, 4.35e-9],
  ])
  assert.ok(await page.isDisabled('#export'))
  assert.match(await page.textContent('#empty'), /precision/)
  assert.ok(await page.isEnabled('#save'))
})

async function pairedTracks(t, mobile = false) {
  const page = await studio(t, null, mobile)
  const feature = (base) => ({
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'LineString',
      coordinates: Array.from({ length: 21 }, (_, i) => [(base + i) / 1000, 0]),
    },
  })
  await page.locator('#files').setInputFiles({
    name: 'separated.geojson',
    mimeType: 'application/geo+json',
    buffer: Buffer.from(
      JSON.stringify({ type: 'FeatureCollection', features: [feature(0), feature(30)] }),
    ),
  })
  await page.waitForFunction(() => document.querySelector('#track').options.length === 3)
  await page.click('[data-tab="privacy"]')
  await page.selectOption('#track', '1')
  await page.click('#add-zone')
  await page.selectOption('#track', '2')
  return page
}
test('a fixed centre off the selected track is clear in Privacy and Export and survives a project round trip', async (t) => {
  const page = await pairedTracks(t)
  assert.match(await page.textContent('#position-label0'), /off track/i)
  assert.match(await page.getAttribute('#position0', 'aria-valuetext'), /off track/i)
  const saved = await project(page)
  assert.ok(distance(saved.edit.zones[0].center, [0.01, 0]) < 0.001)
  await page.click('#export')
  await page.click('[data-kind="gpx"]')
  assert.match(await page.textContent('#warning'), /off track/i)
  await page.click('#share .close')
  await page.selectOption('#track', '1')
  assert.doesNotMatch(await page.textContent('#position-label0'), /off track/i)
  await page.locator('#files').setInputFiles({
    name: 'zones.ink.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(saved)),
  })
  await page.waitForFunction(() => document.querySelector('#track').value === '2')
  await page.click('[data-tab="privacy"]')
  assert.match(await page.textContent('#position-label0'), /off track/i)
  assert.deepEqual((await project(page)).edit.zones, saved.edit.zones)
})
test('Home and End anchor off-track zones even if the range is already at its limit', async (t) => {
  const page = await pairedTracks(t)
  for (const [key, expected] of [
    ['Home', 0.03],
    ['End', 0.02],
  ]) {
    await page.locator('#position0').press(key)
    const result = await exported(page)
    assert.ok(
      result.lines.flat().every((p) => distance(p, [expected, 0]) > 250),
      key + ' must hide the selected endpoint',
    )
    assert.deepEqual((await project(page)).edit.zones[0].center, [expected, 0])
    await page.selectOption('#track', '1')
  }
})
test('touch Start and Finish place exact fixes, preserve radius and undo to a fixed off-track zone', async (t) => {
  const page = await pairedTracks(t, true)
  await page.locator('#radius0').press('ArrowRight')
  for (const [which, lon] of [
    ['start', 0.03],
    ['finish', 0.05],
  ]) {
    const button = page.locator('.zone-' + which)
    assert.equal(await button.count(), 1)
    await button.tap()
    assert.equal(await button.getAttribute('aria-pressed'), 'true')
    assert.deepEqual((await project(page)).edit.zones, [{ center: [lon, 0], radius: 251 }])
    const result = await exported(page)
    assert.ok(result.lines.flat().every((p) => distance(p, [lon, 0]) > 251))
    await page.locator('#undo').tap()
    assert.match(await page.textContent('#position-label0'), /off track/i)
  }
})
const closeEnds = [
  [0, 0],
  [1.5, 0.2],
  [1.5, -0.2],
  [0.006, 0],
]

for (const viewport of [
  { width: 375, height: 667 },
  { width: 320, height: 640 },
  { width: 412, height: 740 },
]) {
  test('a single touch cannot choose an overlapping endpoint at ' + viewport.width, async (t) => {
    const page = await studio(t, closeEnds, true, viewport)
    await selectEnd(page, true, true)
    const picker = page.locator('#endpoint-choice')
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    assert.ok(await picker.isVisible(), 'a separate gesture must be required for the choice')
    assert.equal(await page.locator('.zone').count(), 0)
    await picker.getByRole('button', { name: 'Finish', exact: true }).tap()
    assert.deepEqual((await project(page)).edit.zones[0].center, closeEnds.at(-1))
    const track = await exported(page)
    assert.ok(track.lines.flat().every((p) => distance(p, closeEnds.at(-1)) > 250))
  })
}

for (const mobile of [false, true]) {
  test(
    (mobile ? 'touch' : 'keyboard') +
      ' resolves two overlapping map endpoints before changing any zone',
    async (t) => {
      const page = await studio(t, closeEnds, mobile)
      await selectEnd(page, mobile, true)
      const picker = page.locator('#endpoint-choice')
      assert.ok(await picker.isVisible(), 'overlapping ends should require an explicit choice')
      assert.equal(await page.locator('.zone').count(), 0)
      if (mobile) await picker.getByRole('button', { name: 'Cancel' }).tap()
      else await page.keyboard.press('Escape')
      assert.equal(await page.locator('.zone').count(), 0)
      await selectEnd(page, mobile, true)
      const finish = picker.getByRole('button', { name: 'Finish', exact: true })
      if (mobile) await finish.tap()
      else await finish.press('Enter')
      assert.deepEqual((await project(page)).edit.zones[0].center, closeEnds.at(-1))
      let track = await exported(page)
      // The first edge also passes within 250 m of the finish, so the
      // conservative mask removes both long edges, keeping the far side.
      assert.deepEqual(track.lines, [closeEnds.slice(1, -1)])
      assert.ok(track.lines.flat().every((p) => distance(p, closeEnds.at(-1)) > 250))
      await selectEnd(page, mobile, false)
      const start = picker.getByRole('button', { name: 'Start', exact: true })
      if (mobile) await start.tap()
      else await start.press('Space')
      track = await exported(page)
      assert.deepEqual(track.lines.at(-1).at(-1), closeEnds.at(-1))
      assert.ok(track.lines.flat().every((p) => distance(p, closeEnds[0]) > 250))
      await page.click('#undo')
      assert.deepEqual((await project(page)).edit.zones[0].center, closeEnds.at(-1))
    },
  )
}
test('coincident loop endpoints need no disambiguation and both ends are covered', async (t) => {
  const page = await studio(t, [...closeEnds.slice(0, -1), [0, 0]])
  await selectEnd(page, false, false)
  assert.equal(await page.locator('dialog[open]').count(), 0)
  assert.equal(await page.locator('.zone').count(), 1)
  const track = await exported(page)
  assert.deepEqual(track.lines, [closeEnds.slice(1, -1)])
})
for (const format of ['Portrait', 'Square', 'Landscape']) {
  test(
    format + ' keeps 42-digit titles within the poster in the preview and downloaded SVG',
    async (t) => {
      const page = await studio(t)
      await page.click('[data-format="' + format + '"]')
      await page.click('[data-tab="story"]')
      const text = '1'.repeat(42)
      await page.fill('#title', text)
      await page.evaluate(() => document.fonts.ready)
      async function bounds(selector) {
        return page
          .locator(selector + ' text')
          .filter({ hasText: text })
          .evaluate((el) => {
            const { x, width } = el.getBBox()
            return [x, x + width, el.ownerSVGElement.viewBox.baseVal.width]
          })
      }
      const live = await bounds('#print')
      await page.click('#export')
      await page.click('[data-kind="svg"]')
      const svg = await download(page, '#download')
      await page.evaluate((markup) => {
        const root = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement
        root.id = 'saved-title'
        document.body.append(root)
      }, svg)
      for (const [left, right, width] of [live, await bounds('#saved-title')]) {
        assert.ok(
          left >= 45 && right <= width - 45 && right - left > 300,
          'title bounds ' + left + ' … ' + right + ' on ' + width,
        )
      }
    },
  )
}

test('cancelling an ambiguous drag leaves the existing private centre and undo history alone', async (t) => {
  const page = await studio(t, closeEnds)
  await page.click('#add-zone')
  await page.locator('#position0').press('Home')
  const path = page.locator('#zone-map path').first()
  await path.scrollIntoViewIfNeeded()
  const [mid, end] = await path.evaluate((el) =>
    [0.5, 1].map((t) => {
      const p = el.getPointAtLength(el.getTotalLength() * t).matrixTransform(el.getScreenCTM())
      return [p.x, p.y]
    }),
  )
  await page.mouse.move(...mid)
  await page.mouse.down()
  await page.mouse.move(...end, { steps: 4 })
  await page.mouse.up()
  assert.ok(await page.locator('#endpoint-choice').isVisible())
  await page.keyboard.press('Escape')
  assert.deepEqual((await project(page)).edit.zones, [{ center: [0, 0], radius: 250 }])
  await page.click('#undo')
  assert.equal(await page.locator('.zone').count(), 1)
  assert.ok((await project(page)).edit.zones[0].center[0] > 1)
})

test('dense endpoint choices can be paged and select the exact original fix', async (t) => {
  const coordinates = Array.from({ length: 6 }, (_, i) => [
    [i * 0.0002, 0],
    [i * 0.0002 + 0.0001, 0],
  ])
  coordinates.push([
    [0.99, 0],
    [1, 0],
  ])
  const page = await studio(t)
  await page.locator('#files').setInputFiles({
    name: 'dense.geojson',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ type: 'MultiLineString', coordinates })),
  })
  await page.waitForFunction(() => document.querySelector('#title').value === 'Untitled trail')
  await page.click('[data-tab="privacy"]')
  await selectEnd(page, false, false)
  const picker = page.locator('#endpoint-choice')
  await picker.getByRole('button', { name: 'Next' }).press('Enter')
  await picker.getByRole('button', { name: /Segment 5 .*Start/ }).press('Enter')
  assert.deepEqual((await project(page)).edit.zones[0].center, coordinates[4][0])
  assert.deepEqual((await exported(page)).lines, [coordinates.at(-1)])
})

test('focusing Along through its label never relocates an off-track centre', async (t) => {
  const page = await pairedTracks(t)
  const saved = (await project(page)).edit.zones
  await page.locator('label[for="position0"]').click()
  assert.deepEqual((await project(page)).edit.zones, saved)
})
