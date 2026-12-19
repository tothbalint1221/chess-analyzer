import type { OpeningSummary, StartRequest, StartResponse } from '../api'

export interface TrainingNames {
  opening: string
  line: string
  prefix?: string[]
  group?: OpeningSummary
}

export interface Training {
  settings: StartRequest
  names: TrainingNames
  state: StartResponse
  moves: string[]
  lastMove?: string
  feedback?: string
  hint?: string
  hintName?: string
}
