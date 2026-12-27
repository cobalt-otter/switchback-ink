import { webkit, firefox, chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { measure } from '../src/geometry.js'
import { parse } from '../src/import.js'

await mkdir('.test-output', { recursive: true })
const engines = { webkit, firefox, chromium }
const file = pathToFileURL(resolve('dist/index.html')).href
const secret = 'DO_NOT_SHARE_484'
const fixture = `<gpx version="1.1"><metadata><name>${secret}</name></metadata><trk><trkseg>${Array.from({ length: 51 }, (_, i) => `<trkpt lat="4.125" lon="${(31.1234567 + i * 0.001).toFixed(7)}"><ele>${i ? 100 + i : 9876}</ele><time>2014-11-23T12:24:50Z</time></trkpt>`).join('')}</trkseg></trk></gpx>`
async function run(engine, mobile) {
  const browser = await engine.launch()
  const page = await browser.newPage(
    mobile
      ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
      : { viewport: { width: 1440, height: 960 } },
  )
  page.setDefaultTimeout(20000)
  const errors = [],
    network = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) network.push(r.url())
  })
  const el = (s) => page.locator(s)
  const click = (s) => (mobile ? el(s).tap() : el(s).click())
  async function get(s) {
    const [d] = await Promise.all([page.waitForEvent('download'), click(s)])
    assert.ok(!d.suggestedFilename().includes(secret))
    return readFile(await d.path())
  }
  try {
    await page.goto(file)
    await page.evaluate(() => document.fonts.ready)
    assert.match(await el('#print').innerText(), /SILVER PASS/)
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.ok((await overflow()) <= 0)
    if (engine === webkit)
      await page.screenshot({ path: '.test-output/' + (mobile ? 'mobile' : 'desktop') + '.png' })
    await click('[data-theme="Juniper"]')
    assert.equal(await el('[data-theme="Juniper"]').getAttribute('aria-pressed'), 'true')
    await click('#undo')
    assert.equal(await el('[data-theme="Alpenglow"]').getAttribute('aria-pressed'), 'true')
    await click('#redo')
    await click('[data-tab="story"]')
    await el('#title').fill('Snow & ice')
    assert.match(await el('#print').innerText(), /SNOW & ICE/)
    await click('[data-tab="privacy"]')
    await click('#add-zone')
    assert.equal(await el('.zone').count(), 1)
    const oldPosition = await el('#position0').inputValue()
    await click('#zone-map')
    assert.notEqual(await el('#position0').inputValue(), oldPosition)
    await click('.remove-zone')
    assert.equal(await el('.zone').count(), 0)
    if (mobile) {
      await click('[data-tab="design"]')
      await click('[data-format="Portrait"]')
      assert.equal(await el('#print svg').getAttribute('viewBox'), '0 0 960 1200')
      await click('#stats')
      assert.doesNotMatch(await el('#print').innerText(), /DISTANCE/)
      await click('#design summary')
      await el('#rotation').focus()
      await page.keyboard.press('ArrowRight')
      assert.equal(await el('#rotation').inputValue(), '1')
      await click('#reset-frame')
      assert.equal(await el('#rotation').inputValue(), '0')
      await click('#profile')
      assert.ok(await el('#cursor').isVisible())
      await click('#export')
      assert.ok(await el('#share').isVisible())
      assert.ok((await overflow()) <= 0)
      await click('#share .close')
    } else {
      await el('#files').setInputFiles({
        name: secret + '.gpx',
        mimeType: 'application/gpx+xml',
        buffer: Buffer.from(fixture),
      })
      await page.waitForFunction(() => document.querySelector('#title').value === 'Untitled trail')
      await click('[data-tab="privacy"]')
      await el('#start').fill('500')
      await el('#end').fill('300')
      await click('#add-zone')
      await el('#profile').focus()
      await page.keyboard.press('ArrowRight')
      assert.ok(await el('#cursor').isVisible())
      await click('#export')
      await click('[data-kind="gpx"]')
      assert.ok(await el('#download').isDisabled())
      await el('#consent').check()
      const raw = (await get('#download')).toString()
      assert.doesNotMatch(raw, /DO_NOT_SHARE|31\.1234567|2014-11|<ele|<time|<name/)
      const m = measure(parse(raw).flat())
      assert.equal(m.lines.length, 2)
      assert.ok(m.length > 3600 && m.length < 4700)
      await click('[data-kind="svg"]')
      const svg = (await get('#download')).toString()
      assert.doesNotMatch(svg, /DO_NOT_SHARE|31\.1234567|2014-11|9,876/)
      assert.match(svg, /data:font\/woff2;base64/)
      await click('[data-kind="png"]')
      const png = await get('#download')
      assert.equal(png.readUInt32BE(16), 3600)
      assert.equal(png.readUInt32BE(20), 2400)
      assert.ok(png.length > 100000)
      await click('[data-kind="story"]')
      assert.doesNotMatch(
        (await get('#download')).toString(),
        /DO_NOT_SHARE|31\.1234567|2014-11|9,876/,
      )
      await click('#share .close')
      await click('#project')
      const app = await get('#offline')
      assert.deepEqual(app, await readFile('dist/index.html'))
      await click('#project')
      const saved = await get('#save')
      assert.match(saved.toString(), /31\.1234567/)
      await click('#reset-privacy')
      assert.equal(await el('.zone').count(), 0)
      await el('#files').setInputFiles({
        name: 'local.ink.json',
        mimeType: 'application/json',
        buffer: saved,
      })
      await page.waitForFunction(() => document.querySelector('#start').value === '500')
      assert.equal(await el('.zone').count(), 1)
      await click('[data-tab="privacy"]')
      await el('#end').fill('6000')
      assert.ok(await el('#export').isDisabled())
      assert.equal(await el('#print svg').count(), 0)
      await click('#undo')
      assert.ok(await el('#export').isEnabled())
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(network, [])
    console.log(engine.name(), mobile ? 'touch' : 'desktop', 'passed offline')
  } finally {
    if (errors.length) console.error(errors)
    await browser.close()
  }
}
await run(engines[process.env.ENGINE || 'webkit'], false)
await run(webkit, true)
