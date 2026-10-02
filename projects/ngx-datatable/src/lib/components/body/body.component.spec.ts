import { computed, EventEmitter, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { provideDatatableConfigurationMock } from '../../../testing/datatable-configuration.mock';
import { provideDatatableControllerMock } from '../../../testing/datatable-controller.mock';
import { ScrollContainerDirective } from '../../directives/scroll-container.directive';
import { toInternalColumn } from '../../utils/column-helper';
import { DATATABLE_COMPONENT_TOKEN } from '../../utils/table-token';
import { DatatableController } from '../datatable-controller';
import { DataTableBodyRowComponent } from './body-row.component';
import { DataTableBodyComponent } from './body.component';
import { DataTableGhostLoaderComponent } from './ghost-loader/ghost-loader.component';
import { ScrollerComponent } from './scroller.component';

/**
 * The body is rendered in isolation here, without the surrounding `role="table"`
 * grid that normally carries {@link ScrollContainerDirective}, so the scroller's
 * required injection is satisfied with a no-op stub.
 */
const scrollContainerStub: Partial<ScrollContainerDirective> = {
  scrollTop: 0,
  setScrollTop: () => {},
  scrollTo: () => {},
  listenToScroll: () => () => {}
};

describe('DataTableBodyComponent', () => {
  let fixture: ComponentFixture<DataTableBodyComponent>;
  let component: DataTableBodyComponent;
  let controller: DatatableController;
  let rowHeight: WritableSignal<any>;
  let offset: WritableSignal<number>;
  let rowCount: WritableSignal<number>;
  let limit: WritableSignal<number>;

  // provide our implementations or mocks to the dependency injector
  beforeEach(async () => {
    rowHeight = signal('auto');
    offset = signal(0);
    rowCount = signal(100);
    limit = signal(10);
    TestBed.configureTestingModule({
      providers: [
        { provide: DATATABLE_COMPONENT_TOKEN, useValue: {} },
        provideDatatableConfigurationMock({ rowHeight }),
        provideDatatableControllerMock({
          offset,
          externalPaging: computed(() => !!component.externalPaging()),
          count: rowCount,
          _internalRows: computed(() => component.rows()),
          _internalGroupedRows: computed(() => component.groupedRows()),
          rowIdentity: computed(() => component.rowIdentity()),
          limit
        }),
        { provide: ScrollContainerDirective, useValue: scrollContainerStub }
      ]
    });
    fixture = TestBed.createComponent(DataTableBodyComponent);
    fixture.componentRef.setInput('rowDragEvents', new EventEmitter<any>());
    fixture.componentRef.setInput('rowIdentity', (row: any) => row);
    fixture.componentRef.setInput('summaryPosition', 'top');
    fixture.componentRef.setInput('summaryHeight', 50);
    fixture.componentRef.setInput('offsetX', 0);
    component = fixture.componentInstance;
    controller = TestBed.inject(DatatableController);
  });

  describe('fixture', () => {
    it('should have a component instance', () => {
      expect(component).toBeTruthy();
    });
  });

  describe('Paging', () => {
    it('updates paging when the controller page size changes', async () => {
      fixture.componentRef.setInput(
        'rows',
        Array.from({ length: 20 }, (_, num) => ({ num }))
      );
      fixture.componentRef.setInput('columns', toInternalColumn([{ prop: 'num' }]));
      offset.set(1);
      await fixture.whenStable();
      const pageSpy = vi.spyOn(component.page, 'emit');

      limit.set(5);
      await fixture.whenStable();

      expect(component.indexes()).toEqual({ first: 5, last: 10 });
      expect(pageSpy).toHaveBeenCalledWith(1);
    });

    it('should have correct indexes for normal paging with rows > pageSize', () => {
      fixture.componentRef.setInput('externalPaging', false);
      fixture.componentRef.setInput('rows', [
        { num: 1 },
        { num: 2 },
        { num: 3 },
        { num: 4 },
        { num: 5 },
        { num: 6 },
        { num: 7 },
        { num: 8 },
        { num: 9 },
        { num: 10 },
        { num: 11 },
        { num: 12 },
        { num: 13 },
        { num: 14 },
        { num: 15 },
        { num: 16 },
        { num: 17 },
        { num: 18 },
        { num: 19 },
        { num: 20 }
      ]);
      limit.set(10);
      offset.set(1);
      rowCount.set(20);
      const expectedIndexes = { first: 10, last: 20 };
      expect(component.indexes()).toEqual(expectedIndexes);
    });

    it('should have correct indexes for normal paging with rows < pageSize', () => {
      fixture.componentRef.setInput('externalPaging', false);
      fixture.componentRef.setInput('rows', [
        { num: 1 },
        { num: 2 },
        { num: 3 },
        { num: 4 },
        { num: 5 },
        { num: 6 },
        { num: 7 },
        { num: 8 },
        { num: 9 }
      ]);
      limit.set(5);
      offset.set(1);
      rowCount.set(9);
      const expectedIndexes = { first: 5, last: 9 };
      expect(component.indexes()).toEqual(expectedIndexes);
    });

    it('should have correct indexes for external paging with rows > pageSize', () => {
      fixture.componentRef.setInput('externalPaging', true);
      fixture.componentRef.setInput('rows', [
        { num: 1 },
        { num: 2 },
        { num: 3 },
        { num: 4 },
        { num: 5 },
        { num: 6 },
        { num: 7 },
        { num: 8 },
        { num: 9 },
        { num: 10 }
      ]);
      limit.set(10);
      offset.set(1);
      rowCount.set(20);
      const expectedIndexes = { first: 0, last: 10 };
      expect(component.indexes()).toEqual(expectedIndexes);
    });

    it('should have correct indexes for external paging with rows < pageSize', () => {
      fixture.componentRef.setInput('externalPaging', true);
      fixture.componentRef.setInput('rows', [{ num: 1 }, { num: 2 }, { num: 3 }, { num: 4 }]);
      limit.set(5);
      offset.set(1);
      rowCount.set(9);
      const expectedIndexes = { first: 0, last: 5 };
      expect(component.indexes()).toEqual(expectedIndexes);
    });

    it('should render ghost rows based rowCount', async () => {
      fixture.componentRef.setInput('trackByProp', 'num');
      fixture.componentRef.setInput('rows', [{ num: 1 }, { num: 2 }, { num: 3 }, { num: 4 }]);
      fixture.componentRef.setInput('columns', toInternalColumn([{ name: 'num', prop: 'num' }]));
      fixture.componentRef.setInput('externalPaging', true);
      fixture.componentRef.setInput('scrollbarV', true);
      fixture.componentRef.setInput('virtualization', true);
      rowHeight.set(50);
      fixture.componentRef.setInput('ghostLoadingIndicator', true);
      fixture.componentRef.setInput('bodyHeight', 200);
      limit.set(5);
      rowCount.set(10);
      offset.set(0);
      await fixture.whenStable();
      expect(component.indexes()).toEqual({ first: 0, last: 5 });
      fixture.debugElement
        .query(By.directive(ScrollerComponent))
        .triggerEventHandler('scroll', { scrollYPos: 250, scrollXPos: 0 });
      await fixture.whenStable();
      expect(component.indexes()).toEqual({ first: 5, last: 10 });
      expect(
        fixture.debugElement.queryAll(By.directive(DataTableGhostLoaderComponent))
      ).toHaveLength(5);
    });
  });

  describe('with disableCheck', () => {
    beforeEach(() => {
      fixture.componentRef.setInput(
        'columns',
        toInternalColumn([{ name: 'value', prop: 'value' }])
      );
      fixture.componentRef.setInput('disableRowCheck', (row: any) => row.disabled);
    });

    it('should disable rows', async () => {
      fixture.componentRef.setInput('rows', [
        { value: '1', disabled: false },
        { value: '2', disabled: true }
      ]);
      rowCount.set(2);
      limit.set(2);
      offset.set(0);
      await fixture.whenStable();
      let rows = fixture.debugElement.queryAll(By.directive(DataTableBodyRowComponent));
      expect(rows[0].classes['row-disabled']).toBeFalsy();
      expect(rows[1].classes['row-disabled']).toBe(true);
      fixture.componentRef.setInput('rows', [
        { value: '1', disabled: true },
        { value: '2', disabled: false }
      ]);
      await fixture.whenStable();
      rows = fixture.debugElement.queryAll(By.directive(DataTableBodyRowComponent));
      expect(rows[0].classes['row-disabled']).toBe(true);
      expect(rows[1].classes['row-disabled']).toBeFalsy();
    });

    it('should disable grouped rows', async () => {
      fixture.componentRef.setInput('groupedRows', [
        {
          key: 'g1',
          value: [
            { value: '1', disabled: false },
            { value: '2', disabled: true }
          ]
        }
      ]);
      fixture.componentRef.setInput('groupExpansionDefault', true);
      fixture.componentRef.setInput('rows', ['dummy']);
      rowCount.set(2);
      limit.set(2);
      offset.set(0);
      await fixture.whenStable();
      const rows = fixture.debugElement.queryAll(By.directive(DataTableBodyRowComponent));
      expect(rows[0].classes['row-disabled']).toBeFalsy();
      expect(rows[1].classes['row-disabled']).toBe(true);
    });
  });

  describe('with row grouping and row details', () => {
    it('should expand group and then expand row details within the group', async () => {
      const row1 = { value: '1', id: 1 };
      const row2 = { value: '2', id: 2 };
      const group = {
        key: 'g1',
        value: [row1, row2]
      };

      fixture.componentRef.setInput(
        'columns',
        toInternalColumn([{ name: 'value', prop: 'value' }])
      );
      fixture.componentRef.setInput('groupedRows', [group]);
      fixture.componentRef.setInput('groupExpansionDefault', false);
      fixture.componentRef.setInput('rows', ['dummy']);
      rowCount.set(2);
      limit.set(2);
      offset.set(0);
      fixture.componentRef.setInput('rowIdentity', (row: any) => row.id ?? row.key);

      await fixture.whenStable();

      // Initially, group should be collapsed
      expect(component.getGroupExpanded(group)).toBe(false);
      expect(controller.rowExpansions()).toHaveLength(0);

      // Expand the group
      component.toggleGroupExpansion(group);
      await fixture.whenStable();

      expect(component.getGroupExpanded(group)).toBe(true);
      expect(component.groupExpansions()).toHaveLength(1);
      expect(component.groupExpansions()[0]).toBe(group);

      // Now expand row detail for the first row in the group
      controller.toggleRowExpansion(row1);
      await fixture.whenStable();

      expect(controller.getRowExpanded(row1)).toBe(true);
      expect(controller.rowExpansions()).toHaveLength(1);
      expect(controller.rowExpansions()[0]).toBe(row1);

      // Group should still be expanded
      expect(component.getGroupExpanded(group)).toBe(true);

      // Expand row detail for the second row as well
      controller.toggleRowExpansion(row2);
      await fixture.whenStable();

      expect(controller.getRowExpanded(row2)).toBe(true);
      expect(controller.rowExpansions()).toHaveLength(2);
      expect(controller.rowExpansions()).toContain(row1);
      expect(controller.rowExpansions()).toContain(row2);

      // Collapse the first row detail
      controller.toggleRowExpansion(row1);
      await fixture.whenStable();

      expect(controller.getRowExpanded(row1)).toBe(false);
      expect(controller.rowExpansions()).toHaveLength(1);
      expect(controller.rowExpansions()[0]).toBe(row2);

      // Group should still be expanded
      expect(component.getGroupExpanded(group)).toBe(true);
    });
  });

  describe('rowHeightsCache with rowIdentity', () => {
    it('should include detail row height after replacing rows with identity-equal copies', () => {
      const rows = [
        { id: 1, value: '1' },
        { id: 2, value: '2' }
      ];
      rowHeight.set(50);
      fixture.componentRef.setInput('scrollbarV', true);
      fixture.componentRef.setInput('virtualization', true);
      fixture.componentRef.setInput('rowIdentity', (row: any) => row.id);
      fixture.componentRef.setInput('rowDetail', { rowHeight: signal(100) });
      fixture.componentRef.setInput('rows', rows);

      expect(component.scrollHeight()).toBe(100);

      controller.toggleRowExpansion(rows[0]);
      expect(component.scrollHeight()).toBe(200);

      // Replace rows with new object references sharing the same identity.
      fixture.componentRef.setInput(
        'rows',
        rows.map(row => ({ ...row }))
      );
      expect(component.scrollHeight()).toBe(200);
    });
  });

  describe('selectRow', () => {
    const rows = [
      { id: 1, name: 'Ethel' },
      { id: 2, name: 'Claudine' },
      { id: 3, name: 'Beryl' },
      { id: 4, name: 'Wilder' },
      { id: 5, name: 'Georgina' }
    ];

    beforeEach(() => {
      fixture.componentRef.setInput('rows', rows);
      rowCount.set(rows.length);
      limit.set(rows.length);
      offset.set(0);
      fixture.componentRef.setInput('selectionType', 'multi');
      fixture.componentRef.setInput('selected', []);
    });

    it('should keep prior ctrl-selected rows when shift-clicking a range', () => {
      // Regression for https://github.com/siemens/ngx-datatable/issues/582
      // 1. Click Georgina (idx 4)
      component.selectRow(new MouseEvent('click'), 4, rows[4]);
      expect(component.selected()).toEqual([rows[4]]);

      // 2. Ctrl-click Beryl (idx 2) - extends selection, becomes new anchor
      component.selectRow(new MouseEvent('click', { ctrlKey: true }), 2, rows[2]);
      expect(component.selected()).toEqual([rows[4], rows[2]]);

      // 3. Shift-click Ethel (idx 0) - range from last anchor (Beryl, idx 2) to Ethel (idx 0)
      component.selectRow(new MouseEvent('click', { shiftKey: true }), 0, rows[0]);

      const selected = component.selected();
      // Georgina must still be selected (the bug)
      expect(selected).toContain(rows[4]);
      // Range Beryl..Ethel must be selected
      expect(selected).toContain(rows[2]);
      expect(selected).toContain(rows[1]);
      expect(selected).toContain(rows[0]);
      // No duplicates (Beryl was already selected before shift-click)
      expect(selected.length).toBe(new Set(selected).size);
    });

    it('should not throw when shift is the very first click', () => {
      expect(() =>
        component.selectRow(new MouseEvent('click', { shiftKey: true }), 2, rows[2])
      ).not.toThrow();
      // First-ever shift-click without a prior anchor selects just the clicked row.
      expect(component.selected()).toEqual([rows[2]]);
    });
  });
});
