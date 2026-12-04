import { untracked } from '@angular/core';

import { ColumnTrackSize, TableColumnInternal } from '../types/internal.types';
import { columnsByPinArr } from './column';
import type { ColumnLayoutContext, ColumnModeStrategy } from './column-mode-strategy';

/**
 * Minimum width of fractional tracks without a `minWidth` while another column
 * is resized, so they never collapse to `0fr` and can grow with the table again.
 */
export const GRID_RESIZE_MIN_TRACK_WIDTH = 20;

/** A resize updates the resized track and all fractional tracks, pixel tracks keep their size. */
const isResizedTrack = (size: ColumnTrackSize, index: number, resizedIdx: number): boolean =>
  size.unit === 'fr' || index === resizedIdx;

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
 * Computes the pixel width of every track. Pixel tracks and the `fixed`
 * column keep their size, fractional tracks share the remaining space. Like
 * the CSS grid algorithm, tracks whose share would fall below their minimum
 * width (at least `minTrackWidth`) are frozen at it and the rest is redistributed.
 */
const layoutTracks = (
  columns: TableColumnInternal[],
  sizes: ColumnTrackSize[],
  width: number,
  fixed?: { index: number; width: number },
  minTrackWidth = 0
): number[] => {
  const widths = columns.map(() => 0);
  let flexible: number[] = [];
  let remainingWidth = width;

  sizes.forEach(({ unit, value }, index) => {
    if (index === fixed?.index) {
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
 * tracks can still shrink to their minimum width (or `minTrackWidth`).
 * Without other fractional tracks, the column keeps the requested width.
 */
const limitResizedWidth = (
  columns: TableColumnInternal[],
  sizes: ColumnTrackSize[],
  width: number,
  resized: { index: number; width: number },
  minTrackWidth: number
): number => {
  const column = columns[resized.index];
  const others = sizes
    .map((size, index) => ({ size, column: columns[index] }))
    .filter((_, index) => index !== resized.index);
  if (!others.some(({ size }) => size.unit === 'fr')) {
    return atLeastMinWidth(column, resized.width);
  }

  const reserved = others.reduce(
    (total, { size, column: other }) =>
      total + atLeastMinWidth(other, size.unit === 'px' ? size.value : minTrackWidth),
    0
  );
  return atLeastMinWidth(column, Math.min(resized.width, width - reserved));
};

export class GridColumnModeStrategy implements ColumnModeStrategy {
  /** Track sizes before the running resize, so every resize step starts from the same state. */
  private resizeStartTracks?: Map<TableColumnInternal, ColumnTrackSize>;

  gridColumnTemplate(columns: TableColumnInternal[]): string {
    const ordered = columnsByPinArr(columns).flatMap(group => group.columns);
    return toGridTemplate(
      ordered,
      ordered.map(column => column.trackSize())
    );
  }

  recalculate(context: ColumnLayoutContext): void {
    untracked(() => this.distribute(context));
  }

  resizeStart(): void {
    this.resizeStartTracks = new Map();
  }

  /** Ignores `maxWidth`, as fractional tracks can only grow with the available space. */
  resizing(column: TableColumnInternal, width: number): number {
    return atLeastMinWidth(column, width);
  }

  /** Restores the track sizes before the resize, so the final width is applied to them. */
  resizeEnd(column: TableColumnInternal, width: number): number {
    this.resizeStartTracks?.forEach((size, resized) => resized.trackSize.set(size));
    this.resizeStartTracks = undefined;
    return this.resizing(column, width);
  }

  private distribute({ columns, width, forceIdx }: ColumnLayoutContext): void {
    const sizes = columns.map(column => this.getTrackSize(column));
    const layoutSizes = forceIdx >= 0 ? this.resizeTracks(columns, sizes, width, forceIdx) : sizes;

    // Lay out like CSS grid does, so the column widths match the rendered tracks.
    const widths = layoutTracks(columns, layoutSizes, width);

    columns.forEach((column, index) => {
      if (forceIdx >= 0 && isResizedTrack(sizes[index], index, forceIdx)) {
        column.trackSize.set({ unit: sizes[index].unit, value: widths[index] });
      }
      column.width.set(widths[index]);
    });
  }

  /**
   * Pins the resized column to its (limited) new width and lets the fractional
   * tracks share the rest. Returns those widths as the new track sizes.
   */
  private resizeTracks(
    columns: TableColumnInternal[],
    sizes: ColumnTrackSize[],
    width: number,
    resizedIdx: number
  ): ColumnTrackSize[] {
    const requested = { index: resizedIdx, width: columns[resizedIdx].width() };
    const fixed = {
      index: resizedIdx,
      width: limitResizedWidth(columns, sizes, width, requested, GRID_RESIZE_MIN_TRACK_WIDTH)
    };
    const widths = layoutTracks(columns, sizes, width, fixed, GRID_RESIZE_MIN_TRACK_WIDTH);
    return sizes.map((size, index) =>
      isResizedTrack(size, index, resizedIdx) ? { unit: size.unit, value: widths[index] } : size
    );
  }

  private getTrackSize(column: TableColumnInternal): ColumnTrackSize {
    if (!this.resizeStartTracks) {
      return column.trackSize();
    }
    const size = this.resizeStartTracks.get(column) ?? column.trackSize();
    this.resizeStartTracks.set(column, size);
    return size;
  }
}
