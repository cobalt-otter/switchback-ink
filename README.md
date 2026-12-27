# Switchback Ink

**Make a print of a route you love. Choose how much of the trail goes with it.**

[Open the studio](https://cobalt-otter.github.io/switchback-ink/) · [Watch the quick tour](https://cobalt-otter.github.io/switchback-ink/tour/) · [Download the offline HTML](https://github.com/cobalt-otter/switchback-ink/releases/latest/download/switchback-ink.html) · [Try the synthetic GPX](examples/silver-pass.gpx) · [简体中文](README.zh-CN.md)

[![Switchback Ink showing the fictional Silver Pass route, illustrated in vermilion and indigo, with its elevation profile and four print palettes](docs/studio.png)](https://cobalt-otter.github.io/switchback-ink/)

Switchback Ink v0.1.0 turns a local GPX or GeoJSON line into a travel poster, a short trail story and a separate public track. Open one HTML file in a current browser. It works offline, without an account, a map service or a server. The studio and its exports use original procedural mountain artwork. The scenery is illustrative and unsuitable for navigation.

## Your first print

1. Start with **Silver Pass**, a completely synthetic traverse. Hover or drag over the profile to follow the route. Try a tap on the poster or use the arrow keys, Home and End on the profile.
2. **Import** a local file or drop it onto the studio. Use **Story** for a title, subtitle, units and field notes. Tap a distance milestone to see where it falls.
3. Open **Privacy**. Pick one track or keep all tracks in file order. Try cutting 500 m at both ends, then put a circle over a place you want to exclude. Tap or drag on the private map to reposition the selected circle. Its radius and position sliders also work from the keyboard.
4. Choose Alpenglow, Blue hour, Juniper or Ochre in **Design**. Set landscape, portrait or square format, adjust the stroke, rotate or scale the route, and toggle statistics. The north arrow follows rotation. Zoom and focus mode only affect your workspace.
5. Inspect the **public preview**, then open **Export** to check the chosen file. To edit later, use **Save private project** in the menu beside the logo. On a phone, tap the small arrow beside the brand.

Press **F** for focus mode and **Esc** to leave. Use **Ctrl/⌘ Z** and **Ctrl/⌘ Shift Z** outside text inputs to undo and redo up to 80 edits. Loading another file or the sample starts a new history. Save before replacing the route or closing the tab.

## What leaves the studio

| File | Contents |
| --- | --- |
| PNG | Landscape 3600 × 2400, portrait 2880 × 3600 or square 3240 × 3240 pixels. |
| SVG | Vector artwork, projected visible paths, poster text, optional metrics and embedded Latin fonts. No source file, automatic place labels, timestamps or geographic coordinate fields. Other scripts and some vector editors depend on font fallback. |
| TXT | Your title, subtitle and field notes. With statistics on, the story adds public totals, elevation milestones where available and separate section summaries for broken tracks. Notes never appear on the poster. |
| GPX | A fresh GPX 1.1 track with **precise visible coordinates** in separate segments. No elevation, source names, times, extensions, waypoints or activity metadata. |
| Private project | **Keep this file private.** Plain, unencrypted `.ink.json` contains all normalized tracks including hidden locations, optional elevations, text, settings and masks. Reopen with Import. There is no automatic save. Unsupported control characters in pasted text become spaces, including when reopening earlier projects. Notes keep tabs and line breaks. |

The app keeps work in memory. It uses no geolocation, analytics, remote fonts or external tiles. The GitHub link opens only when you choose it. For offline use, save the HTML from the link above or choose **Get offline app** from the project menu. Open that saved file directly. Browser extensions, OS backups, download history and synced folders are outside the app’s control.

### What privacy edits do

- Enter start and end trims in **whole metres** using digits only. A blank, negative, fractional or out-of-range entry pauses preview, saving and export until corrected. Trims follow cumulative distance on the selected tracks. Gaps have zero length. Cuts can interpolate a new endpoint. Trimming a loop may still leave other visits to the same spot.
- Up to eight zones, each 10–5,000 metres, apply to every selected segment. Centres stay fixed when switching tracks. **Off track** means the centre is outside the selected line. The circle can still cover nearby edges. Privacy and Export flag these zones.
- Use a zone’s **Start** or **Finish** button for exact placement. **Home** and **End** on the **Along** slider do the same. These controls use the first and last original fixes in the current selection, before trims. To cover both ends of an open route, place a zone at each.
- The private map shows the original line with approximate circles. Taps within 1.5 screen pixels snap to a single endpoint. When several distinct endpoints fall within 3 pixels, the studio asks which one you mean. Cancel leaves the previous placement unchanged. One pixel can represent hundreds of metres. Check the GPX preview before sharing.
- An edge that touches a zone, crosses it between samples or cannot be certified clear is dropped **in full**. The check covers both linear longitude/latitude and short great-circle arcs, with 10 cm extra clearance. It checks the original edge, any shortened edge and the rounded coordinates. Trimming cannot bring back an originally excluded edge. Sparse sampling can therefore remove more than the circle suggests. Isolated fixes disappear. No line joins the gap.
- The poster, profile, bounds, statistics and exports use only retained runs. Removing everything disables export. All user-entered text remains your responsibility.

**A recognizable route, distinctive profile, notes or the remaining coordinates can still identify places.** Check the result in the receiving app too. Some viewers connect separate GPX segments or smooth lines. Hide sensitive areas generously and avoid sharing GPX if precise locations should stay private.

## File and measurement limits

- UTF-8, up to 16 MiB, 64 tracks, 50,000 segments and 100,000 points including date-line splits. Large edits can take longer on phones. Use WGS84 longitude within ±180°, latitude within ±85° and a regional span of at most 6° on each axis (one unit of rounding tolerance at GPX precision).
- GPX 1.0 and 1.1 `trk/trkseg/trkpt` data, with optional decimal `ele` in metres. GPX routes and waypoints alone are unsupported. XML document types are rejected.
- GeoJSON LineString or MultiLineString, standalone or inside a Feature or FeatureCollection. Positions contain longitude, latitude and optionally elevation within ±12,000 m. Each feature becomes a track. Mixed geometry and explicit alternate coordinate systems are unsupported.
- Each segment needs two distinct points. Consecutive fixes less than 1 mm apart are collapsed. Date-line crossings are split at the seam, and longitudes are unwrapped locally for drawing. The public preview and GPX use the same coordinates rounded to nine decimal places, with +180° capped at 179.999999999°. Edges shorter than 1 mm after rounding are dropped without connecting their neighbours.
- The local equirectangular map draws straight lines between fixes. Trims, scrubbing, milestones and statistics all measure distance along those lines on a spherical Earth. Long, sparse edges at high latitude can differ from a shortest-arc calculation. Ascent sums positive elevation changes inside each retained segment, without smoothing. Noise can inflate ascent. Aggregate elevation, profile and milestones require complete visible heights.

## Build and check

Use Node.js 24 or newer and npm. Dependencies and browser binaries are needed only for development.

```sh
npm ci --ignore-scripts
npx playwright install chromium webkit
npm run check
npm run pages
```

`npm test` runs the geometry, parser, project and export tests. `npm run test:browser` builds the app, then drives WebKit desktop and touch sessions plus a separate Chromium run with networking disabled. Tests include actual downloads, hidden markers, phone and desktop map clicks, invalid trims, Chinese text fitting, high-latitude cuts and a 100,000-point route. Repeat the privacy cases on WebKit with `PRIVACY_ENGINE=webkit node --test tests/privacy-browser.js`. For optional Firefox coverage, run `npx playwright install firefox` and then `PRIVACY_ENGINE=firefox node --test tests/privacy-browser.js`. Firefox tests use a narrow touch viewport without mobile browser emulation. Run `ENGINE=chromium node tests/browser.js` for another desktop export pass after building.

`npm run build` produces identical self-contained `dist/index.html` and `dist/switchback-ink.html` files. `npm run pages` also updates the checked-in [Pages entry](docs/index.html). Serve the `docs/` directory at `/switchback-ink/` or open the HTML directly. CI checks the artifact and has read-only permissions. It does not deploy.

[Contributing](CONTRIBUTING.md) · [MIT license](LICENSE) · [Bundled software and font notices](NOTICE.txt) · [Source](https://github.com/cobalt-otter/switchback-ink)
