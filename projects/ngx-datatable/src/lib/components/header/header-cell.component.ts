import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  inject,
  OnInit,
  TemplateRef,
  input,
  output,
  computed,
  booleanAttribute,
  signal
} from '@angular/core';

import {
  DragEvent,
  DatatableDraggableDirective
} from '../../directives/datatable-draggable.directive';
import {
  InnerSortEvent,
  SortableTableColumnInternal,
  TableColumnInternal
} from '../../types/internal.types';
import {
  HeaderActionsContext,
  HeaderCellContext,
  HeaderLabelContext,
  SelectionType,
  SortDirection,
  SortPropDir,
  SortType
} from '../../types/public.types';
import { toPublicColumn } from '../../utils/column-helper';
import { nextSortDir } from '../../utils/sort';
import { DatatableConfiguration } from '../datatable-configuration';

@Component({
  selector: 'datatable-header-cell',
  imports: [NgTemplateOutlet, DatatableDraggableDirective],
  template: `
    @if (isTarget()) {
      <ng-template
        [ngTemplateOutlet]="targetMarkerTemplate()!"
        [ngTemplateOutletContext]="targetMarkerContext()"
      />
    }
    @let column = this.column();
    @if (column.headerCellTemplate) {
      <ng-template
        [ngTemplateOutlet]="column.headerCellTemplate"
        [ngTemplateOutletContext]="cellContext()"
      />
    } @else {
      @if (isCheckboxable()) {
        <label class="datatable-checkbox">
          <input
            type="checkbox"
            [attr.aria-label]="configuration().messages.ariaHeaderCheckboxMessage"
            [checked]="allRowsSelected()"
            (change)="select.emit()"
          />
        </label>
      }
      <ng-template #labelContent>
        <span class="datatable-header-cell-label-content">
          @if (column.headerLabelTemplate) {
            <ng-template
              [ngTemplateOutlet]="column.headerLabelTemplate"
              [ngTemplateOutletContext]="labelContext()"
            />
          } @else {
            {{ column.name }}
          }
        </span>
      </ng-template>
      @if (column.sortable) {
        <button
          type="button"
          class="datatable-header-cell-label datatable-header-cell-sort-button"
          dragStartDelay="500"
          [datatableDraggable]="isDraggable()"
          [dragModel]="column"
          (dragStart)="onDragStart($event)"
          (dragMove)="onDragMove($event)"
          (dragEnd)="onDragEnd($event)"
          (click)="onSort()"
        >
          <ng-template [ngTemplateOutlet]="labelContent" />
          <span aria-hidden="true" [class]="sortClass()"></span>
        </button>
      } @else {
        <span
          class="datatable-header-cell-label"
          dragStartDelay="500"
          [datatableDraggable]="isDraggable()"
          [dragModel]="column"
          (dragStart)="onDragStart($event)"
          (dragMove)="onDragMove($event)"
          (dragEnd)="onDragEnd($event)"
        >
          <ng-template [ngTemplateOutlet]="labelContent" />
        </span>
      }
      @if (column.headerActionsTemplate) {
        <div class="datatable-header-cell-actions">
          <ng-template
            [ngTemplateOutlet]="column.headerActionsTemplate"
            [ngTemplateOutletContext]="actionsContext()"
          />
        </div>
      }
    }
    @if (showResizeHandle()) {
      <span
        class="resize-handle"
        datatableDraggable
        (dragStart)="onMousedown()"
        (dragMove)="move($event)"
        (dragEnd)="onMouseup()"
      ></span>
    }
  `,
  styleUrl: './header-cell.component.scss',
  host: {
    class: 'datatable-header-cell',
    '[attr.resizeable]': 'showResizeHandle()',
    '[attr.title]': 'title()',
    '[attr.aria-sort]': 'ariaSort()',
    '[class]': 'columnCssClasses()',
    '[class.sortable]': 'column().sortable',
    '[class.resizeable]': 'showResizeHandle()',
    '[class.draggable]': 'isDraggable()',
    '[class.dragging]': 'dragging()',
    '[class.longpress]': 'dragging()',
    '[class.sort-active]': 'sortDir()',
    '[class.sort-asc]': 'sortDir() === "asc"',
    '[class.sort-desc]': 'sortDir() === "desc"'
  }
})
export class DataTableHeaderCellComponent implements OnInit {
  private element = inject(ElementRef).nativeElement;
  protected readonly configuration = inject(DatatableConfiguration).configuration;

  readonly sortType = input.required<SortType>();
  readonly reorderable = input<boolean>();
  protected readonly dragging = signal(false);

  readonly isTarget = input<boolean>();
  readonly showResizeHandle = input<boolean | undefined>(true);
  readonly targetMarkerTemplate = input<TemplateRef<any>>();
  readonly targetMarkerContext = input<any>();
  readonly enableClearingSortState = input(false);
  readonly allRowsSelected = input(false, { transform: booleanAttribute });
  readonly selectionType = input<SelectionType>();
  readonly column = input.required<TableColumnInternal>();
  readonly sorts = input<SortPropDir[]>([]);

  readonly sort = output<InnerSortEvent>();
  readonly select = output<void>();
  readonly columnContextmenu = output<{
    event: MouseEvent;
    column: TableColumnInternal;
  }>();
  readonly resizeStart = output<TableColumnInternal>();
  readonly resize = output<{ width: number; column: TableColumnInternal }>();
  readonly resizing = output<{ width: number; column: TableColumnInternal }>();
  readonly dragStart = output<DragEvent>();
  readonly dragMove = output<DragEvent>();
  readonly dragEnd = output<DragEvent>();

  protected readonly columnCssClasses = computed(() => {
    const column = this.column();
    if (!column.headerClass) {
      return [];
    }
    if (typeof column.headerClass === 'string') {
      return column.headerClass;
    }
    return column.headerClass({ column: toPublicColumn(column) });
  });

  protected readonly title = computed(() =>
    this.column().headerCellTemplate || this.column().headerLabelTemplate
      ? undefined
      : this.column().name
  );

  protected readonly isCheckboxable = computed(() => this.column().headerCheckboxable);
  protected readonly isDraggable = computed(() => this.reorderable() && this.column().draggable);

  protected readonly sortClass = computed<string | undefined>(() =>
    this.calcSortClass(this.sortDir())
  );
  protected readonly sortDir = computed<SortDirection | undefined>(() => {
    return this.calcSortDir(this.sorts());
  });

  protected readonly ariaSort = computed(() => {
    if (!this.column().sortable) {
      return null;
    }
    switch (this.sortDir()) {
      case 'asc':
        return 'ascending';
      case 'desc':
        return 'descending';
      default:
        return 'none';
    }
  });

  protected readonly labelContext = computed<HeaderLabelContext>(() => {
    return {
      column: toPublicColumn(this.column()),
      sortDir: this.sortDir()
    };
  });

  protected readonly actionsContext = computed<HeaderActionsContext>(() => {
    return {
      column: toPublicColumn(this.column()),
      sortDir: this.sortDir(),
      sortFn: () => this.onSort(),
      allRowsSelected: this.allRowsSelected(),
      selectFn: () => this.select.emit()
    };
  });

  protected readonly cellContext = computed<HeaderCellContext>(() => {
    return {
      column: toPublicColumn(this.column()),
      sortDir: this.sortDir(),
      sortFn: () => this.onSort(),
      allRowsSelected: this.allRowsSelected(),
      selectFn: () => this.select.emit()
    };
  });

  private initialWidth?: number;

  protected onDragStart(event: DragEvent): void {
    this.dragging.set(true);
    this.dragStart.emit({ ...event, element: this.element });
  }

  protected onDragMove(event: DragEvent): void {
    this.dragMove.emit({ ...event, element: this.element });
  }

  protected onDragEnd(event: DragEvent): void {
    this.dragging.set(false);
    this.dragEnd.emit({ ...event, element: this.element });
  }

  @HostListener('contextmenu', ['$event'])
  onContextmenu($event: MouseEvent): void {
    this.columnContextmenu.emit({ event: $event, column: this.column() });
  }

  ngOnInit() {
    // If there is already a default sort then start the counter with 1.
    if (this.sortDir()) {
      this.totalSortStatesApplied = 1;
    }
  }

  calcSortDir(sorts: SortPropDir[]): any {
    if (sorts && this.column()) {
      const sort = sorts.find((s: any) => s.prop === this.column().prop);

      if (sort) {
        return sort.dir;
      }
    }
  }
  // Counter to reset sort once user sort asc and desc.
  private totalSortStatesApplied = 0;
  onSort(): void {
    if (!this.column().sortable) {
      return;
    }

    this.totalSortStatesApplied++;
    let newValue = nextSortDir(this.sortType(), this.sortDir());
    // User has done both direction sort so we reset the next sort.
    if (this.enableClearingSortState() && this.totalSortStatesApplied === 3) {
      newValue = undefined;
      this.totalSortStatesApplied = 0;
    }
    this.sort.emit({
      column: this.column() as SortableTableColumnInternal<any>,
      prevValue: this.sortDir(),
      newValue
    });
  }

  calcSortClass(sortDir: SortDirection | undefined): string | undefined {
    if (!this.cellContext().column.sortable) {
      return undefined;
    }

    const base = 'sort-btn';

    switch (sortDir) {
      case 'asc':
        return `${base} sort-asc ${this.configuration().cssClasses.sortAscending}`;
      case 'desc':
        return `${base} sort-desc ${this.configuration().cssClasses.sortDescending}`;
      default:
        return `${base} ${this.configuration().cssClasses.sortUnset}`;
    }
  }

  protected onMousedown(): void {
    this.initialWidth = this.element.clientWidth;
    this.resizeStart.emit(this.column());
  }

  protected onMouseup(): void {
    this.resize.emit({ width: this.element.clientWidth, column: this.column() });
  }

  protected move({ currentX, initialX }: DragEvent): void {
    this.resizing.emit({
      width: this.initialWidth! + (currentX - initialX),
      column: this.column()
    });
  }
}
