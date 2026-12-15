import { favoriteKey } from '../api'
import type { LineSummary, OpeningSummary } from '../api'

export class Favorites {
  static opening(id: string) { return favoriteKey('opening', id) }
  static variation(id: string, name: string) { return favoriteKey('variation', id, name) }
  static line(id: string, lineId: string) { return favoriteKey('line', id, lineId) }

  private readonly keys: Set<string>
  constructor(keys: string[] = []) { this.keys = new Set(keys) }

  has(key: string) { return this.keys.has(key) }

  includes(id: string, line: LineSummary) {
    return this.has(Favorites.opening(id)) ||
      this.has(Favorites.variation(id, line.variation ?? 'Main line')) ||
      this.has(Favorites.line(id, line.id))
  }

  filter(openings: OpeningSummary[]) {
    return openings.map(opening => ({
      ...opening, lines: opening.lines.filter(line => this.includes(opening.id, line)),
    })).filter(opening => opening.lines.length)
  }
}

export interface PickerProfile {
  favorites: Favorites
  saving: boolean
  toggle: (key: string) => void
  checked: (openingId: string, lineId: string, color: string) => boolean
}
