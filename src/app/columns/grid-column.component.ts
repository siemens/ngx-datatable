import { AsyncPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { DataTableColumnDirective, DatatableComponent } from '@siemens/ngx-datatable';
import { map } from 'rxjs';

import { DataService } from '../data.service';

@Component({
  selector: 'grid-column-demo',
  imports: [DatatableComponent, DataTableColumnDirective, AsyncPipe],
  template: `
    <ngx-datatable
      class="material"
      rowHeight="auto"
      columnMode="grid"
      [headerHeight]="50"
      [footerHeight]="50"
      [rows]="rows | async"
    >
      <ngx-datatable-column name="Name" width="2fr" [minWidth]="160" />
      <ngx-datatable-column name="Gender" width="100px" />
      <ngx-datatable-column name="Age" width="1fr" [minWidth]="75" />
    </ngx-datatable>
  `,
  host: { class: 'datatable-example' }
})
export class GridColumnComponent {
  static readonly exampleTitle = 'Grid Column';
  protected readonly rows = inject(DataService)
    .load('company.json')
    .pipe(map(data => data.slice(0, 5)));
}
