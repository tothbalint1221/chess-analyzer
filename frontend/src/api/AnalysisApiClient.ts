import type { EngineStatus, EvaluateRequest, Evaluation, OpeningRecognition } from './types'

export interface ParsedMove {
  uci: string
  san: string
  comment: string | null
  variations: ParsedMove[][]
}

export interface ParsedAnalysis {
  start_fen: string
  headers: Record<string, string>
  moves: ParsedMove[]
  has_more: boolean
}

/** Free analysis: naming the opening and evaluating positions with the engine. */
export interface AnalysisApiClient {
  parseAnalysis(text: string): Promise<ParsedAnalysis>
  /** The deepest named position along the moves (UCI from the start position). */
  recognizeOpening(moves: string[]): Promise<OpeningRecognition>
  getEngine(): Promise<EngineStatus>
  /** Rejects with ApiError 409 when a newer evaluation replaced this one, 503 without an engine. */
  evaluate(request: EvaluateRequest): Promise<Evaluation>
}
