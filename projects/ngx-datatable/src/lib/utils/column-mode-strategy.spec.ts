import { signal } from '@angular/core';

import { TableColumnInternal } from '../types/internal.types';
import { pxWidth } from './column';
import { toInternalColumn } from './column-helper';
import {
  ColumnLayoutContext,
  columnModeStrategyFactories,
  StandardColumnModeStrategy
} from './column-mode-strategy';
import { emptyStringGetter } from './column-prop-getters';
import { FlexColumnModeStrategy } from './flex-column-mode-strategy';
import { ForceColumnModeStrategy } from './force-column-mode-strategy';
import { GRID_RESIZE_MIN_TRACK_WIDTH, GridColumnModeStrategy } from './grid-column-mode-strategy';
import { orderByComparator } from './sort';

const context = (
  columns: TableColumnInternal[],
  width: number,
  allowBleed = false
): ColumnLayoutContext => ({
  columns,
  width,
  allowBleed,
  verticalScrollWidth: 0
});

describe('Column mode strategies', () => {
  it('creates a new strategy instance for each request', () => {
    expect(columnModeStrategyFactories.standard(150)).toBeInstanceOf(StandardColumnModeStrategy);
    expect(columnModeStrategyFactories.flex(150)).toBeInstanceOf(FlexColumnModeStrategy);
    expect(columnModeStrategyFactories.force(150)).toBeInstanceOf(ForceColumnModeStrategy);
    expect(columnModeStrategyFactories.grid(150)).toBeInstanceOf(GridColumnModeStrategy);
    expect(columnModeStrategyFactories.flex(150)).not.toBe(columnModeStrategyFactories.flex(150));
  });

  it('limits the resized width to the minimum and maximum width, except in grid mode', () => {
    const [column] = toInternalColumn([{ prop: 'id', minWidth: 50, maxWidth: 200 }]);

    for (const strategy of [
      new StandardColumnModeStrategy(150),
      new FlexColumnModeStrategy(150),
      new ForceColumnModeStrategy(150)
    ]) {
      expect(strategy.resizing(column, 20)).toBe(50);
      expect(strategy.resizing(column, 120)).toBe(120);
      expect(strategy.resizing(column, 300)).toBe(200);
      expect(strategy.resizeEnd(column, 20)).toBe(50);
      expect(strategy.resizeEnd(column, 300)).toBe(200);
    }

    const grid = new GridColumnModeStrategy();
    expect(grid.resizing(column, 20)).toBe(50);
    expect(grid.resizeEnd(column, 300)).toBe(300);
  });

  describe('ForceColumnModeStrategy', () => {
    let strategy: ForceColumnModeStrategy;

    beforeEach(() => {
      strategy = new ForceColumnModeStrategy(150);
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

  it('lays out fractional widths with the default column width in the other modes', () => {
    const columns = toInternalColumn([
      { prop: 'id', width: '1fr' },
      { prop: 'name', width: 100 }
    ]);
    const strategy = new StandardColumnModeStrategy(150);

    expect(strategy.gridColumnTemplate(columns)).toBe('150px 100px');
    expect(strategy.totalWidth(columns)).toBe(250);
    // The track is kept, so a switch to the grid column mode still lays it out.
    expect(columns[0].width()).toEqual({ unit: 'fr', value: 1 });
  });

  describe('GridColumnModeStrategy', () => {
    let strategy: GridColumnModeStrategy;
    const tracks = (columns: TableColumnInternal[]) =>
      columns.map(column => `${column.width().value}${column.width().unit}`);
    /** Starts a resize with the widths the table measures on the rendered columns. */
    const resizeStart = (columns: TableColumnInternal[], index: number, rendered: number[]) =>
      strategy.resizeStart(
        columns[index],
        new Map(columns.map((column, i) => [column, rendered[i]]))
      );
    /** Resizes like the datatable: limit the width, apply it, then recalculate. */
    const resize = (
      columns: TableColumnInternal[],
      index: number,
      newWidth: number,
      width: number,
      end = false
    ) => {
      const column = columns[index];
      const limited = end
        ? strategy.resizeEnd(column, newWidth)
        : strategy.resizing(column, newWidth);
      column.width.set(pxWidth(limited));
      strategy.recalculate(context(columns, width));
    };

    beforeEach(() => {
      strategy = new GridColumnModeStrategy();
    });

    it('lays out the configured tracks, enforcing minimum widths and ignoring maximum widths', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr', minWidth: 150 },
        { prop: 'name', width: '2fr', maxWidth: 200 },
        { prop: 'email', width: '100px', minWidth: 120 },
        { prop: 'age', width: 80 }
      ]);

      strategy.recalculate(context(columns, 600));

      expect(tracks(columns)).toEqual(['1fr', '2fr', '100px', '80px']);
      expect(strategy.gridColumnTemplate(columns)).toBe(
        'minmax(150px, 1fr) minmax(0px, 2fr) 120px 80px'
      );
      // Fractional tracks can shrink to their minimum width.
      expect(strategy.totalWidth(columns)).toBe(350);
    });

    it('stores the rendered widths as fractional tracks when a column is resized', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr' },
        { prop: 'name', width: '2fr' }
      ]);

      resizeStart(columns, 0, [100, 200]);
      resize(columns, 0, 120, 300);

      expect(tracks(columns)).toEqual(['120fr', '180fr']);
      expect(strategy.gridColumnTemplate(columns)).toBe('minmax(0px, 120fr) minmax(0px, 180fr)');
    });

    it('derives every resize step from the tracks before the resize', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr' },
        { prop: 'name', width: '1fr' },
        { prop: 'email', width: '1fr', minWidth: 100 }
      ]);

      resizeStart(columns, 0, [200, 200, 200]);
      resize(columns, 0, 450, 600);
      expect(tracks(columns)).toEqual(['450fr', '50fr', '100fr']);
      resize(columns, 0, 200, 600, true);
      expect(tracks(columns)).toEqual(['200fr', '200fr', '200fr']);

      // The resize ended, so a table resize leaves the tracks to CSS grid.
      strategy.recalculate(context(columns, 900));
      expect(tracks(columns)).toEqual(['200fr', '200fr', '200fr']);
    });

    it('keeps a resized pixel column at its new width', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '100px' },
        { prop: 'name', width: '1fr' }
      ]);

      resizeStart(columns, 0, [100, 300]);
      resize(columns, 0, 160, 400);

      expect(strategy.gridColumnTemplate(columns)).toBe('160px minmax(0px, 240fr)');
    });

    it('limits a resized fractional column so the other tracks keep their minimum width', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr' },
        { prop: 'name', width: '1fr', minWidth: 100 }
      ]);

      resizeStart(columns, 0, [200, 200]);
      resize(columns, 0, 350, 400);

      expect(strategy.gridColumnTemplate(columns)).toBe('minmax(0px, 300fr) minmax(100px, 100fr)');
    });

    it('keeps the requested width of the only fractional column', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '100px' },
        { prop: 'name', width: '1fr' }
      ]);

      resizeStart(columns, 1, [100, 300]);
      resize(columns, 1, 200, 400);

      // As the only fractional track, it still fills the remaining space.
      expect(tracks(columns)).toEqual(['100px', '200fr']);
    });

    it('keeps other fractional tracks at a fallback minimum so they can grow again', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr' },
        { prop: 'name', width: '1fr' },
        { prop: 'email', width: '10fr' }
      ]);

      resizeStart(columns, 0, [33, 33, 334]);
      resize(columns, 0, 450, 400);

      expect(tracks(columns)).toEqual([
        `${400 - 2 * GRID_RESIZE_MIN_TRACK_WIDTH}fr`,
        `${GRID_RESIZE_MIN_TRACK_WIDTH}fr`,
        `${GRID_RESIZE_MIN_TRACK_WIDTH}fr`
      ]);
    });

    it('limits a resized pixel column to the space the fractional tracks can give up', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '100px' },
        { prop: 'name', width: '1fr', minWidth: 50 }
      ]);

      resizeStart(columns, 0, [100, 300]);
      resize(columns, 0, 700, 400);

      expect(strategy.gridColumnTemplate(columns)).toBe('350px minmax(50px, 50fr)');
    });

    it('does not shrink or collapse columns when pixel tracks already overflow', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '500px' },
        { prop: 'name', width: '100px' },
        { prop: 'email', width: '1fr' },
        { prop: 'age', width: '1fr' }
      ]);

      resizeStart(columns, 1, [500, 100, 0, 0]);
      resize(columns, 1, 120, 400, true);

      expect(tracks(columns)).toEqual([
        '500px',
        '100px',
        `${GRID_RESIZE_MIN_TRACK_WIDTH}fr`,
        `${GRID_RESIZE_MIN_TRACK_WIDTH}fr`
      ]);
    });

    it('keeps a resized fractional column at a fallback minimum so it can grow again', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '1fr' },
        { prop: 'name', width: '1fr' }
      ]);

      resizeStart(columns, 0, [200, 200]);
      resize(columns, 0, 0, 400, true);

      expect(tracks(columns)).toEqual([
        `${GRID_RESIZE_MIN_TRACK_WIDTH}fr`,
        `${400 - GRID_RESIZE_MIN_TRACK_WIDTH}fr`
      ]);
    });

    it('keeps the requested width of a resized pixel column without fractional tracks', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '100px' },
        { prop: 'name', width: 100 }
      ]);

      resizeStart(columns, 0, [100, 100]);
      resize(columns, 0, 500, 400);

      expect(tracks(columns)).toEqual(['500px', '100px']);
    });

    it('scales fractions below one so they fill the available space', () => {
      const columns = toInternalColumn([
        { prop: 'id', width: '0.2fr' },
        { prop: 'name', width: '0.3fr' }
      ]);

      expect(strategy.gridColumnTemplate(columns)).toBe('minmax(0px, 0.4fr) minmax(0px, 0.6fr)');
    });
  });

  describe('FlexColumnModeStrategy', () => {
    let strategy: FlexColumnModeStrategy;

    beforeEach(() => {
      strategy = new FlexColumnModeStrategy(150);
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
