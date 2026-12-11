import {
  ColumnTrackSize,
  PinnedColumns,
  TableColumnGroup,
  TableColumnInternal
} from '../types/internal.types';

/**
 * Returns the columns by pin.
 */
export const columnsByPin = (cols: TableColumnInternal[]) => {
  const ret: TableColumnGroup = {
    left: [],
    center: [],
    right: []
  };

  if (cols) {
    for (const col of cols) {
      if (col.frozenLeft) {
        ret.left.push(col);
      } else if (col.frozenRight) {
        ret.right.push(col);
      } else {
        ret.center.push(col);
      }
    }
  }

  return ret;
};

/** A pixel width, as the column modes other than `grid` compute them. */
export const pxWidth = (value: number): ColumnTrackSize => ({ unit: 'px', value });

/**
 * Pixel width of a column in the column modes other than `grid`, which cannot
 * lay out fractional tracks: `fr` widths fall back to the default column width.
 */
export const columnPixelWidth = (
  column: TableColumnInternal,
  defaultColumnWidth: number
): number => {
  const { unit, value } = column.width();
  return unit === 'px' ? value : defaultColumnWidth;
};

/** Equality for the column width signal, so writes of an unchanged width do not notify. */
export const columnWidthEqual = (a: ColumnTrackSize, b: ColumnTrackSize): boolean =>
  a.unit === b.unit && a.value === b.value;

/**
 * Calculates the total pixel width of all columns
 */
export const columnTotalWidth = (columns: TableColumnInternal[], defaultColumnWidth: number) =>
  columns.reduce((total, column) => total + columnPixelWidth(column, defaultColumnWidth), 0);

/**
 * Builds the `grid-template-columns` value for the combined css-grid.
 * Produces one track per column, sized by the column's current width, in the
 * pinned render order (left, center, right). Header and body rows share this
 * single definition so every cell aligns to the same column tracks.
 *
 * `minWidth`/`maxWidth` are baked into the track via `clamp()`/`min()`/`max()`
 * so the constraints are enforced once on the shared grid instead of per cell.
 */
export const gridColumnTemplate = (cols: PinnedColumns[], defaultColumnWidth: number): string => {
  return cols
    .flatMap(group => group.columns)
    .map(column => gridColumnTrack(column, defaultColumnWidth))
    .join(' ');
};

const gridColumnTrack = (column: TableColumnInternal, defaultColumnWidth: number): string => {
  const width = `${columnPixelWidth(column, defaultColumnWidth)}px`;
  const min = column.minWidth ? `${column.minWidth}px` : undefined;
  const max = column.maxWidth ? `${column.maxWidth}px` : undefined;
  if (min && max) {
    return `clamp(${min}, ${width}, ${max})`;
  }
  if (min) {
    return `max(${min}, ${width})`;
  }
  if (max) {
    return `min(${max}, ${width})`;
  }
  return width;
};

export const columnsByPinArr = (val: TableColumnInternal[]): PinnedColumns[] => {
  const colsByPin = columnsByPin(val);
  return [
    { type: 'left' as const, columns: colsByPin.left },
    { type: 'center' as const, columns: colsByPin.center },
    { type: 'right' as const, columns: colsByPin.right }
  ];
};
