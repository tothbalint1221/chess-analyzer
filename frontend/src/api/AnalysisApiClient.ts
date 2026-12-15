import type { EngineStatus, EvaluateRequest, Evaluation, OpeningRecognition } from './types'

/** Free analysis: naming the opening and evaluating positions with the engine. */
export interface AnalysisApiClient {
  /** The deepest named position along the moves (UCI from the start position). */
  recognizeOpening(moves: string[]): Promise<OpeningRecognition>
  getEngine(): Promise<EngineStatus>
  /** Rejects with ApiError 409 when a newer evaluation replaced this one, 503 without an engine. */
  evaluate(request: EvaluateRequest): Promise<Evaluation>
}
