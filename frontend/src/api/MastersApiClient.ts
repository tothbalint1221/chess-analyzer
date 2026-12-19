export interface MastersPosition {
  total: number
  opening: { eco: string; name: string } | null
  moves: {
    uci: string
    san: string
    games: number
    white: number
    draws: number
    black: number
  }[]
}

export interface MastersApiClient {
  getMasters(fen: string): Promise<MastersPosition>
}
