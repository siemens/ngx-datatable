import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { provideDatatableConfigurationMock } from '../../../testing/datatable-configuration.mock';
import { ColumnWidths } from '../../types/internal.types';
import { columnsByPinArr, gridColumnTemplate } from '../../utils/column';
import { toInternalColumn } from '../../utils/column-helper';
import { DataTableHeaderComponent } from './header.component';
import { HeaderHarness } from './testing/header.harness';

describe('DataTableHeaderComponent', () => {
  let fixture: ComponentFixture<DataTableHeaderComponent>;
  let componentRef: ComponentRef<DataTableHeaderComponent>;
  let harness: HeaderHarness;

  const widths = signal<ColumnWidths>(new Map());

  const applyMockGridTemplate = (): void => {
    fixture.nativeElement.style.width = 'max-content';
    fixture.nativeElement.style.gridTemplateColumns = gridColumnTemplate(
      columnsByPinArr(componentRef.instance.columns()),
      widths()
    );
  };

  beforeEach(async () => {
    vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [provideDatatableConfigurationMock()]
    });
    fixture = TestBed.createComponent(DataTableHeaderComponent);
    fixture.componentRef.setInput('columns', []);
    fixture.componentRef.setInput('sorts', []);
    fixture.componentRef.setInput('sortType', 'single');

    harness = await TestbedHarnessEnvironment.harnessForFixture(fixture, HeaderHarness);
    componentRef = fixture.componentRef;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should render with given column headers', async () => {
    componentRef.setInput(
      'columns',
      toInternalColumn([
        { prop: 'col1', name: 'Column 1', width: 100 },
        { prop: 'col2', name: 'Column 2', width: 200 }
      ])
    );
    expect(await harness.getColumnCount()).toBe(2);
    expect(await harness.getColumnName(0)).toBe('Column 1');
  });

  it('should calculate inner row widths based on columns total width', async () => {
    vi.useFakeTimers();
    componentRef.setInput(
      'columns',
      toInternalColumn([
        { prop: 'col1', name: 'Column 1', width: 300 },
        { prop: 'col2', name: 'Column 2', width: 200 }
      ])
    );
    applyMockGridTemplate();
    // there is setTimeout in columns setter so we need to wait for it
    vi.advanceTimersByTime(0);
    expect(await harness.getHeaderRowWidth()).toBeCloseTo(500);
  });

  it('should place header cells based on column pinning group', async () => {
    componentRef.setInput(
      'columns',
      toInternalColumn([
        { prop: 'col1', name: 'Column 1', width: 100, frozenLeft: true },
        { prop: 'col2', name: 'Column 2', width: 200, frozenRight: true },
        { prop: 'col3', name: 'Column 3', width: 150 },
        { prop: 'col4', name: 'Column 4', width: 200, frozenRight: true }
      ])
    );

    expect(await harness.getColumnCount()).toBe(4);
    expect(await harness.getColumnName(0)).toBe('Column 1');
    expect(await harness.getColumnName(2)).toBe('Column 2');
    expect(await harness.getColumnName(1)).toBe('Column 3');

    expect(await harness.getColumnPinningGroup('left')).toBe(1);
    expect(await harness.getColumnPinningGroup('center')).toBe(1);
    expect(await harness.getColumnPinningGroup('right')).toBe(2);
  });

  it('should allow resizing columns', async () => {
    componentRef.setInput(
      'columns',
      toInternalColumn([
        { prop: 'col1', name: 'Column 1', width: 100, resizeable: true },
        { prop: 'col2', name: 'Column 2', width: 200, resizeable: true }
      ])
    );

    componentRef.instance.resizing.subscribe(event => {
      const { column, newValue } = event;
      widths.update(current => new Map(current).set(column.$$id, newValue));
      componentRef.setInput('columns', [...componentRef.instance.columns()]);
      applyMockGridTemplate();
    });

    const initialWidth = await harness.getColumnWidth(0);

    await harness.resizeColumn(0, 200);

    const updatedWidth = await harness.getColumnWidth(0);

    expect(updatedWidth).toBeGreaterThan(initialWidth);
  });

  it('should not have resize handle for non-resizable columns', async () => {
    componentRef.setInput(
      'columns',
      toInternalColumn([
        { prop: 'col1', name: 'Column 1', width: 100, resizeable: true },
        { prop: 'col2', name: 'Column 2', width: 200, resizeable: true },
        { prop: 'col3', name: 'Column 3', width: 200, resizeable: false },
        { prop: 'col4', name: 'Column 4', width: 200, resizeable: true }
      ])
    );

    expect(await harness.hasResizeHandle(0)).toBe(true);
    expect(await harness.hasResizeHandle(1)).toBe(true);
    expect(await harness.hasResizeHandle(2)).toBe(false);
  });

  it('should not have resize handle for last column irrespective of resizability', async () => {
    componentRef.setInput(
      'columns',
      toInternalColumn([
        { prop: 'col1', name: 'Column 1', width: 100, resizeable: true },
        { prop: 'col2', name: 'Column 2', width: 200, resizeable: true },
        { prop: 'col3', name: 'Column 3', width: 200, resizeable: true }
      ])
    );

    expect(await harness.hasResizeHandle(2)).toBe(false);
  });

  it('should apply sorting on column click', async () => {
    componentRef.setInput(
      'columns',
      toInternalColumn([
        { prop: 'col1', name: 'Column 1', width: 100, sortable: true },
        { prop: 'col2', name: 'Column 2', width: 200, sortable: true }
      ])
    );

    componentRef.instance.sort.subscribe(sort => {
      expect(sort.sorts[0]).toEqual({ prop: 'col1', dir: 'asc' });
      componentRef.setInput('sorts', sort.sorts);
    });

    expect((await harness.getActiveSortColumn()).length).toBe(0);
    await harness.applySortOnColumn(0);

    expect((await harness.getActiveSortColumn())[0]).toBe('Column 1');
  });

  it('should apply multiple sorts if enabled', async () => {
    componentRef.setInput(
      'columns',
      toInternalColumn([
        { prop: 'col1', name: 'Column 1', width: 100, sortable: true },
        { prop: 'col2', name: 'Column 2', width: 200, sortable: true }
      ])
    );
    componentRef.setInput('sortType', 'multi');

    componentRef.instance.sort.subscribe(sort => {
      componentRef.setInput('sorts', sort.sorts);
    });

    expect((await harness.getActiveSortColumn()).length).toBe(0);
    await harness.applySortOnColumn(0);

    expect((await harness.getActiveSortColumn())[0]).toBe('Column 1');

    await harness.applySortOnColumn(1);
    expect((await harness.getActiveSortColumn()).length).toBe(2);
    expect((await harness.getActiveSortColumn())[1]).toBe('Column 2');
  });

  it('should reorder columns on drag', async () => {
    vi.useFakeTimers();
    componentRef.setInput(
      'columns',
      toInternalColumn([
        { prop: 'col1', name: 'Column 1', width: 100, draggable: true },
        { prop: 'col2', name: 'Column 2', width: 200, draggable: true },
        { prop: 'col3', name: 'Column 3', width: 150, draggable: true }
      ])
    );

    componentRef.setInput('reorderable', true);

    componentRef.instance.reorder.subscribe(event => {
      const { newValue, prevValue } = event;

      // Get fresh reference to columns
      const currentColumns = [...componentRef.instance.columns()];
      const columnIndex = prevValue;
      const movedColumn = currentColumns.splice(columnIndex, 1)[0];
      currentColumns.splice(newValue, 0, movedColumn);

      // Update columns
      componentRef.setInput('columns', currentColumns);
      vi.advanceTimersByTime(0);
    });

    vi.advanceTimersByTime(0);
    await fixture.whenStable();
    const headerCells = fixture.debugElement.queryAll(By.css('datatable-header-cell.draggable'));

    // Get the first cell (Column 1) that we want to drag
    const firstCell = headerCells[0].nativeElement;
    const secondCell = headerCells[1].nativeElement;
    const firstHandle = firstCell.querySelector('.datatable-header-cell-label');

    // Get positions
    const firstRect = firstCell.getBoundingClientRect();
    const secondRect = secondCell.getBoundingClientRect();

    // Start drag on first cell
    const pointerDownEvent = new PointerEvent('pointerdown', {
      bubbles: true,
      clientX: firstRect.left + firstRect.width / 2,
      clientY: firstRect.top + firstRect.height / 2,
      pointerId: 1
    });
    firstHandle.dispatchEvent(pointerDownEvent);
    // Wait for drag start delay
    vi.advanceTimersByTime(500);
    await fixture.whenStable();

    // Move to the second cell position
    const pointerMoveEvent = new PointerEvent('pointermove', {
      bubbles: true,
      cancelable: true,
      clientX: secondRect.left + secondRect.width / 2,
      clientY: secondRect.top + secondRect.height / 2,
      pointerId: 1
    });
    document.dispatchEvent(pointerMoveEvent);
    vi.advanceTimersByTime(0);
    await fixture.whenStable();

    // End drag
    const pointerUpEvent = new PointerEvent('pointerup', {
      bubbles: true,
      clientX: secondRect.left + secondRect.width / 2,
      clientY: secondRect.top + secondRect.height / 2,
      pointerId: 1
    });
    document.dispatchEvent(pointerUpEvent);

    // Allow time for any async operations
    vi.advanceTimersByTime(200);

    expect(await harness.getColumnName(0)).toBe('Column 2');
    expect(await harness.getColumnName(1)).toBe('Column 1');
    expect(await harness.getColumnName(2)).toBe('Column 3');
  });

  it('should not reorder a column when the pointer is not moved', async () => {
    const columns = toInternalColumn([
      { prop: 'col1', name: 'Column 1', width: 100, draggable: true },
      { prop: 'col2', name: 'Column 2', width: 200, draggable: true }
    ]);
    componentRef.setInput('columns', columns);
    componentRef.setInput('reorderable', true);
    await fixture.whenStable();

    const firstCell = fixture.nativeElement.querySelector('datatable-header-cell') as HTMLElement;
    const reorderSpy = vi.fn();
    componentRef.instance.reorder.subscribe(reorderSpy);
    const elementsFromPointSpy = vi
      .spyOn(document, 'elementsFromPoint')
      .mockReturnValue([firstCell]);

    const dragEvent = {
      initialX: 50,
      initialY: 0,
      currentX: 50,
      currentY: 0,
      element: firstCell,
      model: columns[0]
    };
    componentRef.instance.onDragStart(dragEvent);
    componentRef.instance.onDragEnd(dragEvent);

    expect(reorderSpy).not.toHaveBeenCalled();
    expect(firstCell.style.transform).toBe('');
    elementsFromPointSpy.mockRestore();
  });
});
