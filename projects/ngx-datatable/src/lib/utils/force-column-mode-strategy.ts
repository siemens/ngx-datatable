import { MutableColumnWidths, TableColumnInternal } from '../types/internal.types';
import { BaseColumnModeStrategy } from './base-column-mode-strategy';

export class ForceColumnModeStrategy extends BaseColumnModeStrategy {
  /**
   * Distributes available space among columns to the right of a resized column,
   * overflowing when necessary and respecting minimum and maximum widths.
   */
  protected override distribute(
    columns: TableColumnInternal[],
    widths: MutableColumnWidths,
    resizedColumn?: TableColumnInternal
  ): void {
    const width = this.context.width();
    const scrollbarH = this.context.scrollbarH();
    const defaultColumnWidth = this.context.defaultColumnWidth();
    const verticalScrollWidth = this.context.verticalScrollWidth();

    // Only redistribute to the right of the column being resized; otherwise
    // (e.g. on a table width change) treat it as if no column was resized.
    const forceIdx = resizedColumn ? columns.indexOf(resizedColumn) : -1;

    const columnsToResize = columns
      .slice(forceIdx + 1, columns.length)
      .filter(c => c.canAutoResize !== false);

    let additionWidthPerColumn: number;
    let exceedsWindow: boolean;
    let contentWidth = this.getContentWidth(columns, widths, defaultColumnWidth);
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
        const currentWidth = widths.get(column.$$id)!;

        if (bleed) {
          widths.set(column.$$id, currentWidth || defaultColumnWidth);
        } else {
          const newSize = (currentWidth || defaultColumnWidth) + additionWidthPerColumn;

          if (column.minWidth && newSize < column.minWidth) {
            widths.set(column.$$id, column.minWidth);
            columnsProcessed.push(column);
          } else if (column.maxWidth && newSize > column.maxWidth) {
            widths.set(column.$$id, column.maxWidth);
            columnsProcessed.push(column);
          } else {
            widths.set(column.$$id, newSize);
          }
        }

        widths.set(column.$$id, Math.max(0, widths.get(column.$$id)!));
      }

      contentWidth = this.getContentWidth(columns, widths, defaultColumnWidth);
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

  private getContentWidth(
    columns: TableColumnInternal[],
    widths: MutableColumnWidths,
    defaultColumnWidth: number
  ): number {
    let contentWidth = 0;

    for (const column of columns) {
      contentWidth += widths.get(column.$$id)! || defaultColumnWidth;
    }

    return contentWidth;
  }
}
