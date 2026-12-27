const paths = {
  chevron: 'm6 9 6 6 6-6',
  undo: 'M3 9h11a7 7 0 0 1 0 14 M9 3 3 9l6 6',
  redo: 'M21 9H10a7 7 0 0 0 0 14M15 3l6 6-6 6',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  share: 'M10 5H5q-2 0-2 2v12q0 2 2 2h12q2 0 2-2v-5M13 3h8v8M21 3 10 14',
  design:
    'M3 6h3m4 0h11M3 18h11m4 0h3M3 12h8m4 0h6M10 6a2 2 0 1 0-4 0 2 2 0 1 0 4 0m5 6a2 2 0 1 0-4 0 2 2 0 1 0 4 0m3 6a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
  story: 'M12 6Q7 2 2 5v15q5-3 10 1 5-4 10-1V5Q17 2 12 6v15',
  privacy: 'M12 2q4 3 9 4v6c0 5-5 9-9 10-4-1-9-5-9-10V6q5-1 9-4Z M8 12l3 3 5-6',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5Z M12 14v3',
  expand: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  shrink: 'M9 4v5H4m16 0h-5V4M9 20v-5H4m16 0h-5v5',
  check: 'm4 12 5 5L20 6',
  plus: 'M12 4v16M4 12h16',
  minus: 'M4 12h16',
  close: 'M5 5l14 14M5 19 19 5',
  mountain: 'm2 19 8-15 5 9 2-4 5 10Zm5-9 3 2 2-2',
  ascent: 'M3 18 20 5m-9 0h9v9',
  route:
    'M6 17a2 2 0 1 0 0 4 2 2 0 1 0 0-4Zm12-14a2 2 0 1 0 0 4 2 2 0 1 0 0-4ZM8 19h9a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h9',
  save: 'M4 3h12l5 5v13H3V3ZM8 3v6h8V3M7 21v-7h10v7',
  folder: 'M3 6V4h6l3 3h9v13H3ZM3 11h18',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 7v.5',
  landscape: 'M2 5h20v14H2Z',
  portrait: 'M5 2h14v20H5Z',
  square: 'M4 4h16v16H4Z',
  target: 'M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 12h.1',
  spark: 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z',
}
export const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`
