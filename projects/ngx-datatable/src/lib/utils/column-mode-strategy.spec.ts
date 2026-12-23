import { signal } from '@angular/core';

import { TableColumnInternal } from '../types/internal.types';
import { toInternalColumn } from './column-helper';
import {
  ColumnLayoutContext,
  ColumnModeStrategy,
  columnModeStrategyFactories,
  StandardColumnModeStrategy
} from './column-mode-strategy';
import { emptyStringGetter } from './column-prop-getters';
import { FlexColumnModeStrategy } from './flex-column-mode-strategy';
import { ForceColumnModeStrategy } from './force-column-mode-strategy';
import { orderByComparator } from './sort';

/** Creates a new layout context with writable signals, so tests can set its inputs. */
const createContext = () =>
  ({
    columns: signal<TableColumnInternal[]>([]),
    width: signal(0),
    scrollbarH: signal(false),
    defaultColumnWidth: signal(150),
    verticalScrollWidth: signal(0)
  }) satisfies ColumnLayoutContext;

type TestLayoutContext = ReturnType<typeof createContext>;

const widthOf = (strategy: ColumnModeStrategy, column: TableColumnInternal) =>
  strategy.widths().get(column.$$id)!;

describe('Column mode strategies', () => {
  it('creates a new strategy instance for each request', () => {
    const ctx = createContext();
    expect(columnModeStrategyFactories.standard(ctx)).toBeInstanceOf(StandardColumnModeStrategy);
    expect(columnModeStrategyFactories.flex(ctx)).toBeInstanceOf(FlexColumnModeStrategy);
    expect(columnModeStrategyFactories.force(ctx)).toBeInstanceOf(ForceColumnModeStrategy);
    expect(columnModeStrategyFactories.flex(ctx)).not.toBe(columnModeStrategyFactories.flex(ctx));
  });

  it('limits the resized width to the minimum and maximum width', () => {
    for (const factory of Object.values(columnModeStrategyFactories)) {
      const [column] = toInternalColumn([{ prop: 'id', minWidth: 50, maxWidth: 200 }]);
      const ctx = createContext();
      ctx.columns.set([column]);
      ctx.width.set(1000);
      const strategy = factory(ctx);

      strategy.resizeStart(column);
      strategy.resizing(column, 20);
      expect(widthOf(strategy, column)).toBe(50);
      strategy.resizing(column, 120);
      expect(widthOf(strategy, column)).toBe(120);
      strategy.resizing(column, 300);
      expect(widthOf(strategy, column)).toBe(200);
      expect(strategy.resizeEnd(column, 20).newWidth).toBe(50);
      // No drag in progress anymore, so the current width is the old width.
      expect(strategy.resizeEnd(column, 300)).toEqual({ oldWidth: 50, newWidth: 200 });
      // The strategies do not mutate the columns.
      expect(column.canAutoResize).toBe(true);
    }
  });

  it('lays out fr widths with the default column width and ignores the unit of px widths', () => {
    for (const factory of Object.values(columnModeStrategyFactories)) {
      const columns = toInternalColumn([
        { prop: 'a', width: '1fr', flexGrow: 1 },
        { prop: 'b', width: '80px', flexGrow: 1 }
      ]);
      const ctx = createContext();
      ctx.columns.set(columns);
      const strategy = factory(ctx);

      expect(columns.map(c => widthOf(strategy, c))).toEqual([150, 80]);
    }
  });

  describe('StandardColumnModeStrategy', () => {
    it('keeps the resized widths and does not notify on layout changes', () => {
      const ctx = createContext();
      const strategy = new StandardColumnModeStrategy(ctx);
      const columns = toInternalColumn([
        { prop: 'a', width: 100 },
        { prop: 'b', width: 200 }
      ]);
      ctx.columns.set(columns);
      strategy.resizing(columns[1], 250);
      const widths = strategy.widths();

      ctx.width.set(800);
      ctx.scrollbarH.set(true);

      expect(strategy.widths()).toBe(widths);
      expect(columns.map(c => widthOf(strategy, c))).toEqual([100, 250]);
    });
  });

  describe('ForceColumnModeStrategy', () => {
    let ctx: TestLayoutContext;
    let strategy: ForceColumnModeStrategy;

    beforeEach(() => {
      ctx = createContext();
      strategy = new ForceColumnModeStrategy(ctx);
    });

    describe('when column expanded', () => {
      it('should resize only columns right to the resized column', () => {
        const columns = toInternalColumn([
          { prop: 'id', width: 250, canAutoResize: true },
          { prop: 'name', width: 400, canAutoResize: true },
          { prop: 'email', width: 250, canAutoResize: true }
        ]);

        ctx.columns.set(columns);
        ctx.width.set(750);
        ctx.scrollbarH.set(true);
        strategy.resizing(columns[1], 400); // Column 2 expanded from 250 to 400

        expect(widthOf(strategy, columns[0])).toBe(250); // Not changed
        expect(widthOf(strategy, columns[1])).toBe(400);
        expect(widthOf(strategy, columns[2])).toBe(250);
      });
    });

    describe('when column compressed', () => {
      it('should resize only columns right to the resized column', () => {
        const columns = toInternalColumn([
          { prop: 'id', width: 250, canAutoResize: true },
          { prop: 'name', width: 250, canAutoResize: true },
          { prop: 'email', width: 250, canAutoResize: true }
        ]);

        ctx.columns.set(columns);
        ctx.width.set(750);
        ctx.scrollbarH.set(true);
        strategy.resizing(columns[1], 180); // Column 2 contracted from 250 to 180

        expect(widthOf(strategy, columns[0])).toBe(250); // Not changed
        expect(widthOf(strategy, columns[1])).toBe(180);
        expect(widthOf(strategy, columns[2])).toBe(320);
      });
    });

    describe('when columns are clamped', () => {
      it('should redistribute a negative remaining width to the unclamped columns', () => {
        const columns = toInternalColumn([
          { prop: 'id', width: 100, minWidth: 95, canAutoResize: true },
          { prop: 'name', width: 100, canAutoResize: true },
          { prop: 'email', width: 100, canAutoResize: true }
        ]);

        ctx.columns.set(columns);
        ctx.width.set(270);

        expect(columns.map(c => widthOf(strategy, c))).toEqual([95, 87.5, 87.5]);
      });

      it('should redistribute until no column is clamped anymore', () => {
        const columns = toInternalColumn([
          { prop: 'id', width: 100, maxWidth: 110, canAutoResize: true },
          { prop: 'name', width: 100, maxWidth: 130, canAutoResize: true },
          { prop: 'email', width: 100, canAutoResize: true }
        ]);

        ctx.columns.set(columns);
        ctx.width.set(390);

        // Clamps 'id', then 'name'
        expect(columns.map(c => widthOf(strategy, c))).toEqual([110, 130, 150]);
      });
    });
  });

  describe('FlexColumnModeStrategy', () => {
    let ctx: TestLayoutContext;
    let strategy: FlexColumnModeStrategy;

    beforeEach(() => {
      ctx = createContext();
      strategy = new FlexColumnModeStrategy(ctx);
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

        ctx.columns.set(cols);
        ctx.width.set(givenTableWidth);

        const totalAdjustedColumnWidths = cols
          .map(c => widthOf(strategy, c))
          .reduce((p, c) => p + c, 0);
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

        ctx.columns.set(cols);
        ctx.width.set(maxWidth);

        const totalAdjustedColumnWidths = cols
          .map(c => widthOf(strategy, c))
          .reduce((p, c) => p + c, 0);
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

        ctx.columns.set(cols);
        ctx.width.set(40);

        for (const col of cols) {
          expect(widthOf(strategy, col) - col.minWidth!).toBeGreaterThanOrEqual(0);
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
            width: { unit: 'px', value: 100 },
            currentWidth: signal(100),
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
            width: { unit: 'px', value: 200 },
            currentWidth: signal(200),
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
            width: { unit: 'px', value: 100 },
            currentWidth: signal(100),
            sortIndex: signal(2),
            flexGrow: 2
          }
        ];

        ctx.columns.set(cols);
        ctx.width.set(500);
        strategy.resizeStart(cols[1]); // Column 2 manually resized, stops auto-resizing
        strategy.resizing(cols[1], 200);
        expect(cols.map(c => widthOf(strategy, c))).toEqual([100, 200, 200]);
      });

      it('should auto-resize recreated columns again', () => {
        const cols = toInternalColumn([
          { prop: 'a', width: 100, flexGrow: 1 },
          { prop: 'b', width: 100, flexGrow: 1 }
        ]);
        ctx.columns.set(cols);
        ctx.width.set(400);
        strategy.resizeStart(cols[0]);
        strategy.resizing(cols[0], 100);

        const recreated = toInternalColumn([
          { prop: 'a', width: 100, flexGrow: 1 },
          { prop: 'b', width: 100, flexGrow: 1 }
        ]);
        ctx.columns.set(recreated);

        expect(recreated.map(c => widthOf(strategy, c))).toEqual([200, 200]);
      });
    });
  });
});
