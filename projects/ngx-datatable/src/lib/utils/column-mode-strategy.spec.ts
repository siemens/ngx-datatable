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
import { GRID_RESIZE_MIN_TRACK_WIDTH, GridColumnModeStrategy } from './grid-column-mode-strategy';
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

/** The strategies besides `grid` do not need the rendered widths. */
const noMeasure = () => new Map<string, number>();

type TestLayoutContext = ReturnType<typeof createContext>;

const widthOf = (strategy: ColumnModeStrategy, column: TableColumnInternal) =>
  strategy.widths().get(column.$$id)!;

describe('Column mode strategies', () => {
  it('creates a new strategy instance for each request', () => {
    const ctx = createContext();
    expect(columnModeStrategyFactories.standard(ctx)).toBeInstanceOf(StandardColumnModeStrategy);
    expect(columnModeStrategyFactories.flex(ctx)).toBeInstanceOf(FlexColumnModeStrategy);
    expect(columnModeStrategyFactories.force(ctx)).toBeInstanceOf(ForceColumnModeStrategy);
    expect(columnModeStrategyFactories.grid(ctx)).toBeInstanceOf(GridColumnModeStrategy);
    expect(columnModeStrategyFactories.flex(ctx)).not.toBe(columnModeStrategyFactories.flex(ctx));
  });

  it('limits the resized width to the minimum and maximum width, except in grid mode', () => {
    const { grid: _grid, ...limitedFactories } = columnModeStrategyFactories;
    for (const factory of Object.values(limitedFactories)) {
      const [column] = toInternalColumn([{ prop: 'id', minWidth: 50, maxWidth: 200 }]);
      const ctx = createContext();
      ctx.columns.set([column]);
      ctx.width.set(1000);
      const strategy = factory(ctx);

      strategy.resizeStart(column, noMeasure);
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

  describe('GridColumnModeStrategy', () => {
    let ctx: TestLayoutContext;
    let strategy: GridColumnModeStrategy;

    const setup = (columns: TableColumnInternal[], width: number) => {
      ctx.columns.set(columns);
      ctx.width.set(width);
    };
    const template = () => strategy.gridColumnTemplate();
    const widths = (columns: TableColumnInternal[]) => columns.map(c => widthOf(strategy, c));
    /** Starts a resize with the widths the table measures on the rendered columns. */
    const resizeStart = (columns: TableColumnInternal[], index: number, rendered: number[]) =>
      strategy.resizeStart(
        columns[index],
        () => new Map(columns.map((column, i) => [column.$$id, rendered[i]]))
      );

    beforeEach(() => {
      ctx = createContext();
      strategy = new GridColumnModeStrategy(ctx);
    });

    it('lays out the configured tracks, enforcing minimum widths and ignoring maximum widths', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr', minWidth: 150 },
        { prop: 'name', width: '2fr', maxWidth: 200 },
        { prop: 'email', width: '100px', minWidth: 120 },
        { prop: 'age', width: 80 }
      ]);
      setup(columns, 600);

      expect(template()).toBe('minmax(150px, 1fr) minmax(0px, 2fr) 120px 80px');
      expect(widths(columns)).toEqual([150, 250, 120, 80]);
    });

    it('stores the rendered widths as fractional tracks when a column is resized', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr' },
        { prop: 'name', width: '2fr' }
      ]);
      setup(columns, 300);

      resizeStart(columns, 0, [100, 200]);
      strategy.resizing(columns[0], 120);

      expect(template()).toBe('minmax(0px, 120fr) minmax(0px, 180fr)');
      expect(widths(columns)).toEqual([120, 180]);
    });

    it('derives every resize step from the tracks before the resize', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr' },
        { prop: 'name', width: '1fr' },
        { prop: 'email', width: '1fr', minWidth: 100 }
      ]);
      setup(columns, 600);

      resizeStart(columns, 0, [200, 200, 200]);
      strategy.resizing(columns[0], 450);
      expect(template()).toBe('minmax(0px, 450fr) minmax(0px, 50fr) minmax(100px, 100fr)');
      expect(strategy.resizeEnd(columns[0], 200)).toEqual({ oldWidth: 200, newWidth: 200 });
      expect(template()).toBe('minmax(0px, 200fr) minmax(0px, 200fr) minmax(100px, 200fr)');

      // The resize ended, so the tracks keep their proportions when the table resizes.
      ctx.width.set(900);
      expect(template()).toBe('minmax(0px, 200fr) minmax(0px, 200fr) minmax(100px, 200fr)');
      expect(widths(columns)).toEqual([300, 300, 300]);
    });

    it('keeps a resized pixel column at its new width', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '100px' },
        { prop: 'name', width: '1fr' }
      ]);
      setup(columns, 400);

      resizeStart(columns, 0, [100, 300]);
      strategy.resizing(columns[0], 160);

      expect(template()).toBe('160px minmax(0px, 240fr)');
    });

    it('limits a resized fractional column so the other tracks keep their minimum width', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr' },
        { prop: 'name', width: '1fr', minWidth: 100 }
      ]);
      setup(columns, 400);

      resizeStart(columns, 0, [200, 200]);
      strategy.resizing(columns[0], 350);

      expect(template()).toBe('minmax(0px, 300fr) minmax(100px, 100fr)');
    });

    it('keeps the requested width of the only fractional column', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '100px' },
        { prop: 'name', width: '1fr' }
      ]);
      setup(columns, 400);

      resizeStart(columns, 1, [100, 300]);
      strategy.resizing(columns[1], 200);

      // As the only fractional track, it still fills the remaining space.
      expect(template()).toBe('100px minmax(0px, 200fr)');
    });

    it('keeps other fractional tracks at a fallback minimum so they can grow again', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr' },
        { prop: 'name', width: '1fr' },
        { prop: 'email', width: '10fr' }
      ]);
      setup(columns, 400);

      resizeStart(columns, 0, [33, 33, 334]);
      strategy.resizing(columns[0], 450);

      expect(widths(columns)).toEqual([
        400 - 2 * GRID_RESIZE_MIN_TRACK_WIDTH,
        GRID_RESIZE_MIN_TRACK_WIDTH,
        GRID_RESIZE_MIN_TRACK_WIDTH
      ]);
    });

    it('limits a resized pixel column to the space the fractional tracks can give up', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '100px' },
        { prop: 'name', width: '1fr', minWidth: 50 }
      ]);
      setup(columns, 400);

      resizeStart(columns, 0, [100, 300]);
      strategy.resizing(columns[0], 700);

      expect(template()).toBe('350px minmax(50px, 50fr)');
    });

    it('does not shrink or collapse columns when pixel tracks already overflow', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '500px' },
        { prop: 'name', width: '100px' },
        { prop: 'email', width: '1fr' },
        { prop: 'age', width: '1fr' }
      ]);
      setup(columns, 400);

      resizeStart(columns, 1, [500, 100, 0, 0]);
      strategy.resizeEnd(columns[1], 120);

      // Nothing can give up space, so the resized column keeps the width it started with.
      expect(widths(columns)).toEqual([
        500,
        100,
        GRID_RESIZE_MIN_TRACK_WIDTH,
        GRID_RESIZE_MIN_TRACK_WIDTH
      ]);
    });

    it('keeps a resized fractional column at a fallback minimum so it can grow again', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr' },
        { prop: 'name', width: '1fr' }
      ]);
      setup(columns, 400);

      resizeStart(columns, 0, [200, 200]);
      strategy.resizeEnd(columns[0], 0);

      expect(widths(columns)).toEqual([
        GRID_RESIZE_MIN_TRACK_WIDTH,
        400 - GRID_RESIZE_MIN_TRACK_WIDTH
      ]);
    });

    it('keeps the requested width of a resized pixel column without fractional tracks', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '100px' },
        { prop: 'name', width: 100 }
      ]);
      setup(columns, 400);

      resizeStart(columns, 0, [100, 100]);
      strategy.resizing(columns[0], 500);

      expect(template()).toBe('500px 100px');
    });

    it('scales fractions below one so they fill the available space', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '0.2fr' },
        { prop: 'name', width: '0.3fr' }
      ]);
      setup(columns, 400);

      expect(template()).toBe('minmax(0px, 0.4fr) minmax(0px, 0.6fr)');
      expect(widths(columns)).toEqual([160, 240]);
    });

    it('starts from the configured tracks for replaced columns', () => {
      const [column] = toInternalColumn([{ prop: 'id', width: '1fr' }]);
      setup([column], 400);
      resizeStart([column], 0, [400]);
      strategy.resizeEnd(column, 100);

      const [replaced] = toInternalColumn([{ prop: 'id', width: '1fr' }]);
      ctx.columns.set([replaced]);

      expect(template()).toBe('minmax(0px, 1fr)');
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
        strategy.resizeStart(cols[1], noMeasure); // Column 2 manually resized, stops auto-resizing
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
        strategy.resizeStart(cols[0], noMeasure);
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
