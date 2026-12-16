import { AsyncPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { DataTableColumnDirective, DatatableComponent } from '@siemens/ngx-datatable';

import { DataService } from '../data.service';

@Component({
  selector: 'column-pinning-demo',
  imports: [DatatableComponent, DataTableColumnDirective, AsyncPipe, FormField],
  template: `
    <label>
      <input type="checkbox" [formField]="settings.ghostLoading" />
      Ghost loading
    </label>
    <ngx-datatable
      class="material"
      columnMode="force"
      [headerHeight]="50"
      [footerHeight]="50"
      [rowHeight]="50"
      [scrollbarV]="true"
      [scrollbarH]="true"
      [ghostLoadingIndicator]="settings.ghostLoading().value()"
      [rows]="settings.ghostLoading().value() ? [] : (rows | async)"
    >
      <ngx-datatable-column name="Name" [width]="300" [frozenLeft]="true" />
      <ngx-datatable-column name="Gender" />
      <ngx-datatable-column name="Age" />
      <ngx-datatable-column name="City" prop="address.city" [width]="150" />
      <ngx-datatable-column name="State" prop="address.state" [width]="300" [frozenRight]="true" />
    </ngx-datatable>
  `
})
export class ColumnPinningComponent {
  static readonly exampleTitle = 'Column Pinning';
  protected readonly rows = inject(DataService).load('100k.json');
  protected readonly settings = form(signal({ ghostLoading: false }));
}
