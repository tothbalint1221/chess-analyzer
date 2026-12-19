import type { AnalysisApiClient } from './AnalysisApiClient'
import type { MastersApiClient, MastersPosition } from './MastersApiClient'
import type { ApiClient } from './ApiClient'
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

export class HttpApiClient implements ApiClient, ProfileApiClient, AnalysisApiClient, RepertoireApiClient, MastersApiClient {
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
