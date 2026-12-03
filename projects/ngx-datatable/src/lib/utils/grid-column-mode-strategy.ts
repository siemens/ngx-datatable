import { signal, untracked } from '@angular/core';

import { TableColumnInternal } from '../types/internal.types';
import { columnsByPinArr } from './column';
import { ColumnTrackSize, parseColumnWidth } from './column-helper';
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

export class GridColumnModeStrategy implements ColumnModeStrategy {
  /** Track sizes set by a manual resize. They take precedence over the configured width. */
  private readonly resizedTracks = new WeakMap<TableColumnInternal, ColumnTrackSize>();
  /** Track sizes of the running resize. They are replaced by the final ones when it ends. */
  private liveTracks = new WeakMap<TableColumnInternal, ColumnTrackSize>();
  private isResizing = false;
  private readonly resizedTracksVersion = signal(0);

  gridColumnTemplate(columns: TableColumnInternal[]): string {
    this.resizedTracksVersion();
    const ordered = columnsByPinArr(columns).flatMap(group => group.columns);
    const tracks = ordered.map(column => this.liveTracks.get(column) ?? this.getTrackSize(column));
    // CSS only fills the free space when the fractions add up to at least 1.
    const totalFraction = tracks.reduce(
      (total, { unit, value }) => (unit === 'fr' ? total + value : total),
      0
    );
    const scale = totalFraction > 0 && totalFraction < 1 ? 1 / totalFraction : 1;

    return ordered
      .map((column, index) => {
        const { unit, value } = tracks[index];
        if (unit === 'px') {
          return `${atLeastMinWidth(column, value)}px`;
        }
        // An explicit minimum prevents cell content from growing the track (`auto` minimum).
        return `minmax(${atLeastMinWidth(column)}px, ${roundFraction(value * scale)}fr)`;
      })
      .join(' ');
  }

  recalculate(context: ColumnLayoutContext): void {
    untracked(() => this.distribute(context));
  }

  /** Keeps the track sizes of the running resize temporary until it ends. */
  resizeStart(): void {
    this.isResizing = true;
  }

  /** Ignores `maxWidth`, as fractional tracks can only grow with the available space. */
  resizing(column: TableColumnInternal, width: number): number {
    return atLeastMinWidth(column, width);
  }

  resizeEnd(column: TableColumnInternal, width: number): number {
    this.isResizing = false;
    this.liveTracks = new WeakMap();
    this.resizedTracksVersion.update(version => version + 1);
    return this.resizing(column, width);
  }

  private distribute({ columns, width, forceIdx }: ColumnLayoutContext): void {
    const isResize = forceIdx >= 0;
    let sizes = columns.map(column => this.getTrackSize(column));
    const isResizedTrack = (index: number) => sizes[index].unit === 'fr' || index === forceIdx;

    if (isResize) {
      // Pin the resized column to its (limited) new width and let the fractional
      // tracks share the rest, then use those widths as the new track sizes.
      const resized = this.layout(
        columns,
        sizes,
        width,
        { index: forceIdx, width: this.limitResizedWidth(columns, sizes, width, forceIdx) },
        GRID_RESIZE_MIN_TRACK_WIDTH
      );
      sizes = sizes.map((size, index) =>
        isResizedTrack(index) ? { unit: size.unit, value: resized[index] } : size
      );
    }

    // Lay out like CSS grid does, so the column widths match the rendered tracks.
    const widths = this.layout(columns, sizes, width);

    columns.forEach((column, index) => {
      if (isResize && isResizedTrack(index)) {
        const tracks = this.isResizing ? this.liveTracks : this.resizedTracks;
        tracks.set(column, { unit: sizes[index].unit, value: widths[index] });
      }
      column.width.set(widths[index]);
    });

    if (isResize) {
      this.resizedTracksVersion.update(version => version + 1);
    }
  }

  /**
   * Limits the requested width of the resized column, so the other fractional
   * tracks can still shrink to their minimum width (or
   * {@link GRID_RESIZE_MIN_TRACK_WIDTH}). Without other fractional tracks, the
   * column keeps the requested width.
   */
  private limitResizedWidth(
    columns: TableColumnInternal[],
    sizes: ColumnTrackSize[],
    width: number,
    resizedIdx: number
  ): number {
    const column = columns[resizedIdx];
    const others = sizes
      .map((size, index) => ({ size, column: columns[index] }))
      .filter((_, index) => index !== resizedIdx);
    if (!others.some(({ size }) => size.unit === 'fr')) {
      return atLeastMinWidth(column, column.width());
    }

    const reserved = others.reduce(
      (total, { size, column: other }) =>
        total +
        atLeastMinWidth(other, size.unit === 'px' ? size.value : GRID_RESIZE_MIN_TRACK_WIDTH),
      0
    );
    return atLeastMinWidth(column, Math.min(column.width(), width - reserved));
  }

  /**
   * Computes the pixel width of every track. Pixel tracks and the `fixed`
   * column keep their size, fractional tracks share the remaining space. Like
   * the CSS grid algorithm, tracks whose share would fall below their minimum
   * width (at least `minTrackWidth`) are frozen at it and the rest is redistributed.
   */
  private layout(
    columns: TableColumnInternal[],
    sizes: ColumnTrackSize[],
    width: number,
    fixed?: { index: number; width: number },
    minTrackWidth = 0
  ): number[] {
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
  }

  /** The track size without the running resize, so every resize step starts from the same state. */
  private getTrackSize(column: TableColumnInternal): ColumnTrackSize {
    return (
      this.resizedTracks.get(column) ??
      parseColumnWidth(column.$$originalColumn.width) ?? { unit: 'px', value: column.width() }
    );
  }
}
