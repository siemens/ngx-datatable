import {
  ColumnWidths,
  MutableColumnWidths,
  TableColumnGroup,
  TableColumnInternal
} from '../types/internal.types';
import { TableColumnProp } from '../types/table-column.type';
import { BaseColumnModeStrategy } from './base-column-mode-strategy';
import { columnsByPin, columnWidthsTotal } from './column';

export class FlexColumnModeStrategy extends BaseColumnModeStrategy {
  /** Columns the user resized manually, they stop auto-resizing. */
  private readonly manuallyResized = new Set<string>();

  override resizeStart(column: TableColumnInternal, measureWidths: () => ColumnWidths): void {
    super.resizeStart(column, measureWidths);

    // Drop the ids of columns that were replaced since.
    const ids = new Set(this.context.columns().map(({ $$id }) => $$id));
    for (const id of this.manuallyResized) {
      if (!ids.has(id)) {
        this.manuallyResized.delete(id);
      }
    }
    this.manuallyResized.add(column.$$id);
  }

  /** Adjusts widths according to flexGrow while respecting manually resized columns. */
  protected override distribute(columns: TableColumnInternal[], widths: MutableColumnWidths): void {
    const width = this.context.width();
    const columnsWidth = columnWidthsTotal(columns, widths);
    const totalFlexGrow = columns.reduce((total, column) => total + (column.flexGrow ?? 0), 0);

    if (columnsWidth !== width) {
      this.scaleColumns(columnsByPin(columns), widths, width, totalFlexGrow);
    }
  }

  private canAutoResize(column: TableColumnInternal): boolean {
    return !!column.canAutoResize && !this.manuallyResized.has(column.$$id);
  }

  private scaleColumns(
    colsByGroup: TableColumnGroup,
    widths: MutableColumnWidths,
    maxWidth: number,
    totalFlexGrow: number
  ): void {
    const columns: TableColumnInternal[] = Object.values(colsByGroup).flat();
    let remainingWidth = maxWidth;

    // Calculate the available width and flexGrow points for resizable columns.
    for (const column of columns) {
      if (!this.canAutoResize(column)) {
        remainingWidth -= widths.get(column.$$id)!;
        totalFlexGrow -= column.flexGrow ?? 0;
      } else {
        widths.set(column.$$id, 0);
      }
    }

    const hasMinWidth: Record<TableColumnProp, boolean> = {};

    // Distribute width until no space remains.
    do {
      const widthPerFlexPoint = remainingWidth / totalFlexGrow;
      remainingWidth = 0;

      for (const column of columns) {
        // Resize eligible columns that have not reached their minimum width.
        if (this.canAutoResize(column) && !hasMinWidth[column.prop]) {
          const newWidth = widths.get(column.$$id)! + (column.flexGrow ?? 0) * widthPerFlexPoint;
          if (column.minWidth !== undefined && newWidth < column.minWidth) {
            remainingWidth += newWidth - column.minWidth;
            widths.set(column.$$id, column.minWidth);
            hasMinWidth[column.prop] = true;
          } else {
            widths.set(column.$$id, newWidth);
          }
        }
      }
    } while (remainingWidth !== 0);

    // Adjust for any remaining difference between the computed widths and maxWidth.
    const totalWidthAchieved = columnWidthsTotal(columns, widths);
    const delta = maxWidth - totalWidthAchieved;

    if (delta === 0) {
      return;
    }

    // Adjust the first auto-resizable column that can accommodate the difference.
    const autoColumns = columns
      .filter(column => this.canAutoResize(column))
      .sort((a, b) => widths.get(a.$$id)! - widths.get(b.$$id)!);
    for (const col of autoColumns) {
      const colWidth = widths.get(col.$$id)!;
      if (
        (delta > 0 && (!col.maxWidth || colWidth + delta <= col.maxWidth)) ||
        (delta < 0 && (!col.minWidth || colWidth + delta >= col.minWidth))
      ) {
        widths.set(col.$$id, colWidth + delta);
        break;
      }
    }
  }
}
