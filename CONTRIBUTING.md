# Contributing to Switchback Ink

Start with the [build steps](README.md#build-and-check). Open `dist/index.html` directly after a build. The application is plain JavaScript with a small esbuild packaging step. No development server is required.

## Keep examples synthetic

Use generated coordinates for fixtures, screenshots and bug reports. Avoid attaching personal tracks, private projects or recordings. If a report concerns privacy, describe the issue with a minimal invented route. Report a suspected disclosure privately through the repository’s security reporting channel if available.

## Find the right module

- `src/import.js` reads GPX with Saxes, validates all sources, and writes fresh GPX. Do not forward source XML or GeoJSON properties.
- `src/geometry.js` measures disconnected runs, trims by travelled distance and rejects edges that may intersect exclusion circles. Preserve every break through projection and export.
- `src/project.js` owns the versioned private file, history, story and synthetic sample.
- `src/art.js` and `src/poster.js` draw deterministic vector artwork and projected public data. Keep illustrations independent of the source location.
- `src/main.js` links controls, the private map, poster and profile. `src/export.js` handles public previews and downloads.
- `scripts/` contains the offline packager, font embedding and Pages copy step.

## Before submitting

1. Add a regression case for the behavior you changed. For a privacy change, include an export and re-import check with synthetic markers and separated runs.
2. Run `npx prettier --write src scripts tests`, `npm run check` and `npm run pages`. Include the regenerated `docs/index.html`. If dependencies or credits change, refresh `NOTICE.txt` from `dist/NOTICE.txt`.
3. Inspect the synthetic example on desktop and touch sizes. The WebKit tests save screenshots to `.test-output/`. Update `docs/studio.png` when the default experience changes.
4. Keep both READMEs in sync. Mention any changed limits and which browsers you tested.

The app must still work from a single local HTML file. Keep network calls, accounts, tracking and remote asset loading out of the runtime. Contributions are under the [MIT license](LICENSE). Preserve third-party notices.
