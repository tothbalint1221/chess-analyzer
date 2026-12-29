import type { FavoriteKey, ProfileResponse, StatsResponse } from './types'

/** The local profile: saved settings, favorites and training statistics. */
export interface ProfileApiClient {
  getProfile(): Promise<ProfileResponse>
  saveSettings<T extends object>(settings: T): Promise<T>
  patchSettings(changes: Record<string, unknown>): Promise<Record<string, unknown>>
  addFavorite(key: FavoriteKey): Promise<void>
  removeFavorite(key: FavoriteKey): Promise<void>
  getStats(): Promise<StatsResponse>
}

export function favoriteKey(kind: 'opening', openingId: string): FavoriteKey
export function favoriteKey(kind: 'variation' | 'line', openingId: string, rest: string): FavoriteKey
export function favoriteKey(kind: 'opening' | 'variation' | 'line', openingId: string, rest?: string): FavoriteKey {
  return rest === undefined ? `${kind}:${openingId}` : `${kind}:${openingId}:${rest}`
}
