import {
  ColumnWidths,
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

/**
 * Calculates the total width of all columns
 */
export const columnTotalWidth = (columns: TableColumnInternal[]) =>
  columns.reduce((total, column) => total + column.currentWidth(), 0);

/**
 * Calculates the total width of the columns from the given widths, e.g. while a
 * strategy lays out the columns.
 */
export const columnWidthsTotal = (columns: TableColumnInternal[], widths: ColumnWidths) =>
  columns.reduce((total, column) => total + columnWidth(column, widths), 0);

/**
 * Equality for column widths, so a layout with unchanged widths does not notify.
 */
export const columnWidthsEqual = (a: ColumnWidths, b: ColumnWidths): boolean =>
  a.size === b.size && Array.from(a).every(([column, width]) => b.get(column) === width);

/**
 * Returns the width in pixels of a column before it is laid out. Only `px` widths
 * are used, other units fall back to the default column width.
 */
export const initialColumnWidth = (
  { width }: TableColumnInternal,
  defaultColumnWidth: number
): number => (width.unit === 'px' ? width.value : defaultColumnWidth);

/**
 * Returns the current width of a column, falling back to its initial width.
 */
export const columnWidth = (
  column: TableColumnInternal,
  widths: ColumnWidths,
  defaultColumnWidth = 150
): number => widths.get(column.$$id) ?? initialColumnWidth(column, defaultColumnWidth);

/**
 * Builds the `grid-template-columns` value for the combined css-grid.
 * Produces one track per column, sized by the column's current width, in the
 * pinned render order (left, center, right). Header and body rows share this
 * single definition so every cell aligns to the same column tracks.
 *
 * `minWidth`/`maxWidth` are baked into the track via `clamp()`/`min()`/`max()`
 * so the constraints are enforced once on the shared grid instead of per cell.
 */
export const gridColumnTemplate = (cols: PinnedColumns[], widths: ColumnWidths): string => {
  return cols
    .flatMap(group => group.columns)
    .map(column => gridColumnTrack(column, widths))
    .join(' ');
};

const gridColumnTrack = (column: TableColumnInternal, widths: ColumnWidths): string => {
  const width = `${columnWidth(column, widths)}px`;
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
