import { TableColumnInternal } from '../types/internal.types';
import type { ColumnLayoutContext, ColumnModeStrategy } from './column-mode-strategy';

/**
 * Base for the strategies that keep the `minWidth` and `maxWidth` limits of
 * a column while it is resized.
 */
export abstract class BaseColumnModeStrategy implements ColumnModeStrategy {
  abstract recalculate(context: ColumnLayoutContext): void;
  abstract gridColumnTemplate(columns: TableColumnInternal[]): string;

  resizeStart(_column: TableColumnInternal): void {}

  resizing(column: TableColumnInternal, width: number): number {
    return this.limitWidth(column, width);
  }

  resizeEnd(column: TableColumnInternal, width: number): number {
    return this.limitWidth(column, width);
  }

  private limitWidth({ minWidth, maxWidth }: TableColumnInternal, width: number): number {
    if (minWidth && width <= minWidth) {
      return minWidth;
    }
    return maxWidth && width >= maxWidth ? maxWidth : width;
  }
}
