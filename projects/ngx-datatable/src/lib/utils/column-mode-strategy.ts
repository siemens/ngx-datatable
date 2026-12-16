import type { Signal } from '@angular/core';

import { TableColumnInternal } from '../types/internal.types';
import { ColumnMode } from '../types/public.types';
import { BaseColumnModeStrategy } from './base-column-mode-strategy';
import { columnsByPinArr, gridColumnTemplate } from './column';
import { FlexColumnModeStrategy } from './flex-column-mode-strategy';
import { ForceColumnModeStrategy } from './force-column-mode-strategy';

/**
 * Provided once when a strategy is created. Every attribute is a signal, so
 * each strategy decides what it subscribes to.
 */
export interface ColumnLayoutContext {
  columns: Signal<TableColumnInternal[]>;
  width: Signal<number>;
  scrollbarH: Signal<boolean>;
  defaultColumnWidth: Signal<number>;
  verticalScrollWidth: Signal<number>;
}

export interface ColumnResizeResult {
  /** Width of the column when the drag started. */
  oldWidth: number;
  /** Final width of the column after applying the strategy constraints. */
  newWidth: number;
}

export interface ColumnModeStrategy {
  /** Updates the layout of the columns. No-op while the table has no width. */
  recalculate(): void;
  gridColumnTemplate(columns: TableColumnInternal[]): string;
  /** The user started resizing a column. */
  resizeStart(column: TableColumnInternal): void;
  /**
   * Applies the width on every step while the user resizes a column and
   * updates the layout accordingly.
   */
  resizing(column: TableColumnInternal, width: number): void;
  /**
   * Applies the width when the user finished resizing a column, updates the
   * layout accordingly and returns the widths from before the drag and after it.
   */
  resizeEnd(column: TableColumnInternal, width: number): ColumnResizeResult;
}

export class StandardColumnModeStrategy extends BaseColumnModeStrategy {
  protected layout(): void {}

  gridColumnTemplate(columns: TableColumnInternal[]): string {
    return gridColumnTemplate(columnsByPinArr(columns));
  }
}

export const columnModeStrategyFactories: Record<
  ColumnMode,
  (context: ColumnLayoutContext) => ColumnModeStrategy
> = {
  standard: context => new StandardColumnModeStrategy(context),
  flex: context => new FlexColumnModeStrategy(context),
  force: context => new ForceColumnModeStrategy(context)
};
