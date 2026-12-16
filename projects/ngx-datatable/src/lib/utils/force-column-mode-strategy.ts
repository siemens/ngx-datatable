import { untracked } from '@angular/core';

import { TableColumnInternal } from '../types/internal.types';
import { BaseColumnModeStrategy } from './base-column-mode-strategy';
import { columnsByPinArr, gridColumnTemplate } from './column';

export class ForceColumnModeStrategy extends BaseColumnModeStrategy {
  gridColumnTemplate(columns: TableColumnInternal[]): string {
    return gridColumnTemplate(columnsByPinArr(columns));
  }

  /**
   * Distributes available space among columns to the right of a resized column,
   * overflowing when necessary and respecting minimum and maximum widths.
   */
  protected layout(resizedColumn?: TableColumnInternal): void {
    const columns = this.context.columns();
    const width = this.context.width();
    const scrollbarH = this.context.scrollbarH();
    const defaultColumnWidth = this.context.defaultColumnWidth();
    const verticalScrollWidth = this.context.verticalScrollWidth();
    // Width signals are both read and written by the distribution algorithm.
    untracked(() =>
      this.distribute(
        columns,
        width,
        scrollbarH,
        defaultColumnWidth,
        verticalScrollWidth,
        resizedColumn
      )
    );
  }

  private distribute(
    columns: TableColumnInternal[],
    width: number,
    scrollbarH: boolean,
    defaultColumnWidth: number,
    verticalScrollWidth: number,
    resizedColumn?: TableColumnInternal
  ): void {
    // Only redistribute to the right of the column being resized; otherwise
    // (e.g. on a table width change) treat it as if no column was resized.
    const forceIdx = resizedColumn ? columns.indexOf(resizedColumn) : -1;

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
      bleed = exceedsWindow && scrollbarH && initialRemainingWidth !== -1 * verticalScrollWidth;
      columnsProcessed = [];

      for (const column of columnsToResize) {
        if (bleed) {
          column.width.update(value => value || defaultColumnWidth);
        } else {
          const newSize = (column.width() || defaultColumnWidth) + additionWidthPerColumn;

          if (column.minWidth && newSize < column.minWidth) {
            column.width.set(column.minWidth);
            columnsProcessed.push(column);
          } else if (column.maxWidth && newSize > column.maxWidth) {
            column.width.set(column.maxWidth);
            columnsProcessed.push(column);
          } else {
            column.width.set(newSize);
          }
        }

        column.width.update(value => Math.max(0, value));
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
      contentWidth += column.width() || defaultColumnWidth;
    }

    return contentWidth;
  }
}
