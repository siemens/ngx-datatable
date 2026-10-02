import {
  ChangeDetectorRef,
  Component,
  inputBinding,
  signal,
  viewChild,
  WritableSignal
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { RowOrGroup } from '../types/public.types';
import { TableColumn } from '../types/table-column.type';
import { DataTableBodyCellComponent } from './body/body-cell.component';
import { DataTableBodyRowComponent } from './body/body-row.component';
import { DataTableBodyComponent } from './body/body.component';
import { DataTableColumnCellDirective } from './columns/column-cell.directive';
import { DataTableColumnDirective } from './columns/column.directive';
import { DatatableComponent } from './datatable.component';
import { DatatableRowDetailTemplateDirective } from './row-detail/row-detail-template.directive';
import { DatatableRowDetailDirective } from './row-detail/row-detail.directive';

interface TestRow {
  name: string;
}

describe('DatatableComponent change-detection inputs', () => {
  let fixture: ComponentFixture<DatatableComponent<TestRow>>;
  let rowsSig: WritableSignal<TestRow[]>;
  let checkRowListChanges: WritableSignal<boolean>;
  let checkRowPropertyChanges: WritableSignal<boolean>;

  const renderedRowCount = () =>
    fixture.debugElement.queryAll(By.directive(DataTableBodyRowComponent)).length;

  const cellText = (rowIndex: number, columnIndex: number) => {
    const bodyRow = fixture.debugElement.queryAll(By.directive(DataTableBodyRowComponent))[
      rowIndex
    ];
    const bodyCell = bodyRow.queryAll(By.directive(DataTableBodyCellComponent))[columnIndex];
    return (bodyCell.nativeElement as HTMLElement).textContent?.trim();
  };

  beforeEach(async () => {
    const columnsSig = signal<TableColumn[]>([{ name: 'Name', prop: 'name' }]);
    rowsSig = signal<TestRow[]>([{ name: 'Ada' }, { name: 'Grace' }]);
    checkRowListChanges = signal(true);
    checkRowPropertyChanges = signal(true);

    fixture = TestBed.createComponent(DatatableComponent<TestRow>, {
      bindings: [
        inputBinding('columns', columnsSig),
        inputBinding('rows', rowsSig),
        inputBinding('checkRowListChanges', checkRowListChanges),
        inputBinding('checkRowPropertyChanges', checkRowPropertyChanges)
      ]
    });
    await fixture.whenStable();
  });

  describe('checkRowListChanges', () => {
    it('renders rows appended in place when enabled (default)', async () => {
      expect(renderedRowCount()).toBe(2);

      // Mutate the rows array in place – same reference, new item appended.
      rowsSig().push({ name: 'Hedy' });
      // The in-place push leaves all signal references untouched, so
      // nothing dirties the OnPush datatable on its own. Marking it
      // dirty manually triggers its `ngDoCheck`, which checks for
      // in-place list mutations.
      fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
      await fixture.whenStable();

      expect(renderedRowCount()).toBe(3);
    });

    it('does not render rows appended in place when disabled', async () => {
      checkRowListChanges.set(false);
      await fixture.whenStable();
      expect(renderedRowCount()).toBe(2);

      rowsSig().push({ name: 'Hedy' });
      fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
      await fixture.whenStable();

      // Row count stays at 2: in-place list checking is disabled, so
      // the in-place push is invisible to the table.
      expect(renderedRowCount()).toBe(2);
    });

    it('renders rows appended while disabled once re-enabled', async () => {
      checkRowListChanges.set(false);
      await fixture.whenStable();

      rowsSig().push({ name: 'Hedy' });
      fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
      await fixture.whenStable();
      expect(renderedRowCount()).toBe(2);

      checkRowListChanges.set(true);
      await fixture.whenStable();
      expect(renderedRowCount()).toBe(3);
    });

    it('stays fast with large sparse rows (#908)', async () => {
      const rows = new Array<TestRow>(100_000);
      rows[0] = { name: 'Ada' };
      const start = performance.now();
      const sparseFixture = TestBed.createComponent(DatatableComponent<TestRow>, {
        bindings: [
          inputBinding('columns', signal([{ prop: 'name' }])),
          inputBinding('rows', signal(rows)),
          inputBinding('externalPaging', signal(true)),
          inputBinding('scrollbarV', signal(true)),
          inputBinding('rowHeight', signal(50)),
          inputBinding('count', signal(rows.length))
        ]
      });
      await sparseFixture.whenStable();

      expect(performance.now() - start).toBeLessThan(1000);
    });
  });

  describe('checkRowPropertyChanges', () => {
    it('renders property mutations on an existing row when enabled (default)', async () => {
      expect(cellText(0, 0)).toBe('Ada');

      // Mutate a property on the existing row object – same reference.
      rowsSig()[0].name = 'Ada Lovelace';
      // Re-emit the rows signal with a new array reference so the table's
      // body-row is visited during CD; the per-row KeyValueDiffer then
      // detects the in-place property change and marks the row for update.
      rowsSig.set(rowsSig().slice());
      await fixture.whenStable();

      expect(cellText(0, 0)).toBe('Ada Lovelace');
    });

    it('does not render property mutations on an existing row when disabled', async () => {
      checkRowPropertyChanges.set(false);
      await fixture.whenStable();
      expect(cellText(0, 0)).toBe('Ada');

      rowsSig()[0].name = 'Ada Lovelace';
      rowsSig.set(rowsSig().slice());
      await fixture.whenStable();

      // Old cell text is still rendered: the per-row KeyValueDiffer is
      // never consulted, so the in-place mutation is invisible.
      expect(cellText(0, 0)).toBe('Ada');
    });

    it('updates row expansion state when row identity is mutated in place', async () => {
      interface IdentifiedRow {
        id: number;
        name: string;
      }

      @Component({
        imports: [
          DatatableComponent,
          DatatableRowDetailDirective,
          DatatableRowDetailTemplateDirective,
          DataTableColumnDirective,
          DataTableColumnCellDirective
        ],
        template: `
          <ngx-datatable [rows]="rows()" [rowIdentity]="rowIdentity">
            <ngx-datatable-row-detail [rowHeight]="50">
              <ng-template let-row="row" ngx-datatable-row-detail-template>
                Detail for {{ row.name }}
              </ng-template>
            </ngx-datatable-row-detail>
            <ngx-datatable-column name="id">
              <ng-template let-value="value" let-expanded="expanded" ngx-datatable-cell-template>
                <span class="expanded-state">{{ value }}:{{ expanded }}</span>
              </ng-template>
            </ngx-datatable-column>
          </ngx-datatable>
        `
      })
      class RowExpansionHostComponent {
        readonly rowDetail = viewChild.required<DatatableRowDetailDirective<IdentifiedRow>>(
          DatatableRowDetailDirective
        );
        readonly rows = signal<IdentifiedRow[]>([
          { id: 1, name: 'Ada' },
          { id: 2, name: 'Grace' }
        ]);
        readonly rowIdentity = (row: RowOrGroup<IdentifiedRow>) => ('id' in row ? row.id : row);
      }

      const hostFixture = TestBed.createComponent(RowExpansionHostComponent);
      const host = hostFixture.componentInstance;
      await hostFixture.whenStable();

      host.rowDetail().toggleExpandRow(host.rows()[0]);
      await hostFixture.whenStable();

      expect(hostFixture.nativeElement.querySelector('.datatable-row-detail')).not.toBeNull();
      expect(hostFixture.nativeElement.querySelector('.expanded-state').textContent.trim()).toBe(
        '1:true'
      );

      // Replace rows with copies; expansion stays active via rowIdentity.
      host.rows.set(host.rows().map(row => ({ ...row })));
      await hostFixture.whenStable();

      expect(hostFixture.nativeElement.querySelector('.datatable-row-detail')).not.toBeNull();
      expect(hostFixture.nativeElement.querySelector('.expanded-state').textContent.trim()).toBe(
        '1:true'
      );

      // Mutate the identity property in place and mark the body dirty so
      // ngDoCheck runs on the row wrapper and body row.
      host.rows()[0].id = 999;
      hostFixture.debugElement
        .query(By.directive(DataTableBodyComponent))
        .componentInstance.cd.markForCheck();
      await hostFixture.whenStable();

      expect(hostFixture.nativeElement.querySelector('.datatable-row-detail')).toBeNull();
      expect(hostFixture.nativeElement.querySelector('.expanded-state').textContent.trim()).toBe(
        '999:false'
      );
    });
  });
});
