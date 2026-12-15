import type { HintResponse, MoveResponse, OpeningSummary, StartRequest, StartResponse } from './types'

/** Everything the UI needs from the backend. Pages depend on this, not on fetch. */
export interface ApiClient {
  getOpenings(): Promise<OpeningSummary[]>
  startTraining(request: StartRequest): Promise<StartResponse>
  playMove(sessionId: string, move: string): Promise<MoveResponse>
  getHint(sessionId: string): Promise<HintResponse>
}
