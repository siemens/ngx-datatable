import {
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  viewChildren
} from '@angular/core';

import { DragEvent } from '../../directives/datatable-draggable.directive';
import {
  ColumnResizeEventInternal,
  ColumnResizeStartEventInternal,
  InnerSortEvent,
  ReorderEventInternal,
  SortableTableColumnInternal,
  TableColumnInternal
} from '../../types/internal.types';
import {
  Row,
  SelectionType,
  SortDirection,
  SortEvent,
  SortPropDir,
  SortType
} from '../../types/public.types';
import { columnsByPinArr } from '../../utils/column';
import { toPublicColumn } from '../../utils/column-helper';
import { DatatableConfiguration } from '../datatable-configuration';
import { DataTableHeaderCellComponent } from './header-cell.component';

@Component({
  selector: 'datatable-header',
  imports: [DataTableHeaderCellComponent],
  template: `
    <div role="row" class="datatable-header-inner">
      @for (colGroup of columnGroups(); track colGroup.type) {
        @if (colGroup.columns.length) {
          <div
            class="datatable-row-group"
            [class]="'datatable-row-' + colGroup.type"
            [style.grid-column]="'span ' + colGroup.columns.length"
          >
            @for (column of colGroup.columns; track column.$$id) {
              <datatable-header-cell
                role="columnheader"
                [reorderable]="reorderable()"
                [isTarget]="targetColumn() === column"
                [targetMarkerTemplate]="targetMarkerTemplate()"
                [targetMarkerContext]="targetMarkerContext()"
                [column]="column"
                [showResizeHandle]="lastColumnId() !== column.$$id && column.resizeable"
                [sortType]="sortType()"
                [sorts]="sorts()"
                [selectionType]="selectionType()"
                [allRowsSelected]="allRowsSelected()"
                [enableClearingSortState]="enableClearingSortState()"
                (dragStart)="onDragStart($event)"
                (dragMove)="onDragMove($event)"
                (dragEnd)="onDragEnd($event)"
                (resizeStart)="onColumnResizeStart($event)"
                (resize)="onColumnResized($event)"
                (resizing)="onColumnResizing($event)"
                (sort)="onSort($event)"
                (select)="select.emit($event)"
                (columnContextmenu)="columnContextmenu.emit($event)"
              />
            }
          </div>
        }
      }
    </div>
  `,
  styleUrl: './header.component.scss',
  host: {
    class: 'datatable-header',
    '[style.height.px]': 'configuration().headerHeight'
  }
})
export class DataTableHeaderComponent {
  private readonly document = inject(DOCUMENT);
  protected readonly configuration = inject(DatatableConfiguration).configuration;
  private readonly headerCells = viewChildren(DataTableHeaderCellComponent, { read: ElementRef });

  readonly lastColumnId = computed(() => this.columns().at(-1)?.$$id);

  readonly scrollbarH = input<boolean>();
  readonly dealsWithGroup = input<boolean>();
  readonly targetMarkerTemplate = input<TemplateRef<unknown>>();
  readonly enableClearingSortState = input(false);
  readonly sorts = input.required<SortPropDir[]>();
  readonly sortType = input.required<SortType>();
  readonly allRowsSelected = input<boolean>();
  readonly selectionType = input<SelectionType>();
  readonly reorderable = input<boolean>();

  readonly columns = input.required<TableColumnInternal[]>();

  readonly sort = output<SortEvent>();
  readonly reorder = output<ReorderEventInternal>();
  readonly resizeStart = output<ColumnResizeStartEventInternal>();
  readonly resize = output<ColumnResizeEventInternal>();
  readonly resizing = output<ColumnResizeEventInternal>();
  readonly select = output<void>();
  readonly columnContextmenu = output<{
    event: MouseEvent;
    column: TableColumnInternal;
  }>();

  readonly columnGroups = computed(() => {
    return columnsByPinArr(this.columns());
  });
  private readonly renderedColumns = computed(() =>
    this.columnGroups().flatMap(group => group.columns)
  );

  private dragInitialIndex?: number;
  private dragTargetIndex?: number;
  readonly targetColumn = signal<TableColumnInternal | undefined>(undefined);
  readonly targetMarkerContext = signal<{ class: string } | undefined>(undefined);

  /** Measures the rendered width of every column, as the strategies need the real sizes. */
  onColumnResizeStart(column: TableColumnInternal): void {
    const widths = new Map<TableColumnInternal, number>();
    this.headerCells().forEach(({ nativeElement }: ElementRef<HTMLElement>, index) => {
      widths.set(this.renderedColumns()[index], nativeElement.getBoundingClientRect().width);
    });
    this.resizeStart.emit({ column, widths });
  }

  onColumnResized({ width, column }: { width: number; column: TableColumnInternal }): void {
    this.resize.emit(this.makeResizeEvent(width, column));
  }

  onColumnResizing({ width, column }: { width: number; column: TableColumnInternal }): void {
    this.resizing.emit(this.makeResizeEvent(width, column));
  }

  private makeResizeEvent(
    width: number,
    column: TableColumnInternal<Row>
  ): ColumnResizeEventInternal {
    return {
      column,
      prevValue: column.width().value,
      newValue: width
    };
  }

  onDragStart({ model }: DragEvent): void {
    this.dragInitialIndex = model ? this.renderedColumns().indexOf(model) : undefined;
  }

  onDragMove(event: DragEvent): void {
    const targetIndex = this.getDragTargetIndex(event);
    if (targetIndex !== this.dragTargetIndex) {
      if (this.dragTargetIndex !== undefined) {
        this.targetColumn.set(undefined);
        this.targetMarkerContext.set(undefined);
      }

      if (targetIndex !== undefined && this.dragInitialIndex !== undefined) {
        this.targetColumn.set(this.renderedColumns()[targetIndex]);
        if (this.dragInitialIndex !== targetIndex) {
          this.targetMarkerContext.set({
            class: `targetMarker ${this.dragInitialIndex > targetIndex ? 'dragFromRight' : 'dragFromLeft'}`
          });
        }
      }
      this.dragTargetIndex = targetIndex;
    }

    event.element.style.transform = `translateX(${event.currentX - event.initialX}px)`;
  }

  onDragEnd(event: DragEvent): void {
    event.element.style.transform = '';

    const targetIndex = this.getDragTargetIndex(event);
    if (this.dragTargetIndex !== undefined) {
      this.targetColumn.set(undefined);
      this.targetMarkerContext.set(undefined);
    }

    if (event.model && this.dragInitialIndex !== undefined && targetIndex !== undefined) {
      this.reorder.emit({
        prevValue: this.dragInitialIndex,
        newValue: targetIndex,
        column: event.model
      });
    }

    this.dragInitialIndex = undefined;
    this.dragTargetIndex = undefined;
  }

  private getDragTargetIndex({ currentX, currentY, element }: DragEvent): number | undefined {
    const elementsAtPoint = this.document.elementsFromPoint(currentX, currentY);
    const index = this.headerCells().findIndex(
      cell => cell.nativeElement !== element && elementsAtPoint.includes(cell.nativeElement)
    );
    return index === -1 ? undefined : index;
  }

  onSort({ column, prevValue, newValue }: InnerSortEvent): void {
    // if we are dragging don't sort!
    if (column.dragging) {
      return;
    }

    const sorts = this.calcNewSorts(column, prevValue, newValue);
    this.sort.emit({
      sorts,
      column: toPublicColumn(column),
      prevValue,
      newValue
    });
  }

  calcNewSorts(
    column: SortableTableColumnInternal,
    prevValue: SortDirection | undefined,
    newValue: SortDirection | undefined
  ): SortPropDir[] {
    let idx = 0;

    const sorts = this.sorts().map((s, i) => {
      s = { ...s };
      if (s.prop === column.prop) {
        idx = i;
      }
      return s;
    });

    if (newValue === undefined) {
      sorts.splice(idx, 1);
    } else if (prevValue) {
      sorts[idx].dir = newValue;
    } else {
      if (this.sortType() === 'single') {
        sorts.splice(0, this.sorts().length);
      }

      sorts.push({ dir: newValue, prop: column.prop });
    }

    return sorts;
  }
}
