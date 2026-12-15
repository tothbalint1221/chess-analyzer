import type { AnalysisApiClient } from './AnalysisApiClient'
import type { ApiClient } from './ApiClient'
import type { ProfileApiClient } from './ProfileApiClient'
import type {
  EngineStatus,
  EvaluateRequest,
  Evaluation,
  FavoriteKey,
  HintResponse,
  MoveResponse,
  OpeningDetail,
  OpeningRecognition,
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
  ) {
    super(detail)
    this.name = 'ApiError'
  }
}

export class HttpApiClient implements ApiClient, ProfileApiClient, AnalysisApiClient {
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

  evaluate(request: EvaluateRequest): Promise<Evaluation> {
    return this.request('/analysis/evaluate', request)
  }

  /** GET without a body, POST with one, unless `method` says otherwise. */
  private async request<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
    const init: RequestInit =
      body === undefined
        ? { method }
        : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    const response = await this.fetchFn(this.baseUrl + path, init)
    if (!response.ok) {
      throw new ApiError(response.status, await errorDetail(response))
    }
    return (response.status === 204 ? undefined : response.json()) as Promise<T>
  }
}

async function errorDetail(response: Response): Promise<string> {
  try {
    const data = await response.json()
    return typeof data?.detail === 'string' ? data.detail : response.statusText
  } catch {
    return response.statusText
  }
}
