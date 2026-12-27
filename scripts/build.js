import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { css, embed, notices } from './fonts.js'
import { example } from '../src/project.js'
const read = (p) => readFileSync(p, 'utf8')
const credits = [
  read('LICENSE'),
  'Saxes 6.0.0',
  read('docs/saxes-license.txt'),
  'xmlchars 2.2.0',
  read('node_modules/xmlchars/LICENSE'),
  notices,
].join('\n')
const shell = read('src/index.html').replace(/\s*(\/\* (?:APP|STYLES) \*\/)\s*/g, '$1')
const js = await build({
  entryPoints: ['src/main.js'],
  write: false,
  bundle: true,
  minify: true,
  // Escape significant tabs and newlines in generated XML character tables.
  supported: { 'template-literal': false },
  target: 'es2022',
  define: {
    SHELL: JSON.stringify(shell),
    FONT_EMBED: JSON.stringify(embed),
    CREDITS: JSON.stringify(credits),
  },
})
const document = shell
  .replace('/* STYLES */', () => css + read('src/style.css'))
  .replace('/* APP */', () => js.outputFiles[0].text)
const matches = [...document.matchAll(/<script>([\s\S]*?)<\/script>/g)]
if (matches.length !== 1) throw Error('Expected one embedded application script')
const hash = createHash('sha256').update(matches[0][1].replaceAll('\r\n', '\n')).digest('base64')
const html = document.replace("script-src 'unsafe-inline'", "script-src 'sha256-" + hash + "'")
mkdirSync('dist', { recursive: true })
writeFileSync('dist/index.html', html)
writeFileSync('dist/switchback-ink.html', html)
writeFileSync('dist/.nojekyll', '')
writeFileSync('dist/silver-pass.gpx', example())
writeFileSync('dist/NOTICE.txt', credits)
console.log('Built self-contained dist/index.html and dist/switchback-ink.html')
