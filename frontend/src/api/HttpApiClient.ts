import type { AnalysisApiClient, ParsedAnalysis } from './AnalysisApiClient'
import type { MastersApiClient, MastersPosition } from './MastersApiClient'
import type { ApiClient } from './ApiClient'
import type { PuzzleApiClient, Puzzle, PuzzleCatalog, PuzzleFilter, Attempt, Attempts, PuzzleScore } from './PuzzleApiClient'
import type { GamesApiClient, GameImport, GameList, GameReview, ImportResult, ReviewOptions, ReviewStatus, SavedGame } from './GamesApiClient'
import type { WoodpeckerApiClient, WoodpeckerResult, WoodpeckerState, WoodpeckerSet, RecordedResult, CycleStats } from './WoodpeckerApiClient'
import type { ProfileApiClient } from './ProfileApiClient'
import type { RepertoireApiClient } from './RepertoireApiClient'
import type {
  EngineStatus,
  EvaluateRequest,
  Evaluation,
  FavoriteKey,
  HintResponse,
  MoveResponse,
  OpeningDetail,
  OpeningRecognition,
  Repertoire,
  RepertoireInput,
  OpeningSummary,
  ProfileResponse,
  StartRequest,
  StartResponse,
  StatsResponse,
} from './types'

/** The backend answered with an error status. `detail` is the server's message. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
    readonly reason?: string,
  ) {
    super(detail)
    this.name = 'ApiError'
  }
}

export class HttpApiClient implements ApiClient, ProfileApiClient, AnalysisApiClient, RepertoireApiClient, MastersApiClient, GamesApiClient, PuzzleApiClient, WoodpeckerApiClient {
  constructor(
    private readonly baseUrl = '/api',
    private readonly fetchFn: typeof fetch = (...args) => fetch(...args),
  ) {}

  getOpenings(): Promise<OpeningSummary[]> {
    return this.request('/openings')
  }

  getOpening(id: string): Promise<OpeningDetail> {
    return this.request('/openings/' + encodeURIComponent(id))
  }

  startTraining(request: StartRequest): Promise<StartResponse> {
    return this.request('/training', request)
  }

  playMove(sessionId: string, move: string): Promise<MoveResponse> {
    return this.request(`/training/${encodeURIComponent(sessionId)}/move`, { move })
  }

  getHint(sessionId: string): Promise<HintResponse> {
    return this.request(`/training/${encodeURIComponent(sessionId)}/hint`)
  }

  getProfile(): Promise<ProfileResponse> {
    return this.request('/profile')
  }

  saveSettings<T extends object>(settings: T): Promise<T> {
    return this.request('/profile/settings', settings, 'PUT')
  }

  patchSettings(changes: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request('/profile/settings', changes, 'PATCH')
  }

  addFavorite(key: FavoriteKey): Promise<void> {
    return this.request('/profile/favorites/' + encodeURIComponent(key), undefined, 'PUT')
  }

  removeFavorite(key: FavoriteKey): Promise<void> {
    return this.request('/profile/favorites/' + encodeURIComponent(key), undefined, 'DELETE')
  }

  getStats(): Promise<StatsResponse> {
    return this.request('/stats')
  }

  recognizeOpening(moves: string[]): Promise<OpeningRecognition> {
    return this.request('/analysis/opening', { moves })
  }

  getEngine(): Promise<EngineStatus> {
    return this.request('/analysis/engine')
  }

  getMasters(fen: string): Promise<MastersPosition> {
    return this.request('/explorer/masters?' + new URLSearchParams({ fen }))
  }

  parseAnalysis(text: string): Promise<ParsedAnalysis> {
    return this.request('/analysis/pgn', { text })
  }

  evaluate(request: EvaluateRequest): Promise<Evaluation> {
    return this.request('/analysis/evaluate', request)
  }

  listRepertoires(): Promise<Repertoire[]> {
    return this.request('/repertoires')
  }

  createRepertoire(input: RepertoireInput): Promise<Repertoire> {
    return this.request('/repertoires', input)
  }

  updateRepertoire(id: string, input: RepertoireInput): Promise<Repertoire> {
    return this.request('/repertoires/' + encodeURIComponent(id), input, 'PUT')
  }

  deleteRepertoire(id: string): Promise<void> {
    return this.request('/repertoires/' + encodeURIComponent(id), undefined, 'DELETE')
  }

  importGames(input: GameImport): Promise<ImportResult> {
    return this.request('/games/import', input)
  }

  listGames(limit: number, offset: number): Promise<GameList> {
    return this.request(`/games?limit=${limit}&offset=${offset}`)
  }

  getGame(id: string): Promise<SavedGame> {
    return this.request('/games/' + encodeURIComponent(id))
  }

  reviewGame(id: string, options: ReviewOptions): Promise<ReviewStatus> {
    return this.request('/games/' + encodeURIComponent(id) + '/review', options)
  }

  reviewPending(options: ReviewOptions): Promise<{ queued: number }> {
    return this.request('/games/review', options)
  }

  getReview(id: string): Promise<GameReview> {
    return this.request('/games/' + encodeURIComponent(id) + '/review')
  }

  woodpeckerSets(): Promise<WoodpeckerSet[]> {
    return this.request('/woodpecker/sets')
  }

  currentWoodpecker(): Promise<WoodpeckerState> {
    return this.request('/woodpecker/runs/current')
  }

  startWoodpecker(setId: string): Promise<WoodpeckerState> {
    return this.request('/woodpecker/runs', { set_id: setId })
  }

  recordWoodpecker(result: WoodpeckerResult): Promise<RecordedResult> {
    return this.request('/woodpecker/runs/current/results', result)
  }

  nextWoodpeckerCycle(): Promise<WoodpeckerState> {
    return this.request('/woodpecker/runs/current/cycles', {})
  }

  woodpeckerStats(runId: number): Promise<{ cycles: CycleStats[] }> {
    return this.request('/woodpecker/runs/' + encodeURIComponent(runId) + '/stats')
  }

  puzzleThemes(): Promise<PuzzleCatalog> {
    return this.request('/puzzles/themes')
  }

  nextPuzzle(filter: PuzzleFilter): Promise<Puzzle> {
    return this.request('/puzzles/next', filter)
  }

  puzzle(id: string): Promise<Puzzle> {
    return this.request('/puzzles/' + encodeURIComponent(id))
  }

  submitAttempt(id: string, attempt: Attempt): Promise<PuzzleScore> {
    return this.request('/puzzles/' + encodeURIComponent(id) + '/attempts', attempt)
  }

  puzzleAttempts(before?: number): Promise<Attempts> {
    return this.request('/puzzles/attempts?limit=20' + (before == null ? '' : '&before=' + before))
  }

  /** GET without a body, POST with one, unless `method` says otherwise. */
  private async request<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
    const init: RequestInit =
      body === undefined
        ? { method }
        : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    const response = await this.fetchFn(this.baseUrl + path, init)
    if (!response.ok) {
      const data = await response.json().catch(() => null)
      throw new ApiError(response.status,
        typeof data?.detail === 'string' ? data.detail : response.statusText,
        typeof data?.reason === 'string' ? data.reason : undefined)
    }
    return (response.status === 204 ? undefined : response.json()) as Promise<T>
  }
}
