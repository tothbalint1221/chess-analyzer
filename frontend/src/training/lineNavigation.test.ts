import { expect, test } from 'vitest'
import { neighbourLines } from './lineNavigation'

const openings = [
  { id: 'french', name: 'French Defense', lines: [
    { id: 'advance', name: 'Advance', moves: 8 },
    { id: 'winawer', name: 'Winawer', moves: 6 },
  ] },
  { id: 'sicilian', name: 'Sicilian Defense', lines: [{ id: 'najdorf', name: 'Najdorf', moves: 10 }] },
]

test('finds the neighbours in catalog order, across openings, without wrapping', () => {
  expect(neighbourLines(openings, 'french', 'advance').previous).toBeUndefined()
  expect(neighbourLines(openings, 'french', 'winawer').next?.line.id).toBe('najdorf')
  expect(neighbourLines(openings, 'sicilian', 'najdorf').previous?.line.id).toBe('winawer')
  expect(neighbourLines(openings, 'sicilian', 'najdorf').next).toBeUndefined()
})
