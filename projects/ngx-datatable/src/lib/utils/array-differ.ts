/**
 * Lightweight shallow array differ that detects in-place mutations
 * (additions, removals, reorderings, or element replacements) on the same
 * array reference in O(n) time without allocating per-element tracking records.
 *
 * When a new array reference is passed, the internal snapshot is updated and
 * `false` is returned, assuming reference changes are tracked separately
 * (for example, via Angular signal inputs).
 */
export class ArrayDiffer<T> {
  private lastRef: readonly T[] | null | undefined;
  private snapshot: T[] | null | undefined;

  hasInPlaceChanges(current: readonly T[] | null | undefined): boolean {
    if (current !== this.lastRef) {
      this.lastRef = current;
      this.snapshot = current ? current.slice() : current;
      return false;
    }

    if (!current || !this.snapshot) {
      return false;
    }

    if (current.length !== this.snapshot.length) {
      this.snapshot = current.slice();
      return true;
    }

    for (let i = 0; i < current.length; i++) {
      if (!Object.is(this.snapshot[i], current[i])) {
        this.snapshot = current.slice();
        return true;
      }
    }

    return false;
  }
}
