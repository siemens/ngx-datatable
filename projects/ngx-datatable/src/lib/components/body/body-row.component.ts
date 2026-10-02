import {
  booleanAttribute,
  ChangeDetectorRef,
  Component,
  computed,
  DoCheck,
  ElementRef,
  HostListener,
  inject,
  input,
  KeyValueDiffer,
  KeyValueDiffers,
  output,
  signal,
  viewChildren
} from '@angular/core';

import { CellActiveEvent, RowIndex, TableColumnInternal } from '../../types/internal.types';
import { ActivateEvent, Row, RowOrGroup, TreeStatus } from '../../types/public.types';
import { TableColumn } from '../../types/table-column.type';
import { columnGroupWidths, columnsByPin, columnsByPinArr } from '../../utils/column';
import { ARROW_DOWN, ARROW_LEFT, ARROW_RIGHT, ARROW_UP, ENTER } from '../../utils/keys';
import { DatatableController } from '../datatable-controller';
import { DataTableBodyCellComponent } from './body-cell.component';

@Component({
  selector: 'datatable-body-row',
  imports: [DataTableBodyCellComponent],
  template: `
    @for (colGroup of _columnsByPin(); track colGroup.type) {
      @if (colGroup.columns.length) {
        <div
          class="datatable-row-group"
          [class]="'datatable-row-' + colGroup.type"
          [style.grid-column]="'span ' + colGroup.columns.length"
          [class.row-disabled]="disabled()"
        >
          @for (column of colGroup.columns; track column.$$id) {
            <datatable-body-cell
              role="cell"
              tabindex="-1"
              [row]="row()"
              [group]="group()"
              [expanded]="expanded()"
              [isSelected]="isSelected()"
              [rowIndex]="rowIndex()"
              [column]="column"
              [rowHeight]="rowHeight()"
              [displayCheck]="displayCheck()"
              [disabled]="disabled()"
              [treeStatus]="treeStatus()"
              (activate)="onActivate($event, column)"
              (treeAction)="onTreeAction()"
            />
          }
        </div>
      }
    }
  `,
  styleUrl: './body-row.component.scss',
  host: {
    class: 'datatable-body-row',
    role: 'row',
    tabindex: '-1',
    '[class]': 'cssClass()',
    '[class.active]': 'isSelected()',
    '[class.datatable-row-odd]': 'innerRowIndex() % 2 !== 0',
    '[class.datatable-row-even]': 'innerRowIndex() % 2 === 0',
    '[class.row-disabled]': 'disabled()',
    '[style.height.px]': 'rowHeight()'
  }
})
export class DataTableBodyRowComponent<TRow extends Row = any> implements DoCheck {
  private cd = inject(ChangeDetectorRef);
  _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private _rowDiffer: KeyValueDiffer<keyof RowOrGroup<TRow>, any> = inject(KeyValueDiffers)
    .find({})
    .create();
  private readonly controller = inject<DatatableController<TRow>>(DatatableController);

  readonly columns = input.required<TableColumnInternal[]>();
  readonly rowClass = input<(row: TRow) => string | Record<string, boolean>>();
  readonly row = input.required<TRow>();
  readonly group = input<TRow[]>();
  readonly isSelected = input<boolean>();
  readonly rowIndex = input.required<RowIndex>();
  readonly displayCheck = input<(row: TRow, column: TableColumn, value?: any) => boolean>();
  readonly treeStatus = input<TreeStatus | undefined>('collapsed');

  readonly disabled = input<boolean>();
  readonly checkRowPropertyChanges = input(true, { transform: booleanAttribute });

  private readonly rowDiffedCount = signal(0);

  readonly expanded = computed(() => {
    this.rowDiffedCount(); // Re-evaluate expansion when the row identity is mutated internally.
    return this.controller.getRowExpanded(this.row());
  });

  protected readonly cssClass = computed(() => {
    const rowClass = this.rowClass();
    return rowClass ? rowClass(this.row()) : [];
  });

  readonly rowHeight = input.required<number>();

  readonly activate = output<ActivateEvent<TRow>>();
  readonly treeAction = output<void>();

  readonly _columnGroupWidths = computed(() => {
    const colsByPin = columnsByPin(this.columns());
    return columnGroupWidths(colsByPin, this.columns());
  });
  readonly _columnsByPin = computed(() => {
    return columnsByPinArr(this.columns());
  });
  private readonly cells = viewChildren(DataTableBodyCellComponent);

  ngDoCheck(): void {
    if (!this.checkRowPropertyChanges()) {
      return;
    }
    if (this._rowDiffer.diff(this.row())) {
      this.rowDiffedCount.update(count => count + 1);
      this.cd.markForCheck();
    }
  }

  onActivate(event: CellActiveEvent<TRow>, column: TableColumnInternal): void {
    this.activate.emit({
      ...event,
      rowElement: this._element,
      cellIndex: this.columns().indexOf(column),
      renderedCellIndex: this.cells().findIndex(cell => cell.column() === column)
    });
  }

  focus(): void {
    this._element.focus({ preventScroll: true });
  }

  focusCell(index: number): void {
    this.cells()[index]?.focus();
  }

  scrollIntoView(): void {
    this._element.scrollIntoView({ block: 'nearest' });
  }

  @HostListener('keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const key = event.key;
    const isTargetRow = event.target === this._element;

    const isAction =
      key === ENTER ||
      key === ARROW_DOWN ||
      key === ARROW_UP ||
      key === ARROW_LEFT ||
      key === ARROW_RIGHT;

    const isCtrlA = event.key === 'a' && (event.ctrlKey || event.metaKey);

    if ((isAction && isTargetRow) || isCtrlA) {
      event.preventDefault();
      event.stopPropagation();

      this.activate.emit({
        type: 'keydown',
        event,
        row: this.row(),
        rowElement: this._element
      });
    }
  }

  @HostListener('mouseenter', ['$event'])
  onMouseenter(event: MouseEvent): void {
    this.activate.emit({
      type: 'mouseenter',
      event,
      row: this.row(),
      rowElement: this._element
    });
  }

  onTreeAction() {
    this.treeAction.emit();
  }

  /** Returns the row index, or if in a group, the index within a group. */
  protected readonly innerRowIndex = computed(() => {
    const rowIndex = this.rowIndex();
    return rowIndex?.indexInGroup ?? rowIndex?.index ?? 0;
  });
}
