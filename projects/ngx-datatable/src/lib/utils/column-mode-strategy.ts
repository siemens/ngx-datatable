import { TableColumnInternal } from '../types/internal.types';
import { ColumnMode } from '../types/public.types';
import { BaseColumnModeStrategy } from './base-column-mode-strategy';
import { columnsByPinArr, gridColumnTemplate } from './column';
import { FlexColumnModeStrategy } from './flex-column-mode-strategy';
import { ForceColumnModeStrategy } from './force-column-mode-strategy';

export interface ColumnLayoutContext {
  columns: TableColumnInternal[];
  width: number;
  allowBleed: boolean;
  defaultColumnWidth: number;
  verticalScrollWidth: number;
}

export interface ColumnModeStrategy {
  recalculate(context: ColumnLayoutContext): void;
  gridColumnTemplate(columns: TableColumnInternal[]): string;
  /** The user started resizing a column. */
  resizeStart(column: TableColumnInternal): void;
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
}

export class StandardColumnModeStrategy extends BaseColumnModeStrategy {
  recalculate(_context: ColumnLayoutContext): void {}

  gridColumnTemplate(columns: TableColumnInternal[]): string {
    return gridColumnTemplate(columnsByPinArr(columns));
  }
}

export const columnModeStrategyFactories: Record<ColumnMode, () => ColumnModeStrategy> = {
  standard: () => new StandardColumnModeStrategy(),
  flex: () => new FlexColumnModeStrategy(),
  force: () => new ForceColumnModeStrategy()
};
