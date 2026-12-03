import { WritableSignal } from '@angular/core';

import { ValueGetter } from '../utils/column-prop-getters';
import { Row, SortDirection, TreeStatus } from './public.types';
import { TableColumn, TableColumnProp } from './table-column.type';

export type PinDirection = 'left' | 'center' | 'right';

export interface PinnedColumns {
  type: PinDirection;
  columns: TableColumnInternal[];
}

export interface ColumnGroupWidth {
  left: number;
  center: number;
  right: number;
  total: number;
}

export interface ColumnResizeEventInternal {
  column: TableColumnInternal;
  prevValue: number;
  newValue: number;
}

export interface ReorderEventInternal {
  column: TableColumnInternal;
  prevValue: number;
  newValue: number;
}

export interface Page {
  number: number;
  text: string;
}

export interface InnerSortEvent {
  column: SortableTableColumnInternal;
  prevValue: SortDirection | undefined;
  newValue: SortDirection | undefined;
}

export interface CellActiveEvent<TRow> {
  type: 'checkbox' | 'click' | 'dblclick' | 'keydown' | 'mouseenter';
  event: Event;
  row: TRow;
  group?: TRow[];
  rowHeight?: number;
  column?: TableColumn;
  value?: any;
  cellElement?: HTMLElement;
  treeStatus?: TreeStatus;
}

export interface ColumnTrackSize {
  unit: 'px' | 'fr';
  value: number;
}

export interface BaseTableColumnInternal<TRow extends Row = any> extends Omit<
  TableColumn<TRow>,
  'width'
> {
  /** Internal unique id */
  $$id: string;

  /** Internal for column width distributions */
  $$oldWidth?: number;

  /** Internal for setColumnDefaults */
  $$valueGetter: ValueGetter;

  /** Reference to the original input column provided by the consumer */
  $$originalColumn: TableColumn<TRow>;

  dragging?: boolean;

  // Those properties are never null on the internal type:
  name: string;
  width: WritableSignal<number>;
  /**
   * Configured CSS grid track size, updated when the column is resized.
   * Only used by the grid column mode, `width` holds the rendered pixel width.
   */
  trackSize: WritableSignal<ColumnTrackSize>;
  /** Current position in the internal column order. */
  sortIndex: WritableSignal<number>;
  prop: TableColumnProp;
}

export interface StandardTableColumnInternal<
  TRow extends Row = any
> extends BaseTableColumnInternal<TRow> {
  sortable?: false;
}

export interface SortableTableColumnInternal<
  TRow extends Row = any
> extends BaseTableColumnInternal<TRow> {
  comparator: Exclude<TableColumn['comparator'], undefined>;
  prop: TableColumnProp;
  sortable: true;
}

export type TableColumnInternal<TRow extends Row = any> =
  StandardTableColumnInternal<TRow> | SortableTableColumnInternal<TRow>;

export interface TableColumnGroup {
  left: TableColumnInternal[];
  center: TableColumnInternal[];
  right: TableColumnInternal[];
}

/** Represents the index of a row. */
export interface RowIndex {
  /** Index of the row. If the row is inside a group, it will hold the index the group. */
  index: number;
  /** Index of a row inside a group. Only present if the row is inside a group. */
  indexInGroup?: number;
}

/** Identifies a row within the outer row or group collection. */
export interface RowLocation {
  outerIndex: number;
  innerIndex?: number;
}
