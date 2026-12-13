// Right Lane: back and forward through the notes opened on the Notes page.

const LIMIT = 100;

export class NoteHistory {
  #stack = $state<string[]>([]);
  #at = $state(-1);
  /** The next visit comes from stepping, not from opening something new. */
  #stepping: string | null = null;

  get canBack() {
    return this.#at > 0;
  }
  get canForward() {
    return this.#at < this.#stack.length - 1;
  }

  /** Records that `id` is now open. */
  visit(id: string | null) {
    if (!id) return;
    if (this.#stepping === id) {
      this.#stepping = null;
      return;
    }
    this.#stepping = null;
    if (this.#stack[this.#at] === id) return;
    const kept = this.#stack.slice(0, this.#at + 1).slice(-(LIMIT - 1));
    this.#stack = [...kept, id];
    this.#at = this.#stack.length - 1;
  }

  /** The id one step back or forward, already counted as visited. */
  step(direction: -1 | 1): string | null {
    const at = this.#at + direction;
    const id = this.#stack[at];
    if (id === undefined) return null;
    this.#at = at;
    this.#stepping = id;
    return id;
  }

  /** A note that no longer exists is skipped. */
  forget(id: string) {
    const before = this.#stack.slice(0, this.#at + 1).filter((entry) => entry === id).length;
    this.#stack = this.#stack.filter((entry) => entry !== id);
    this.#at = Math.min(this.#stack.length - 1, this.#at - before);
  }
}
