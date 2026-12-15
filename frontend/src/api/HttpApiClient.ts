import type { ApiClient } from './ApiClient'
import type { OpeningDetail, HintResponse, MoveResponse, OpeningSummary, StartRequest, StartResponse } from './types'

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

export class HttpApiClient implements ApiClient {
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

  private async request<T>(path: string, body?: unknown): Promise<T> {
    const init: RequestInit =
      body === undefined
        ? {}
        : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    const response = await this.fetchFn(this.baseUrl + path, init)
    if (!response.ok) {
      throw new ApiError(response.status, await errorDetail(response))
    }
    return response.json() as Promise<T>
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
