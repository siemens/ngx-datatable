import { ArrayDiffer } from './array-differ';

describe('ArrayDiffer', () => {
  let differ: ArrayDiffer<unknown>;

  beforeEach(() => {
    differ = new ArrayDiffer();
  });

  it('returns false on initial check and when unchanged', () => {
    const rows = [{ name: 'Ada' }, { name: 'Grace' }];

    expect(differ.hasInPlaceChanges(rows)).toBe(false);
    expect(differ.hasInPlaceChanges(rows)).toBe(false);
  });

  it('handles null and undefined values', () => {
    expect(differ.hasInPlaceChanges(undefined)).toBe(false);
    expect(differ.hasInPlaceChanges(null)).toBe(false);
    expect(differ.hasInPlaceChanges(null)).toBe(false);

    const rows = [{ name: 'Ada' }];
    expect(differ.hasInPlaceChanges(rows)).toBe(false);
    expect(differ.hasInPlaceChanges(undefined)).toBe(false);
  });

  it('detects in-place additions and removals', () => {
    const rows = [{ name: 'Ada' }];
    expect(differ.hasInPlaceChanges(rows)).toBe(false);

    rows.push({ name: 'Grace' });
    expect(differ.hasInPlaceChanges(rows)).toBe(true);
    expect(differ.hasInPlaceChanges(rows)).toBe(false);

    rows.pop();
    expect(differ.hasInPlaceChanges(rows)).toBe(true);
    expect(differ.hasInPlaceChanges(rows)).toBe(false);
  });

  it('detects in-place reorderings and element replacements', () => {
    const rows = [{ name: 'Ada' }, { name: 'Grace' }];
    expect(differ.hasInPlaceChanges(rows)).toBe(false);

    rows.reverse();
    expect(differ.hasInPlaceChanges(rows)).toBe(true);
    expect(differ.hasInPlaceChanges(rows)).toBe(false);

    rows[0] = { name: 'Hedy' };
    expect(differ.hasInPlaceChanges(rows)).toBe(true);
    expect(differ.hasInPlaceChanges(rows)).toBe(false);
  });

  it('resets snapshot without reporting an in-place change when array reference changes', () => {
    const first = [{ name: 'Ada' }];
    expect(differ.hasInPlaceChanges(first)).toBe(false);

    const second = [{ name: 'Grace' }];
    expect(differ.hasInPlaceChanges(second)).toBe(false);

    second.push({ name: 'Hedy' });
    expect(differ.hasInPlaceChanges(second)).toBe(true);
  });

  it('treats NaN elements as unchanged via Object.is', () => {
    const rows = [Number.NaN];
    expect(differ.hasInPlaceChanges(rows)).toBe(false);
    expect(differ.hasInPlaceChanges(rows)).toBe(false);
  });

  it('diffs large sparse arrays in linear time', () => {
    const sparse = new Array<unknown>(100_000);
    sparse[0] = { name: 'Ada' };

    const start = performance.now();
    expect(differ.hasInPlaceChanges(sparse)).toBe(false);
    expect(differ.hasInPlaceChanges(sparse)).toBe(false);

    sparse[50_000] = { name: 'Grace' };
    expect(differ.hasInPlaceChanges(sparse)).toBe(true);
    expect(differ.hasInPlaceChanges(sparse)).toBe(false);
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(1000);
  });
});
