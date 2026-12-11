import { TableColumnInternal } from '../types/internal.types';
import { columnsByPinArr, columnTotalWidth, gridColumnTemplate } from './column';
import type { ColumnLayoutContext, ColumnModeStrategy } from './column-mode-strategy';

/**
 * Base for the strategies that lay out pixel widths and keep the `minWidth`
 * and `maxWidth` limits of a column while it is resized.
 * They cannot lay out `fr` widths, so these fall back to the default column width.
 */
export abstract class BaseColumnModeStrategy implements ColumnModeStrategy {
  constructor(protected readonly defaultColumnWidth: number) {}

  abstract recalculate(context: ColumnLayoutContext): void;

  gridColumnTemplate(columns: TableColumnInternal[]): string {
    return gridColumnTemplate(columnsByPinArr(columns), this.defaultColumnWidth);
  }

  totalWidth(columns: TableColumnInternal[]): number {
    return columnTotalWidth(columns, this.defaultColumnWidth);
  }

  resizeStart(
    _column: TableColumnInternal,
    _widths: ReadonlyMap<TableColumnInternal, number>
  ): void {}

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
