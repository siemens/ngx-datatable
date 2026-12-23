import {
  ColumnTrackSize,
  ColumnWidths,
  MutableColumnWidths,
  TableColumnInternal
} from '../types/internal.types';
import { BaseColumnModeStrategy } from './base-column-mode-strategy';
import { columnsByPinArr } from './column';
import type { ColumnResizeResult } from './column-mode-strategy';

/**
 * Minimum width of fractional tracks without a `minWidth` while another column
 * is resized, so they never collapse to `0fr` and can grow with the table again.
 */
export const GRID_RESIZE_MIN_TRACK_WIDTH = 20;

/** Rounds `fr` values so the template stays readable without visible layout drift. */
const roundFraction = (value: number): number => Math.round(value * 10_000) / 10_000;

/** Returns `width`, but at least the `minWidth` of the column. */
const atLeastMinWidth = (column: TableColumnInternal, width = 0): number =>
  Math.max(column.minWidth ?? 0, width);

/** Builds the `grid-template-columns` value for the given columns and their track sizes. */
const toGridTemplate = (columns: TableColumnInternal[], tracks: ColumnTrackSize[]): string => {
  // CSS only fills the free space when the fractions add up to at least 1.
  const totalFraction = tracks.reduce(
    (total, { unit, value }) => (unit === 'fr' ? total + value : total),
    0
  );
  const scale = totalFraction > 0 && totalFraction < 1 ? 1 / totalFraction : 1;

  return columns
    .map((column, index) => {
      const { unit, value } = tracks[index];
      if (unit === 'px') {
        return `${atLeastMinWidth(column, value)}px`;
      }
      // An explicit minimum prevents cell content from growing the track (`auto` minimum).
      return `minmax(${atLeastMinWidth(column)}px, ${roundFraction(value * scale)}fr)`;
    })
    .join(' ');
};

/**
 * Computes the pixel width of every track. Pixel tracks and the `fixed` column
 * keep their size, fractional tracks share the remaining space. Like the CSS
 * grid algorithm, tracks whose share would fall below their minimum width (at
 * least `minTrackWidth`) are frozen at it and the rest is redistributed.
 */
const layoutTracks = (
  columns: TableColumnInternal[],
  sizes: ColumnTrackSize[],
  width: number,
  fixed: { index: number; width: number },
  minTrackWidth: number
): number[] => {
  const widths = columns.map(() => 0);
  let flexible: number[] = [];
  let remainingWidth = width;

  sizes.forEach(({ unit, value }, index) => {
    if (index === fixed.index) {
      widths[index] = fixed.width;
    } else if (unit === 'px') {
      widths[index] = atLeastMinWidth(columns[index], value);
    } else {
      flexible.push(index);
      return;
    }
    remainingWidth -= widths[index];
  });

  while (flexible.length > 0) {
    remainingWidth = Math.max(0, remainingWidth);
    const totalFraction = flexible.reduce((total, index) => total + sizes[index].value, 0);
    const widthPerFraction = totalFraction > 0 ? remainingWidth / totalFraction : 0;
    const belowMinimum = flexible.filter(
      index =>
        sizes[index].value * widthPerFraction < atLeastMinWidth(columns[index], minTrackWidth)
    );

    if (belowMinimum.length === 0) {
      flexible.forEach(index => (widths[index] = sizes[index].value * widthPerFraction));
      break;
    }

    for (const index of belowMinimum) {
      widths[index] = atLeastMinWidth(columns[index], minTrackWidth);
      remainingWidth -= widths[index];
    }
    flexible = flexible.filter(index => !belowMinimum.includes(index));
  }

  return widths;
};

/**
 * Limits the requested width of the resized column, so the other fractional
 * tracks can still shrink to their minimum width (or `GRID_RESIZE_MIN_TRACK_WIDTH`).
 * The column never has to shrink below its width before the resize, and a
 * fractional column keeps at least `GRID_RESIZE_MIN_TRACK_WIDTH`, so it does not collapse.
 * Without other fractional tracks, the column keeps the requested width.
 */
const limitResizedWidth = (
  columns: TableColumnInternal[],
  sizes: ColumnTrackSize[],
  width: number,
  resizedIndex: number,
  startWidth: number,
  requestedWidth: number
): number => {
  const column = columns[resizedIndex];
  const otherIndexes = columns.map((_, index) => index).filter(index => index !== resizedIndex);

  // Nothing can shrink to make room, so the table may simply overflow.
  if (!otherIndexes.some(index => sizes[index].unit === 'fr')) {
    return atLeastMinWidth(column, requestedWidth);
  }

  // Space the other columns need at least: pixel tracks keep their size, fractional ones shrink to their minimum.
  const spaceNeededByOthers = otherIndexes.reduce((total, index) => {
    const { unit, value } = sizes[index];
    return (
      total + atLeastMinWidth(columns[index], unit === 'px' ? value : GRID_RESIZE_MIN_TRACK_WIDTH)
    );
  }, 0);

  // Never cap below the width before the resize, even if the table was already overflowing.
  const maxWidth = Math.max(width - spaceNeededByOthers, startWidth);
  const limitedWidth = Math.min(requestedWidth, maxWidth);

  // A fractional column must not collapse, or it could not grow with the table again.
  return atLeastMinWidth(
    column,
    sizes[resizedIndex].unit === 'fr'
      ? Math.max(GRID_RESIZE_MIN_TRACK_WIDTH, limitedWidth)
      : limitedWidth
  );
};

/**
 * Lays out the columns as CSS grid tracks: `px` widths stay fixed and `fr`
 * widths share the remaining space. The browser lays out the tracks, the
 * widths of the strategy are the pixel widths the tracks resolve to.
 *
 * The configured track of a column is only replaced when the user resizes it
 * (or a fractional column next to it), so switching the column mode or
 * replacing the columns starts from the configured tracks again.
 */
export class GridColumnModeStrategy extends BaseColumnModeStrategy {
  /** Tracks changed by a resize, by column id. All others keep their configured track. */
  private resizedTracks: ReadonlyMap<string, ColumnTrackSize> = new Map();
  /**
   * Tracks when the resize started, with fractional tracks converted to their
   * measured widths, and the measured width of the resized column.
   * Every resize step starts from this state.
   */
  private resizeState?: { tracks: ReadonlyMap<string, ColumnTrackSize>; startWidth: number };

  override gridColumnTemplate(): string {
    // The tracks change together with the widths, which makes the template reactive.
    this.widths();
    const ordered = columnsByPinArr(this.context.columns()).flatMap(group => group.columns);
    return toGridTemplate(
      ordered,
      ordered.map(column => this.trackOf(column))
    );
  }

  /**
   * Starts from the measured widths, so the resize follows the rendered layout:
   * fractional tracks use their rendered width as fraction.
   */
  override resizeStart(column: TableColumnInternal, measureWidths: () => ColumnWidths): void {
    super.resizeStart(column, measureWidths);
    const measured = measureWidths();
    const tracks = new Map<string, ColumnTrackSize>();
    for (const { $$id, width } of this.context.columns()) {
      const track = this.resizedTracks.get($$id) ?? width;
      const measuredWidth = measured.get($$id) ?? 0;
      tracks.set(
        $$id,
        track.unit === 'fr' && measuredWidth > 0 ? { unit: 'fr', value: measuredWidth } : track
      );
    }
    this.resizeState = { tracks, startWidth: measured.get(column.$$id) ?? 0 };
  }

  override resizeEnd(column: TableColumnInternal, width: number): ColumnResizeResult {
    const result = super.resizeEnd(column, width);
    this.resizeState = undefined;
    return result;
  }

  /** Ignores `maxWidth`, as fractional tracks can only grow with the available space. */
  protected override limitWidth(column: TableColumnInternal, width: number): number {
    return atLeastMinWidth(column, width);
  }

  /**
   * While a column is resized, pins it to its (limited) new width and lets the
   * fractional tracks share the rest. Their widths become the new tracks of the
   * resized and all fractional columns, so they keep their proportions when
   * the table resizes. Otherwise the tracks resolve against the table width.
   */
  protected override distribute(
    columns: TableColumnInternal[],
    widths: MutableColumnWidths,
    resizedColumn?: TableColumnInternal
  ): void {
    const tableWidth = this.context.width();
    const resizedIndex = resizedColumn ? columns.indexOf(resizedColumn) : -1;
    const state = this.resizeState;

    if (!resizedColumn || !state || resizedIndex < 0) {
      const sizes = columns.map(column => this.trackOf(column));
      const noFixedColumn = { index: -1, width: 0 };
      const laidOut = layoutTracks(columns, sizes, tableWidth, noFixedColumn, 0);
      columns.forEach(({ $$id }, index) => widths.set($$id, laidOut[index]));
      return;
    }

    const sizes = columns.map(column => state.tracks.get(column.$$id) ?? this.trackOf(column));
    const fixed = {
      index: resizedIndex,
      width: limitResizedWidth(
        columns,
        sizes,
        tableWidth,
        resizedIndex,
        state.startWidth,
        widths.get(resizedColumn.$$id)!
      )
    };
    const laidOut = layoutTracks(columns, sizes, tableWidth, fixed, GRID_RESIZE_MIN_TRACK_WIDTH);

    const resizedTracks = new Map(this.resizedTracks);
    columns.forEach(({ $$id }, index) => {
      widths.set($$id, laidOut[index]);
      if (sizes[index].unit === 'fr' || index === resizedIndex) {
        resizedTracks.set($$id, { unit: sizes[index].unit, value: laidOut[index] });
      }
    });
    this.resizedTracks = resizedTracks;
  }

  private trackOf({ $$id, width }: TableColumnInternal): ColumnTrackSize {
    return this.resizedTracks.get($$id) ?? width;
  }
}
