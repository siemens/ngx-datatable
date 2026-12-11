import { signal } from '@angular/core';

import { ColumnTrackSize, TableColumnInternal } from '../types/internal.types';
import { Row } from '../types/public.types';
import { TableColumn, TableColumnWidth } from '../types/table-column.type';
import { camelCase, deCamelCase } from './camel-case';
import { columnWidthEqual } from './column';
import { getterForProp } from './column-prop-getters';
import { id } from './id';
import { orderByComparator } from './sort';

export const toInternalColumn = <T extends Row>(
  columns: TableColumn<T>[],
  defaultColumnWidth = 150
): TableColumnInternal<T>[] => {
  let hasTreeColumn = false;
  // TS fails to infer the type here.
  return (columns as TableColumn<T>[]).map((column, index) => {
    const prop = column.prop ?? (column.name ? camelCase(column.name) : undefined);
    // Only one column should hold the tree view,
    // Thus if multiple columns are provided with
    // isTreeColumn as true, we take only the first one
    const isTreeColumn = !!column.isTreeColumn && !hasTreeColumn;
    hasTreeColumn = hasTreeColumn || isTreeColumn;
    const width = parseColumnWidth(column.width);
    // TODO: add check if prop or name is provided if sorting is enabled.

    return {
      ...column,
      $$id: id(),
      $$originalColumn: column,
      $$valueGetter: getterForProp(prop),
      prop,
      name: column.name ?? (prop ? deCamelCase(String(prop)) : ''),
      resizeable: column.resizeable ?? true,
      sortable: column.sortable ?? true,
      comparator: column.comparator ?? orderByComparator,
      draggable: column.draggable ?? true,
      canAutoResize: column.canAutoResize ?? true,
      width: signal(width ?? { unit: 'px', value: defaultColumnWidth }, {
        equal: columnWidthEqual
      }),
      sortIndex: signal(index),
      isTreeColumn,
      // in case of the directive, those are getters, so call them explicitly.
      headerLabelTemplate: column.headerLabelTemplate,
      headerActionsTemplate: column.headerActionsTemplate,
      headerCellTemplate: column.headerCellTemplate,
      cellTemplate: column.cellTemplate,
      summaryTemplate: column.summaryTemplate,
      ghostCellTemplate: column.ghostCellTemplate,
      treeToggleTemplate: column.treeToggleTemplate
    } as TableColumnInternal; // TS cannot cast here
  });
};

const columnWidthPattern = /^\s*(\d+(?:\.\d*)?|\.\d+)(px|fr)\s*$/;

/**
 * Parses a column width into a CSS grid track size. Numbers are pixel sizes,
 * strings must be a non-negative `px` or `fr` size. Returns `undefined` otherwise.
 */
export const parseColumnWidth = (width: unknown): ColumnTrackSize | undefined => {
  if (typeof width === 'number') {
    return Number.isFinite(width) && width >= 0 ? { unit: 'px', value: width } : undefined;
  }

  const match = typeof width === 'string' ? columnWidthPattern.exec(width) : null;

  if (!match) {
    return undefined;
  }
  const value = Number(match[1]);
  const unit = match[2] as ColumnTrackSize['unit'];

  return Number.isFinite(value) ? { unit, value } : undefined;
};

/** Pixel widths stay numbers, `fr` widths keep their unit, so they can be fed back as they are. */
const toPublicWidth = ({ unit, value }: ColumnTrackSize): TableColumnWidth =>
  unit === 'px' ? value : `${value}${unit}`;

export const toPublicColumn = (column: TableColumnInternal): TableColumn => {
  return {
    ...column.$$originalColumn,
    checkboxable: column.checkboxable,
    frozenLeft: column.frozenLeft,
    frozenRight: column.frozenRight,
    flexGrow: column.flexGrow,
    minWidth: column.minWidth,
    maxWidth: column.maxWidth,
    width: toPublicWidth(column.width()),
    resizeable: column.resizeable,
    comparator: column.comparator,
    pipe: column.pipe,
    sortable: column.sortable,
    draggable: column.draggable,
    canAutoResize: column.canAutoResize,
    name: column.name,
    prop: column.prop,
    bindAsUnsafeHtml: column.bindAsUnsafeHtml,
    cellTemplate: column.cellTemplate,
    ghostCellTemplate: column.ghostCellTemplate,
    headerLabelTemplate: column.headerLabelTemplate,
    headerActionsTemplate: column.headerActionsTemplate,
    headerCellTemplate: column.headerCellTemplate,
    treeToggleTemplate: column.treeToggleTemplate,
    cellClass: column.cellClass,
    headerClass: column.headerClass,
    headerCheckboxable: column.headerCheckboxable,
    isTreeColumn: column.isTreeColumn,
    treeLevelIndent: column.treeLevelIndent,
    summaryFunc: column.summaryFunc,
    summaryTemplate: column.summaryTemplate
  };
};
