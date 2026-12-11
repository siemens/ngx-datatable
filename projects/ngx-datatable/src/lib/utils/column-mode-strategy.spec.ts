import { signal } from '@angular/core';

import { TableColumnInternal } from '../types/internal.types';
import { toInternalColumn } from './column-helper';
import {
  ColumnLayoutContext,
  columnModeStrategyFactories,
  StandardColumnModeStrategy
} from './column-mode-strategy';
import { emptyStringGetter } from './column-prop-getters';
import { FlexColumnModeStrategy } from './flex-column-mode-strategy';
import { ForceColumnModeStrategy } from './force-column-mode-strategy';
import { orderByComparator } from './sort';

const context = (
  columns: TableColumnInternal[],
  width: number,
  allowBleed = false
): ColumnLayoutContext => ({
  columns,
  width,
  allowBleed,
  defaultColumnWidth: 150,
  verticalScrollWidth: 0
});

describe('Column mode strategies', () => {
  it('creates a new strategy instance for each request', () => {
    expect(columnModeStrategyFactories.standard()).toBeInstanceOf(StandardColumnModeStrategy);
    expect(columnModeStrategyFactories.flex()).toBeInstanceOf(FlexColumnModeStrategy);
    expect(columnModeStrategyFactories.force()).toBeInstanceOf(ForceColumnModeStrategy);
    expect(columnModeStrategyFactories.flex()).not.toBe(columnModeStrategyFactories.flex());
  });

  it('limits the resized width to the minimum and maximum width', () => {
    const [column] = toInternalColumn([{ prop: 'id', minWidth: 50, maxWidth: 200 }]);

    for (const strategy of [
      new StandardColumnModeStrategy(),
      new FlexColumnModeStrategy(),
      new ForceColumnModeStrategy()
    ]) {
      expect(strategy.resizing(column, 20)).toBe(50);
      expect(strategy.resizing(column, 120)).toBe(120);
      expect(strategy.resizing(column, 300)).toBe(200);
      expect(strategy.resizeEnd(column, 20)).toBe(50);
      expect(strategy.resizeEnd(column, 300)).toBe(200);
    }
  });

  describe('ForceColumnModeStrategy', () => {
    let strategy: ForceColumnModeStrategy;

    beforeEach(() => {
      strategy = new ForceColumnModeStrategy();
    });

    describe('when column expanded', () => {
      it('should resize only columns right to the resized column', () => {
        const columns = toInternalColumn([
          { prop: 'id', width: 250, canAutoResize: true },
          { prop: 'name', width: 400, canAutoResize: true },
          { prop: 'email', width: 250, canAutoResize: true }
        ]);

        strategy.resizing(columns[1], 400); // Column 2 expanded from 250 to 400
        strategy.recalculate(context(columns, 750, true));

        expect(columns[0].width().value).toBe(250); // Not changed
        expect(columns[1].width().value).toBe(400);
        expect(columns[2].width().value).toBe(250);
      });
    });

    describe('when column compressed', () => {
      it('should resize only columns right to the resized column', () => {
        const columns = toInternalColumn([
          { prop: 'id', width: 250, canAutoResize: true },
          { prop: 'name', width: 180, canAutoResize: true },
          { prop: 'email', width: 250, canAutoResize: true }
        ]);

        strategy.resizing(columns[1], 180); // Column 2 contracted from 250 to 180
        strategy.recalculate(context(columns, 750, true));

        expect(columns[0].width().value).toBe(250); // Not changed
        expect(columns[1].width().value).toBe(180);
        expect(columns[2].width().value).toBe(320);
      });
    });

    describe('when columns are clamped', () => {
      it('should redistribute a negative remaining width to the unclamped columns', () => {
        const columns = toInternalColumn([
          { prop: 'id', width: 100, minWidth: 95, canAutoResize: true },
          { prop: 'name', width: 100, canAutoResize: true },
          { prop: 'email', width: 100, canAutoResize: true }
        ]);

        strategy.recalculate(context(columns, 270));

        expect(columns.map(c => c.width().value)).toEqual([95, 87.5, 87.5]);
      });

      it('should redistribute until no column is clamped anymore', () => {
        const columns = toInternalColumn([
          { prop: 'id', width: 100, maxWidth: 110, canAutoResize: true },
          { prop: 'name', width: 100, maxWidth: 130, canAutoResize: true },
          { prop: 'email', width: 100, canAutoResize: true }
        ]);

        strategy.recalculate(context(columns, 390)); // Clamps 'id', then 'name'

        expect(columns.map(c => c.width().value)).toEqual([110, 130, 150]);
      });
    });
  });

  describe('FlexColumnModeStrategy', () => {
    let strategy: FlexColumnModeStrategy;

    beforeEach(() => {
      strategy = new FlexColumnModeStrategy();
    });

    describe('flex mode', () => {
      it('should not go over/under compared to given max width', () => {
        const cols = toInternalColumn([
          {
            prop: 'id1',
            width: 287,
            minWidth: 175,
            flexGrow: 2,
            canAutoResize: true
          },
          {
            prop: 'id2',
            width: 215,
            minWidth: 200,
            flexGrow: 1.5,
            canAutoResize: true
          },
          {
            prop: 'id3',
            width: 287,
            minWidth: 150,
            flexGrow: 2,
            canAutoResize: true
          },
          {
            prop: 'id4',
            width: 175,
            minWidth: 175,
            flexGrow: 1,
            canAutoResize: true
          },
          {
            prop: 'id5',
            width: 143,
            minWidth: 120,
            flexGrow: 1,
            canAutoResize: true
          }
        ]);

        const givenTableWidth = 1180;

        strategy.recalculate(context(cols, givenTableWidth));

        const totalAdjustedColumnWidths = cols.map(c => c.width().value).reduce((p, c) => p + c, 0);
        expect(totalAdjustedColumnWidths).toBeCloseTo(givenTableWidth, 0.001);
      });

      it('should overflow if the total of given min widths is bigger than given max width', () => {
        const cols = toInternalColumn([
          {
            prop: 'id1',
            width: 100,
            minWidth: 100,
            flexGrow: 1,
            canAutoResize: true
          },
          {
            prop: 'id2',
            width: 100,
            minWidth: 100,
            flexGrow: 1,
            canAutoResize: true
          }
        ]);
        const maxWidth = 199;

        strategy.recalculate(context(cols, maxWidth));

        const totalAdjustedColumnWidths = cols.map(c => c.width().value).reduce((p, c) => p + c, 0);
        expect(totalAdjustedColumnWidths).toBeGreaterThan(maxWidth);
      });

      it('should respect min widths', () => {
        const cols = toInternalColumn([
          {
            prop: 'id1',
            width: 0,
            minWidth: 10,
            flexGrow: 3.0000000000000075,
            canAutoResize: true
          },
          {
            prop: 'id2',
            width: 0,
            minWidth: 10,
            flexGrow: 1,
            canAutoResize: true
          }
        ]);

        strategy.recalculate(context(cols, 40));

        for (const col of cols) {
          expect(col.width().value - col.minWidth!).toBeGreaterThanOrEqual(0);
        }
      });

      it('should scale columns after resizing', () => {
        const cols: TableColumnInternal[] = [
          {
            $$id: 'id1',
            $$valueGetter: emptyStringGetter,
            $$originalColumn: {},
            comparator: orderByComparator,
            prop: 'id1',
            sortable: false,
            name: 'Column 1',
            canAutoResize: true,
            width: signal({ unit: 'px', value: 100 }),
            sortIndex: signal(0),
            flexGrow: 1
          },
          {
            $$id: 'id2',
            $$valueGetter: emptyStringGetter,
            $$originalColumn: {},
            comparator: orderByComparator,
            prop: 'id2',
            sortable: false,
            name: 'Column 2',
            canAutoResize: true,
            width: signal({ unit: 'px', value: 200 }),
            sortIndex: signal(1)
          },
          {
            $$id: 'id3',
            $$valueGetter: emptyStringGetter,
            $$originalColumn: {},
            comparator: orderByComparator,
            prop: 'id3',
            sortable: false,
            name: 'Column 3',
            canAutoResize: true,
            width: signal({ unit: 'px', value: 100 }),
            sortIndex: signal(2),
            flexGrow: 2
          }
        ];

        strategy.resizeStart(cols[1]); // Column 2 manually resized, stops auto-resizing
        strategy.recalculate(context(cols, 500));
        expect(cols.map(c => c.width().value)).toEqual([100, 200, 200]);
      });
    });
  });
});
