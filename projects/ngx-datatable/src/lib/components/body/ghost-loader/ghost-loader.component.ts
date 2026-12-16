import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, inject, input } from '@angular/core';

import { TableColumnInternal } from '../../../types/internal.types';
import { columnsByPinArr } from '../../../utils/column';
import { DatatableController } from '../../datatable-controller';

@Component({
  selector: 'ghost-loader',
  imports: [NgTemplateOutlet],
  templateUrl: './ghost-loader.component.html',
  styleUrl: './ghost-loader.component.scss'
})
export class DataTableGhostLoaderComponent {
  private readonly controller = inject(DatatableController);
  readonly columns = input.required<TableColumnInternal[]>();
  readonly singleRow = input(false, { transform: booleanAttribute });
  readonly rowHeight = input.required<number | 'auto' | ((row?: any) => number)>();
  readonly ghostBodyHeight = input<string>();

  /** Column groups in the render order of the shared grid tracks (left, center, right). */
  protected readonly columnsByPin = computed(() => columnsByPinArr(this.columns()));

  protected readonly ghostRows = computed(() =>
    Array.from({ length: this.singleRow() ? 1 : this.controller.pageSize() }, (_, index) => index)
  );

  protected readonly rowHeightComputed = () => {
    const rowHeight = this.rowHeight();
    if (typeof rowHeight === 'function') {
      // If rowHeight is a function, we cannot determine a fixed height here.
      return 'auto';
    }
    return rowHeight === 'auto' ? 'auto' : rowHeight + 'px';
  };
}
