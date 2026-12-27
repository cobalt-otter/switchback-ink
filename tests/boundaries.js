import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { parse } from '../src/import.js'
import { example } from '../src/project.js'

assert.equal(await readFile('examples/silver-pass.gpx', 'utf8'), example())
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors = [],
    network = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) network.push(req.url())
  })
  page.setDefaultTimeout(18000)
  await page.context().setOffline(true)
  await page.goto(pathToFileURL('dist/switchback-ink.html').href)
  const menu = page.locator('#project')
  assert.ok(
    (await menu.getAttribute('aria-label')).includes(
      await page.locator('#project-title').textContent(),
    ),
  )
  assert.match(
    await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content'),
    /script-src 'sha256-/,
  )
  const $ = (s) => page.locator(s)
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [768, 1024],
    [820, 680],
    [1280, 720],
    [1680, 1100],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow at ' + width,
    )
    const sheet = await $('#sheet').boundingBox()
    assert.ok(
      sheet.width > 250 && sheet.x >= 0 && sheet.x + sheet.width <= width,
      'poster out of view at ' + width,
    )
  }
  const load = async (input) =>
    $('#files').setInputFiles({
      name: 'SOURCE_MARKER.geojson',
      mimeType: 'application/geo+json',
      buffer: Buffer.from(JSON.stringify(input)),
    })
  const feature = (coordinates) => ({
    type: 'Feature',
    properties: { name: 'SOURCE_MARKER' },
    geometry: { type: 'LineString', coordinates },
  })
  await load({
    type: 'FeatureCollection',
    features: [
      feature([
        [179.96, 0],
        [179.99, 0],
        [-179.99, 0],
        [-179.94, 0],
      ]),
      feature([
        [179.94, 0, 40],
        [179.95, 0, 50],
      ]),
    ],
  })
  await page.waitForFunction(() => document.querySelector('#track').options.length === 3)
  assert.match(await $('#chart').textContent(), /unavailable/)
  await $('[data-tab="privacy"]').click()
  await $('#track').selectOption('2')
  assert.match(await $('#summary').textContent(), /10 m/)
  await $('#start').fill('200')
  await $('#track').selectOption('1')
  assert.equal(await $('#start').inputValue(), '200')
  assert.match(await $('#retained').textContent(), /2 segments/)
  await $('#add-zone').click()
  const initial = await $('#retained').textContent()
  await $('#position0').focus()
  await page.keyboard.press('Home')
  assert.notEqual(await $('#retained').textContent(), initial)
  await $('#radius0').focus()
  await page.keyboard.press('End')
  assert.match(await $('#retained').textContent(), /1 segment/)
  await page.keyboard.press('Control+z')
  assert.match(await $('#retained').textContent(), /2 segments/)
  await load(
    feature([
      [0, 0],
      [1, null],
    ]),
  )
  await page.waitForFunction(() =>
    document.querySelector('#toast').textContent.includes('Invalid fix'),
  )
  assert.equal(await $('.zone').count(), 1)
  await load(
    feature(Array.from({ length: 100000 }, (_, i) => [10 + i / 100000, 10, 10 + (i % 40)])),
  )
  await page.waitForFunction(() => document.querySelector('#track').options.length === 2)
  await $('#title').fill('Rocks <script> & snow')
  await $('#notes').fill('Shared by choice')
  await $('#chapters button').nth(1).click()
  assert.ok(await $('#cursor').isVisible())
  assert.equal(await $('#profile').getAttribute('aria-valuenow'), '25.00')
  await $('[data-tab="privacy"]').click()
  await $('#start').fill('1100')
  await $('#end').fill('2500')
  await $('#add-zone').click()
  await $('#export').click()
  await $('[data-kind="gpx"]').click()
  await $('#consent').check()
  const [file] = await Promise.all([page.waitForEvent('download'), $('#download').click()])
  const text = await readFile(await file.path(), 'utf8')
  assert.doesNotMatch(text, /Shared by choice|SOURCE_MARKER|ele>|script/)
  const track = parse(text)[0]
  assert.equal(track.length, 2)
  assert.ok(track[0][0][0] > 10.01 && track.at(-1).at(-1)[0] < 10.98)
  assert.deepEqual(network, [])
  assert.deepEqual(errors, [])
  console.log(
    'Chromium layout, offline HTML, track selection, keyboard masks and 100,000-fix export passed',
  )
} finally {
  await browser.close()
}
