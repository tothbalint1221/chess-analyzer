import type { Attempt, Puzzle } from './PuzzleApiClient'

export interface WoodpeckerSet {
  id: string
  title: string
  version: number
  size: number
  levels: { easy: number; medium: number; hard: number }
}

export interface Cycle {
  number: number
  planned_days: number
  started_at: string
  deadline: string
  finished_at: string | null
  total: number
  done: number
  solved: number
  seconds: number
}

export interface CycleStats extends Omit<Cycle, 'deadline'> {
  actual_days: number | null
  accuracy: number | null
  avg_seconds: number | null
}

export interface WoodpeckerRun {
  id: number
  set_id: string
  set_version: number
  started_at: string
  finished_at: string | null
  end_reason: 'completed' | 'empty_cycle' | null
}

export type WoodpeckerState =
  | { status: 'none'; run: null; cycle: null; daily_target: null; next_puzzle: null }
  | { status: 'solving' | 'resting' | 'finished'; run: WoodpeckerRun; cycle: Cycle
      daily_target: number | null; next_puzzle: Puzzle | null }

export interface WoodpeckerResult extends Attempt {
  run_id: number
  cycle: number
  puzzle_id: string
}

export interface RecordedResult {
  duplicate: boolean
  cycle: Cycle | null
  next_puzzle: Puzzle | null
}

export interface WoodpeckerApiClient {
  woodpeckerSets(): Promise<WoodpeckerSet[]>
  startWoodpecker(setId: string): Promise<WoodpeckerState>
  currentWoodpecker(): Promise<WoodpeckerState>
  recordWoodpecker(result: WoodpeckerResult): Promise<RecordedResult>
  nextWoodpeckerCycle(): Promise<WoodpeckerState>
  woodpeckerStats(runId: number): Promise<{ cycles: CycleStats[] }>
}
