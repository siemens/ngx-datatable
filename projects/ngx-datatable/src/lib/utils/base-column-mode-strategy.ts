import { TableColumnInternal } from '../types/internal.types';
import { columnsByPinArr, gridColumnTemplate } from './column';
import type {
  ColumnLayoutContext,
  ColumnModeStrategy,
  ColumnResizeResult
} from './column-mode-strategy';

/**
 * Base for the strategies: tracks the width of a column from the start of a
 * resize, applies the user resized width within the `minWidth` and `maxWidth`
 * limits of the column and updates the layout afterwards.
 */
export abstract class BaseColumnModeStrategy implements ColumnModeStrategy {
  private drag?: { column: TableColumnInternal; width: number };

  constructor(protected readonly context: ColumnLayoutContext) {}

  gridColumnTemplate(): string {
    return gridColumnTemplate(columnsByPinArr(this.context.columns()));
  }

  /**
   * Applies the strategy specific layout. Only called while the table has a width.
   * @param resizedColumn the column the user just resized, if any.
   */
  protected abstract layout(resizedColumn?: TableColumnInternal): void;

  recalculate(resizedColumn?: TableColumnInternal): void {
    if (this.context.width()) {
      this.layout(resizedColumn);
    }
  }

  resizeStart(column: TableColumnInternal): void {
    this.drag = { column, width: column.width() };
  }

  resizing(column: TableColumnInternal, width: number): void {
    this.applyResize(column, width);
  }

  resizeEnd(column: TableColumnInternal, width: number): ColumnResizeResult {
    const oldWidth = this.drag?.column === column ? this.drag.width : column.width();
    this.drag = undefined;
    return { oldWidth, newWidth: this.applyResize(column, width) };
  }

  private applyResize(column: TableColumnInternal, width: number): number {
    const limitedWidth = this.limitWidth(column, width);
    column.width.set(limitedWidth);
    this.recalculate(column);
    return limitedWidth;
  }

  private limitWidth({ minWidth, maxWidth }: TableColumnInternal, width: number): number {
    if (minWidth && width <= minWidth) {
      return minWidth;
    }
    return maxWidth && width >= maxWidth ? maxWidth : width;
  }
}
