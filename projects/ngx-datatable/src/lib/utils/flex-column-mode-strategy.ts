import { untracked } from '@angular/core';

import { TableColumnGroup, TableColumnInternal } from '../types/internal.types';
import { TableColumnProp } from '../types/table-column.type';
import { BaseColumnModeStrategy } from './base-column-mode-strategy';
import { columnPixelWidth, columnsByPin, pxWidth } from './column';
import type { ColumnLayoutContext } from './column-mode-strategy';

export class FlexColumnModeStrategy extends BaseColumnModeStrategy {
  override resizeStart(column: TableColumnInternal): void {
    // Stop auto-resizing columns the user manually resizes.
    column.canAutoResize = false;
  }

  /** Adjusts widths according to flexGrow while respecting manually resized columns. */
  recalculate(context: ColumnLayoutContext): void {
    // Width signals are both read and written by the distribution algorithm.
    untracked(() => this.distribute(context));
  }

  private distribute({ columns, width }: ColumnLayoutContext): void {
    const columnsWidth = this.totalWidth(columns);
    const totalFlexGrow = columns.reduce((total, column) => total + (column.flexGrow ?? 0), 0);
    const colsByGroup = columnsByPin(columns);

    if (columnsWidth !== width) {
      this.scaleColumns(colsByGroup, width, totalFlexGrow);
    }
  }

  private scaleColumns(
    colsByGroup: TableColumnGroup,
    maxWidth: number,
    totalFlexGrow: number
  ): void {
    const columns: TableColumnInternal[] = Object.values(colsByGroup).flat();
    let remainingWidth = maxWidth;

    // Calculate the available width and flexGrow points for resizable columns.
    for (const column of columns) {
      if (!column.canAutoResize) {
        remainingWidth -= columnPixelWidth(column, this.defaultColumnWidth);
        totalFlexGrow -= column.flexGrow ?? 0;
      } else {
        column.width.set(pxWidth(0));
      }
    }

    const hasMinWidth: Record<TableColumnProp, boolean> = {};

    // Distribute width until no space remains.
    do {
      const widthPerFlexPoint = remainingWidth / totalFlexGrow;
      remainingWidth = 0;

      for (const column of columns) {
        // Resize eligible columns that have not reached their minimum width.
        if (column.canAutoResize && !hasMinWidth[column.prop]) {
          const newWidth = column.width().value + (column.flexGrow ?? 0) * widthPerFlexPoint;
          if (column.minWidth !== undefined && newWidth < column.minWidth) {
            remainingWidth += newWidth - column.minWidth;
            column.width.set(pxWidth(column.minWidth));
            hasMinWidth[column.prop] = true;
          } else {
            column.width.set(pxWidth(newWidth));
          }
        }
      }
    } while (remainingWidth !== 0);

    // Adjust for any remaining difference between the computed widths and maxWidth.
    const totalWidthAchieved = this.totalWidth(columns);
    const delta = maxWidth - totalWidthAchieved;

    if (delta === 0) {
      return;
    }

    // Adjust the first auto-resizable column that can accommodate the difference.
    for (const col of columns
      .filter(c => c.canAutoResize)
      .sort((a, b) => a.width().value - b.width().value)) {
      if (
        (delta > 0 && (!col.maxWidth || col.width().value + delta <= col.maxWidth)) ||
        (delta < 0 && (!col.minWidth || col.width().value + delta >= col.minWidth))
      ) {
        col.width.set(pxWidth(col.width().value + delta));
        break;
      }
    }
  }
}
