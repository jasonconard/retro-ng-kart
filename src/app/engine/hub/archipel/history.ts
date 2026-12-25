/** Annuler et refaire : les états d'une construction, jamais modifiés sur place */
const DEPTH = 100;

export class History<T> {
  private past: T[] = [];
  private future: T[] = [];

  constructor(private now: T) {}

  get state(): T {
    return this.now;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Un nouvel état : ce qui avait été annulé ne se refait plus */
  push(state: T) {
    this.past = [...this.past.slice(1 - DEPTH), this.now];
    this.future = [];
    this.now = state;
  }

  undo(): T {
    if (this.canUndo) {
      this.future = [...this.future, this.now];
      this.now = this.past.at(-1);
      this.past = this.past.slice(0, -1);
    }
    return this.now;
  }

  redo(): T {
    if (this.canRedo) {
      this.past = [...this.past, this.now];
      this.now = this.future.at(-1);
      this.future = this.future.slice(0, -1);
    }
    return this.now;
  }
}
