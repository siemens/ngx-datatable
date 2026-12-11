import {
  booleanAttribute,
  computed,
  contentChild,
  Directive,
  input,
  numberAttribute,
  PipeTransform,
  Signal,
  TemplateRef
} from '@angular/core';

import {
  CellContext,
  HeaderActionsContext,
  HeaderCellContext,
  HeaderLabelContext,
  Row
} from '../../types/public.types';
import {
  CellValueTransformContext,
  TableColumn,
  TableColumnProp,
  TableColumnWidth
} from '../../types/table-column.type';
import { parseColumnWidth } from '../../utils/column-helper';
import { DataTableColumnCellDirective } from './column-cell.directive';
import { DataTableColumnGhostCellDirective } from './column-ghost-cell.directive';
import {
  DataTableColumnHeaderActionsDirective,
  DataTableColumnHeaderCellDirective,
  DataTableColumnHeaderLabelDirective
} from './column-header.directive';
import { DataTableColumnCellTreeToggle } from './tree.directive';

/**
 * Keeps `px` and `fr` sizes and coerces everything else to a number like
 * `numberAttribute`. Invalid widths become `undefined`.
 */
const columnWidthAttribute = (value: number | string | undefined): TableColumnWidth | undefined => {
  const size = typeof value === 'string' ? parseColumnWidth(value) : undefined;
  if (size) {
    return `${size.value}${size.unit}`;
  }
  // Plain numbers or numeric strings like "80"; parseColumnWidth rejects NaN and negative values.
  const pixelSize = parseColumnWidth(numberAttribute(value));
  return pixelSize?.value;
};

@Directive({
  selector: 'ngx-datatable-column'
})
export class DataTableColumnDirective<TRow extends Row> {
  /**
   * Column label. When omitted, the property value is used and decamelized.
   */
  readonly name = input<string>();

  /**
   * Property used to bind row values. When omitted, the name is converted to camel case.
   */
  readonly prop = input<TableColumnProp>();

  readonly bindAsUnsafeHtml = input(false, { transform: booleanAttribute });

  /**
   * Whether the column is frozen to the left. Default value: `false`.
   */
  readonly frozenLeft = input(false, { transform: booleanAttribute });

  /**
   * Whether the column is frozen to the right. Default value: `false`.
   */
  readonly frozenRight = input(false, { transform: booleanAttribute });

  /**
   * Grow factor relative to other columns. Available extra width is distributed
   * proportionally according to all columns' `flexGrow` values. Default value: `0`.
   */
  readonly flexGrow = input<number, number | string | undefined>(undefined, {
    transform: numberAttribute
  });

  /**
   * Whether the user can manually resize the column. Default value: `true`.
   */
  readonly resizeable = input<boolean, boolean | string | undefined>(undefined, {
    transform: booleanAttribute
  });

  /**
   * Custom client-side sort comparator. It receives cell values and their
   * respective rows; a standard two-argument comparison function is also supported.
   */
  readonly comparator = input<
    ((valueA: any, valueB: any, rowA: TRow, rowB: TRow) => number) | undefined
  >();

  /**
   * @deprecated For ordinary cells, use {@link cellValueTransform} instead.
   *
   * ```ts
   * const column: TableColumn = {
   *   // before
   *   pipe: { transform: value => doTransform(value) },
   *   // after
   *   cellValueTransform: ({ value, row, column }) => doTransform(value),
   * }
   * ```
   * When using summary rows with a {@link summaryFunc}, transform the value returned by it accordingly.
   */
  readonly pipe = input<PipeTransform | undefined>();

  /**
   * Custom transformer used to transform ordinary cell values. It receives an
   * object containing the cell value, its row, and its column.
   */
  readonly cellValueTransform = input<
    ((context: CellValueTransformContext<TRow>) => any) | undefined
  >();

  /**
   * Whether row values can be sorted by this column. Default value: `true`.
   */
  readonly sortable = input<boolean, boolean | string | undefined>(undefined, {
    transform: booleanAttribute
  });

  /**
   * Whether the column can be dragged to reorder it. Default value: `true`.
   */
  readonly draggable = input<boolean, boolean | string | undefined>(undefined, {
    transform: booleanAttribute
  });

  /**
   * Whether the column can automatically resize to fill extra space. Default value: `true`.
   */
  readonly canAutoResize = input<boolean, boolean | string | undefined>(undefined, {
    transform: booleanAttribute
  });

  /**
   * Minimum column width in pixels.
   */
  readonly minWidth = input<number, number | string | undefined>(undefined, {
    transform: numberAttribute
  });

  /**
   * Column width in pixels (a number or a `px` string), or an `fr` size.
   * Some column modes ignore the unit.
   *
   * @defaultValue `150`
   * @example
   * ```ts
   * width: 150
   * width: '150px'
   * width: '1fr'
   * ```
   */
  readonly width = input(undefined, { transform: columnWidthAttribute });

  /**
   * Maximum column width in pixels.
   */
  readonly maxWidth = input<number, number | string | undefined>(undefined, {
    transform: numberAttribute
  });

  /**
   * Whether the column displays a selection checkbox. Only applies when selection mode is `checkbox`.
   */
  readonly checkboxable = input(false, { transform: booleanAttribute });

  /**
   * Whether the header displays a selection checkbox. Only applies when selection mode is `checkbox`.
   */
  readonly headerCheckboxable = input(false, { transform: booleanAttribute });

  /**
   * CSS classes to apply to the header cell.
   */
  readonly headerClass = input<
    string | ((data: { column: TableColumn }) => string | Record<string, boolean>) | undefined
  >();

  /**
   * CSS classes to apply to the body cell.
   */
  readonly cellClass = input<
    | string
    | ((data: {
        row: TRow;
        group?: TRow[];
        column: TableColumn<TRow>;
        value: any;
        rowHeight: number;
      }) => string | Record<string, boolean>)
    | undefined
  >();
  readonly isTreeColumn = input(false, { transform: booleanAttribute });
  readonly treeLevelIndent = input<number | undefined>();
  readonly summaryFunc = input<((cells: any[]) => any) | undefined>();
  readonly summaryTemplate = input<TemplateRef<any> | undefined>();

  /**
   * Template used to render body cells.
   */
  readonly cellTemplateInput = input<TemplateRef<CellContext<TRow>> | undefined>(undefined, {
    alias: 'cellTemplate'
  });
  readonly cellTemplateQuery = contentChild(DataTableColumnCellDirective, { read: TemplateRef });

  readonly headerLabelTemplateInput = input<TemplateRef<HeaderLabelContext> | undefined>(
    undefined,
    {
      alias: 'headerLabelTemplate'
    }
  );
  readonly headerLabelTemplateQuery = contentChild(DataTableColumnHeaderLabelDirective, {
    read: TemplateRef
  });

  readonly headerActionsTemplateInput = input<TemplateRef<HeaderActionsContext> | undefined>(
    undefined,
    { alias: 'headerActionsTemplate' }
  );
  readonly headerActionsTemplateQuery = contentChild(DataTableColumnHeaderActionsDirective, {
    read: TemplateRef
  });

  readonly headerCellTemplateInput = input<TemplateRef<HeaderCellContext> | undefined>(undefined, {
    alias: 'headerCellTemplate'
  });
  readonly headerCellTemplateQuery = contentChild(DataTableColumnHeaderCellDirective, {
    read: TemplateRef
  });

  readonly treeToggleTemplateInput = input<TemplateRef<any> | undefined>(undefined, {
    alias: 'treeToggleTemplate'
  });
  readonly treeToggleTemplateQuery = contentChild(DataTableColumnCellTreeToggle, {
    read: TemplateRef
  });

  readonly ghostCellTemplateInput = input<TemplateRef<void> | undefined>(undefined, {
    alias: 'ghostCellTemplate'
  });
  readonly ghostCellTemplateQuery = contentChild(DataTableColumnGhostCellDirective, {
    read: TemplateRef
  });

  /**
   * Computed property that returns the column configuration as a TableColumn object
   */
  readonly column: Signal<TableColumn<TRow>> = computed(() => ({
    name: this.name(),
    prop: this.prop(),
    bindAsUnsafeHtml: this.bindAsUnsafeHtml(),
    frozenLeft: this.frozenLeft(),
    frozenRight: this.frozenRight(),
    flexGrow: this.flexGrow(),
    resizeable: this.resizeable(),
    comparator: this.comparator(),
    pipe: this.pipe(),
    cellValueTransform: this.cellValueTransform(),
    sortable: this.sortable(),
    draggable: this.draggable(),
    canAutoResize: this.canAutoResize(),
    minWidth: this.minWidth(),
    width: this.width(),
    maxWidth: this.maxWidth(),
    checkboxable: this.checkboxable(),
    headerCheckboxable: this.headerCheckboxable(),
    headerClass: this.headerClass(),
    cellClass: this.cellClass(),
    isTreeColumn: this.isTreeColumn(),
    treeLevelIndent: this.treeLevelIndent(),
    summaryFunc: this.summaryFunc(),
    summaryTemplate: this.summaryTemplate(),
    cellTemplate: this.cellTemplateInput() ?? this.cellTemplateQuery(),
    headerLabelTemplate: this.headerLabelTemplateInput() ?? this.headerLabelTemplateQuery(),
    headerActionsTemplate: this.headerActionsTemplateInput() ?? this.headerActionsTemplateQuery(),
    headerCellTemplate: this.headerCellTemplateInput() ?? this.headerCellTemplateQuery(),
    treeToggleTemplate: this.treeToggleTemplateInput() ?? this.treeToggleTemplateQuery(),
    ghostCellTemplate: this.ghostCellTemplateInput() ?? this.ghostCellTemplateQuery()
  }));
}
