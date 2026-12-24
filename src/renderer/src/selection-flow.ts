export type Mode = 'region' | 'scroll'
type Phase = 'selecting' | 'resolving' | 'selected' | 'submitted' | 'cancelled'

/** One accepted selection per session; async window detection cannot revive a cancelled selection. */
export class SelectionFlow {
  private mode: Mode = 'region'
  private phase: Phase = 'cancelled'
  private generation = 0

  start(mode: Mode): void {
    this.mode = mode
    this.phase = 'selecting'
    this.generation++
  }

  beginSelection(): boolean {
    if (this.phase !== 'selecting' && this.phase !== 'selected') return false
    this.phase = 'selecting'
    this.generation++
    return true
  }

  resolveSelection(): number | null {
    if (this.phase !== 'selecting') return null
    this.phase = 'resolving'
    return this.generation
  }

  isResolving(token: number): boolean {
    return this.phase === 'resolving' && token === this.generation
  }

  acceptSelection(token: number): 'show-actions' | 'start-scroll' | 'ignore' {
    if (!this.isResolving(token)) return 'ignore'
    if (this.mode === 'scroll') {
      this.phase = 'submitted'
      return 'start-scroll'
    }
    this.phase = 'selected'
    return 'show-actions'
  }

  confirmSelected(): boolean {
    if (this.phase !== 'selected') return false
    this.phase = 'submitted'
    return true
  }

  cancel(): void {
    this.phase = 'cancelled'
    this.generation++
  }
}
