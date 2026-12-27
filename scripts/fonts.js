import { readFileSync as read } from 'node:fs'
const fonts = [
  ['Barlow', '@fontsource/barlow-condensed', 'barlow-condensed-latin-800-normal', 800],
  ['Plex', '@fontsource/ibm-plex-mono', 'ibm-plex-mono-latin-500-normal', 500],
  ['Manrope', '@fontsource-variable/manrope', 'manrope-latin-wght-normal', '200 800'],
]
function face([name, pkg, file, weight]) {
  const data = read('node_modules/' + pkg + '/files/' + file + '.woff2').toString('base64')
  return `@font-face{font-family:${name};font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${data}) format('woff2')}`
}
export const css = fonts.map(face).join('\n')
const license = (pkg) => read('node_modules/' + pkg + '/LICENSE', 'utf8').replace(/[ \t]+$/gm, '')
export const notices = fonts.map(([, pkg]) => license(pkg)).join('\n')
export const embed =
  '<style>' +
  fonts.slice(0, 2).map(face).join('') +
  '</style><!--' +
  fonts
    .slice(0, 2)
    .map(([, pkg]) => license(pkg))
    .join('\n')
    .replace(/-{2,}/g, '-') +
  '-->'
