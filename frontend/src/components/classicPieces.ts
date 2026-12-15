import type { CSSProperties } from 'react'

// All pieces share a 48-unit drawing grid and a turned base.
const base = '<path d="M11 39h26l2 5H9z M13 39v-3h22v3z"/>'
const stem = '<path d="M17 25h14l-2 2c0 3 2 7 6 9H13c4-2 6-6 6-9z"/>'
const collar = '<rect x="16" y="23" width="16" height="4" rx="2"/>'
const drawings = {
  pawn: '<circle cx="24" cy="16" r="7"/>' + stem + collar + base,
  rook: '<path d="M12 9h5v5h5V9h4v5h5V9h5v10l-5 4v10l4 3H13l4-3V23l-5-4Z"/><path d="M13 18h22M17 23h14M17 33h14"/>' + base,
  bishop: '<circle cx="24" cy="7" r="2"/><path d="M24 9Q9 19 20 25h8Q39 19 24 9Z"/><path d="m29 14-6 6"/>' + stem + collar + base,
  knight: '<path d="M12 36c1-8 9-9 10-17l-9 7-5-3 10-13 1-6 5 5c11 1 16 16 11 27Z"/><path d="M24 10q11 7 8 24M17 16l2-1M10 22l1 1"/>' + base,
  queen: '<path d="m10 13 7 7 0-11 5 10 2-13 3 13 5-10-1 11 7-7-8 13H18Z"/>' +
    '<circle cx="10" cy="13" r="2"/><circle cx="17" cy="9" r="2"/><circle cx="24" cy="6" r="2"/><circle cx="32" cy="9" r="2"/><circle cx="38" cy="13" r="2"/>' + stem + collar + base,
  king: '<path d="M24 3v9m-4-5h8" stroke="#181818" stroke-width="2.5"/><path d="M18 25C3 9 19 8 24 17c5-9 21-8 6 8Z"/><path d="M24 17v6"/>' + stem + collar + base,
}

function piece(svg: string, white: boolean) {
  const fill = white ? '#fff' : '#171717'
  const ink = white ? '#141414' : '#ccc'
  const image = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
    <g fill="${fill}" stroke-linejoin="round" stroke-linecap="round">
      <g stroke="#111" stroke-width="2.4">${svg}</g>
      <g stroke="${ink}" stroke-width="${white ? 1.7 : 0.6}">${svg}</g>
    </g></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(image)}")`
}

export const classicPieces: CSSProperties = Object.fromEntries(
  Object.entries(drawings).flatMap(([role, svg]) => [
    [`--white-${role}`, piece(svg, true)],
    [`--black-${role}`, piece(svg, false)],
  ]),
)
