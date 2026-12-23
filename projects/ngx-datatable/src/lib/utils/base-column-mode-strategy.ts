import { linkedSignal, Signal, WritableSignal } from '@angular/core';

import { ColumnWidths, MutableColumnWidths, TableColumnInternal } from '../types/internal.types';
import {
  columnsByPinArr,
  columnWidth,
  columnWidthsEqual,
  gridColumnTemplate,
  initialColumnWidth
} from './column';
import type {
  ColumnLayoutContext,
  ColumnModeStrategy,
  ColumnResizeResult
} from './column-mode-strategy';

/**
 * Base for the strategies: tracks the width of a column from the start of a
 * resize and applies the user resized width within the `minWidth` and
 * `maxWidth` limits of the column.
 *
 * The widths start from the configured column widths and are laid out again
 * whenever a signal of the layout context read by the strategy changes,
 * keeping what the user resized.
 */
export abstract class BaseColumnModeStrategy implements ColumnModeStrategy {
  private readonly layout: WritableSignal<ColumnWidths>;
  readonly widths: Signal<ColumnWidths>;
  private drag?: { column: TableColumnInternal; width: number };

  constructor(protected readonly context: ColumnLayoutContext) {
    this.layout = linkedSignal({
      source: context.columns,
      // Signals of the context read while computing are tracked as well.
      computation: (columns, previous) => this.compute(columns, previous?.value),
      equal: columnWidthsEqual
    });
    this.widths = this.layout.asReadonly();
  }

  gridColumnTemplate(): string {
    return gridColumnTemplate(columnsByPinArr(this.context.columns()), this.widths());
  }

  resizeStart(column: TableColumnInternal, _measureWidths?: () => ColumnWidths): void {
    this.drag = { column, width: columnWidth(column, this.layout()) };
  }

  resizing(column: TableColumnInternal, width: number): void {
    this.applyResize(column, width);
  }

  resizeEnd(column: TableColumnInternal, width: number): ColumnResizeResult {
    const oldWidth =
      this.drag?.column === column ? this.drag.width : columnWidth(column, this.layout());
    this.drag = undefined;
    return { oldWidth, newWidth: this.applyResize(column, width) };
  }

  /**
   * Adjusts the widths in place for the strategy specific layout. Only called
   * while the table has a width.
   * @param resizedColumn the column the user just resized, if any.
   */
  protected abstract distribute(
    columns: TableColumnInternal[],
    widths: MutableColumnWidths,
    resizedColumn?: TableColumnInternal
  ): void;

  private compute(
    columns: TableColumnInternal[],
    previous?: ColumnWidths,
    resizedColumn?: TableColumnInternal
  ): ColumnWidths {
    const defaultColumnWidth = this.context.defaultColumnWidth();
    const initialWidths = columns.map((column): [string, number] => [
      column.$$id,
      previous?.get(column.$$id) ?? initialColumnWidth(column, defaultColumnWidth)
    ]);
    const widths: MutableColumnWidths = new Map(initialWidths);
    if (this.context.width()) {
      this.distribute(columns, widths, resizedColumn);
    }
    return widths;
  }

  /** Applies the width and returns the width the column has after the layout. */
  private applyResize(column: TableColumnInternal, width: number): number {
    const limitedWidth = this.limitWidth(column, width);
    const widths = new Map(this.layout()).set(column.$$id, limitedWidth);
    const laidOut = this.compute(this.context.columns(), widths, column);
    this.layout.set(laidOut);
    return laidOut.get(column.$$id)!;
  }

  protected limitWidth({ minWidth, maxWidth }: TableColumnInternal, width: number): number {
    if (minWidth && width <= minWidth) {
      return minWidth;
    }
    return maxWidth && width >= maxWidth ? maxWidth : width;
  }
}
