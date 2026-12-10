import { untracked } from '@angular/core';

import { TableColumnInternal } from '../types/internal.types';
import { BaseColumnModeStrategy } from './base-column-mode-strategy';
import { columnsByPinArr, gridColumnTemplate, updateWidth } from './column';
import type { ColumnLayoutContext } from './column-mode-strategy';

export class ForceColumnModeStrategy extends BaseColumnModeStrategy {
  /**
   * Column resized by the latest `resizing`/`resizeEnd` call. The datatable
   * recalculates right after each of them, and `distribute` consumes it.
   */
  private resizingColumn?: TableColumnInternal;

  override resizing(column: TableColumnInternal, width: number): number {
    this.resizingColumn = column;
    return super.resizing(column, width);
  }

  override resizeEnd(column: TableColumnInternal, width: number): number {
    this.resizingColumn = column;
    return super.resizeEnd(column, width);
  }

  gridColumnTemplate(columns: TableColumnInternal[]): string {
    return gridColumnTemplate(columnsByPinArr(columns));
  }

  /**
   * Distributes available space among columns to the right of a resized column,
   * overflowing when necessary and respecting minimum and maximum widths.
   */
  recalculate(context: ColumnLayoutContext): void {
    untracked(() => this.distribute(context));
  }

  private distribute({
    columns,
    width,
    allowBleed,
    defaultColumnWidth,
    verticalScrollWidth
  }: ColumnLayoutContext): void {
    // Only redistribute to the right of the column being resized; otherwise
    // (e.g. on a table width change) treat it as if no column was resized.
    const forceIdx = this.resizingColumn ? columns.indexOf(this.resizingColumn) : -1;
    this.resizingColumn = undefined;

    const columnsToResize = columns
      .slice(forceIdx + 1, columns.length)
      .filter(c => c.canAutoResize !== false);

    let additionWidthPerColumn: number;
    let exceedsWindow: boolean;
    let contentWidth = this.getContentWidth(columns, defaultColumnWidth);
    let remainingWidth = width - contentWidth;
    const initialRemainingWidth = remainingWidth;
    let bleed: boolean;
    let columnsProcessed: TableColumnInternal[];

    do {
      additionWidthPerColumn = remainingWidth / columnsToResize.length;
      exceedsWindow = contentWidth >= width;
      // Do not bleed when the initial difference equals the vertical scrollbar width.
      bleed = exceedsWindow && allowBleed && initialRemainingWidth !== -1 * verticalScrollWidth;
      columnsProcessed = [];

      for (const column of columnsToResize) {
        if (bleed) {
          column.width.update(updateWidth(column.width().value || defaultColumnWidth));
        } else {
          const newSize = (column.width().value || defaultColumnWidth) + additionWidthPerColumn;

          if (column.minWidth && newSize < column.minWidth) {
            column.width.update(updateWidth(column.minWidth));
            columnsProcessed.push(column);
          } else if (column.maxWidth && newSize > column.maxWidth) {
            column.width.update(updateWidth(column.maxWidth));
            columnsProcessed.push(column);
          } else {
            column.width.update(updateWidth(newSize));
          }
        }

        column.width.update(updateWidth(Math.max(0, column.width().value)));
      }

      contentWidth = this.getContentWidth(columns, defaultColumnWidth);
      remainingWidth = width - contentWidth;
      this.removeProcessedColumns(columnsToResize, columnsProcessed);
      // Columns clamped to their min or max width leave a delta for the remaining ones.
    } while (!bleed && columnsProcessed.length !== 0 && columnsToResize.length !== 0);
  }

  private removeProcessedColumns(
    columnsToResize: TableColumnInternal[],
    columnsProcessed: TableColumnInternal[]
  ): void {
    for (const column of columnsProcessed) {
      const index = columnsToResize.indexOf(column);
      columnsToResize.splice(index, 1);
    }
  }

  private getContentWidth(columns: TableColumnInternal[], defaultColumnWidth: number): number {
    let contentWidth = 0;

    for (const column of columns) {
      contentWidth += column.width().value || defaultColumnWidth;
    }

    return contentWidth;
  }
}
