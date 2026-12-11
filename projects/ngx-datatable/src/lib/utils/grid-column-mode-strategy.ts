import { untracked } from '@angular/core';

import { ColumnTrackSize, TableColumnInternal } from '../types/internal.types';
import { columnsByPinArr } from './column';
import type { ColumnLayoutContext, ColumnModeStrategy } from './column-mode-strategy';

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
 * Computes the pixel width of every track while a column is resized. Pixel
 * tracks and the `fixed` column keep their size, fractional tracks share the
 * remaining space. Like the CSS grid algorithm, tracks whose share would fall
 * below their minimum width (at least `GRID_RESIZE_MIN_TRACK_WIDTH`) are frozen
 * at it and the rest is redistributed.
 */
const layoutTracks = (
  columns: TableColumnInternal[],
  sizes: ColumnTrackSize[],
  width: number,
  fixed: { index: number; width: number }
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
        sizes[index].value * widthPerFraction <
        atLeastMinWidth(columns[index], GRID_RESIZE_MIN_TRACK_WIDTH)
    );

    if (belowMinimum.length === 0) {
      flexible.forEach(index => (widths[index] = sizes[index].value * widthPerFraction));
      break;
    }

    for (const index of belowMinimum) {
      widths[index] = atLeastMinWidth(columns[index], GRID_RESIZE_MIN_TRACK_WIDTH);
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
 * widths share the remaining space. The `width` of a column holds its track
 * size, the browser lays out the tracks.
 */
export class GridColumnModeStrategy implements ColumnModeStrategy {
  /**
   * Track sizes when the resize started, with fractional tracks converted to
   * their measured widths, and the measured width of the resized column.
   * Every resize step starts from this state.
   */
  private resizeState?: {
    tracks: ReadonlyMap<TableColumnInternal, ColumnTrackSize>;
    startWidth: number;
  };
  /**
   * Resize step of the latest `resizing`/`resizeEnd` call. The datatable
   * recalculates right after each of them, and `applyResize` consumes it.
   */
  private pendingResize?: { column: TableColumnInternal; width: number; end: boolean };

  gridColumnTemplate(columns: TableColumnInternal[]): string {
    const ordered = columnsByPinArr(columns).flatMap(group => group.columns);
    return toGridTemplate(
      ordered,
      ordered.map(column => column.width())
    );
  }

  /** Fractional tracks can shrink to their `minWidth`, so only that counts. */
  totalWidth(columns: TableColumnInternal[]): number {
    return columns.reduce((total, column) => {
      const { unit, value } = column.width();
      return total + atLeastMinWidth(column, unit === 'px' ? value : 0);
    }, 0);
  }

  recalculate(context: ColumnLayoutContext): void {
    untracked(() => this.applyResize(context));
  }

  /**
   * Starts from the measured widths, so the resize follows the rendered layout:
   * fractional tracks use their rendered width as fraction.
   */
  resizeStart(column: TableColumnInternal, widths: ReadonlyMap<TableColumnInternal, number>): void {
    const tracks = new Map<TableColumnInternal, ColumnTrackSize>();
    for (const [measured, width] of widths) {
      const track = measured.width();
      tracks.set(measured, track.unit === 'fr' && width > 0 ? { unit: 'fr', value: width } : track);
    }
    this.resizeState = { tracks, startWidth: widths.get(column) ?? 0 };
  }

  /** Ignores `maxWidth`, as fractional tracks can only grow with the available space. */
  resizing(column: TableColumnInternal, width: number): number {
    return this.queueResize(column, width, false);
  }

  resizeEnd(column: TableColumnInternal, width: number): number {
    return this.queueResize(column, width, true);
  }

  private queueResize(column: TableColumnInternal, width: number, end: boolean): number {
    const limited = atLeastMinWidth(column, width);
    this.pendingResize = { column, width: limited, end };
    return limited;
  }

  /**
   * Pins the resized column to its (limited) new width and lets the fractional
   * tracks share the rest. Stores those widths as the new track sizes of the
   * resized and all fractional columns, so they keep their proportions when
   * the table resizes. Without a resize, CSS grid lays out the tracks.
   */
  private applyResize({ columns, width }: ColumnLayoutContext): void {
    const step = this.pendingResize;
    const state = this.resizeState;
    this.pendingResize = undefined;
    if (step?.end) {
      this.resizeState = undefined;
    }
    const resizedIdx = step ? columns.indexOf(step.column) : -1;
    if (!step || !state || resizedIdx < 0) {
      return;
    }

    const sizes = columns.map(column => state.tracks.get(column) ?? column.width());
    const fixed = {
      index: resizedIdx,
      width: limitResizedWidth(columns, sizes, width, resizedIdx, state.startWidth, step.width)
    };
    const widths = layoutTracks(columns, sizes, width, fixed);

    columns.forEach((column, index) => {
      const size = sizes[index];
      column.width.set(
        size.unit === 'fr' || index === resizedIdx
          ? { unit: size.unit, value: widths[index] }
          : size
      );
    });
  }
}
