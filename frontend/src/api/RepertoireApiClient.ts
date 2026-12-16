import type { Repertoire, RepertoireInput } from './types'

/** The player's own repertoires. Each one is also listed as an opening (`custom: true`) and trains like one. */
export interface RepertoireApiClient {
  /** Sorted by name. */
  listRepertoires(): Promise<Repertoire[]>
  /** Saves a new repertoire and marks it as a favorite. The returned `lines` are the move tree's leaves:
   *  repeated lines and the start of a longer line are merged, so they can differ from the input. */
  createRepertoire(input: RepertoireInput): Promise<Repertoire>
  /** Renaming keeps the id, so the training results stay. */
  updateRepertoire(id: string, input: RepertoireInput): Promise<Repertoire>
  /** Removes its favorites too. */
  deleteRepertoire(id: string): Promise<void>
}
