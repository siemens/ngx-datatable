import { TableColumnInternal } from '../types/internal.types';
import { ColumnMode } from '../types/public.types';
import { BaseColumnModeStrategy } from './base-column-mode-strategy';
import { FlexColumnModeStrategy } from './flex-column-mode-strategy';
import { ForceColumnModeStrategy } from './force-column-mode-strategy';
import { GridColumnModeStrategy } from './grid-column-mode-strategy';

export interface ColumnLayoutContext {
  columns: TableColumnInternal[];
  width: number;
  allowBleed: boolean;
  verticalScrollWidth: number;
}

export interface ColumnModeStrategy {
  recalculate(context: ColumnLayoutContext): void;
  gridColumnTemplate(columns: TableColumnInternal[]): string;
  /** The user started resizing a column. `widths` are the measured widths of all columns. */
  resizeStart(column: TableColumnInternal, widths: ReadonlyMap<TableColumnInternal, number>): void;
  /**
   * Returns the width to apply on every step while the user resizes a column.
   * Callers must call `recalculate` right after, as strategies may keep
   * one-shot state for it (e.g. `ForceColumnModeStrategy`).
   */
  resizing(column: TableColumnInternal, width: number): number;
  /**
   * Returns the width to apply when the user finished resizing a column.
   * Callers must call `recalculate` right after, as strategies may keep
   * one-shot state for it (e.g. `ForceColumnModeStrategy`).
   */
  resizeEnd(column: TableColumnInternal, width: number): number;

  /** Pixel width the columns need at least, to detect a horizontal overflow. */
  totalWidth(columns: TableColumnInternal[]): number;
}

export class StandardColumnModeStrategy extends BaseColumnModeStrategy {
  recalculate(_context: ColumnLayoutContext): void {}
}

export const columnModeStrategyFactories: Record<
  ColumnMode,
  (defaultColumnWidth: number) => ColumnModeStrategy
> = {
  standard: defaultColumnWidth => new StandardColumnModeStrategy(defaultColumnWidth),
  flex: defaultColumnWidth => new FlexColumnModeStrategy(defaultColumnWidth),
  force: defaultColumnWidth => new ForceColumnModeStrategy(defaultColumnWidth),
  grid: () => new GridColumnModeStrategy()
};
