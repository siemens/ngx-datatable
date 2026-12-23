import { ResizingTable } from './testing/resizing';

describe('Datatable resizing: grid strategy', () => {
  it('resizes fractional tracks while preserving their proportions on table resize', async () => {
    const table = await ResizingTable.create(
      'grid',
      [
        { prop: 'A', width: '1fr' },
        { prop: 'B', width: '1fr' }
      ],
      { width: 400 }
    );

    await table.widths({ A: 200, B: 200 });
    await table.drag('A', 20);
    await table.widths({ A: 220, B: 180 });
    await table.setWidth(600);
    await table.widths({ A: 330, B: 270 });
  });

  it('keeps manually resized pixel columns at their new width', async () => {
    const table = await ResizingTable.create(
      'grid',
      [
        { prop: 'A', width: '100px' },
        { prop: 'B', width: '1fr' },
        { prop: 'C', width: '1fr' }
      ],
      { width: 400 }
    );

    await table.widths({ A: 100, B: 150, C: 150 });
    await table.drag('A', 40);
    await table.widths({ A: 140, B: 130, C: 130 });
    await table.setWidth(600);
    await table.widths({ A: 140, B: 230, C: 230 });
  });

  it('ignores the maximum width when resizing and enforces the minimum width', async () => {
    const table = await ResizingTable.create(
      'grid',
      [
        { prop: 'A', width: '1fr', minWidth: 100, maxWidth: 150 },
        { prop: 'B', width: '1fr' }
      ],
      { width: 400 }
    );

    await table.drag('A', 60);
    await table.widths({ A: 260, B: 140 });
    await table.drag('A', -200);
    await table.widths({ A: 100, B: 300 });
  });

  it('keeps column widths in sync with the rendered tracks when a resize is limited', async () => {
    const table = await ResizingTable.create(
      'grid',
      [
        { prop: 'A', width: '1fr' },
        { prop: 'B', width: '1fr', minWidth: 100 }
      ],
      { width: 400 }
    );

    await table.drag('A', 150);
    await table.widths({ A: 300, B: 100 });
    expect(
      table.fixture.componentInstance._internalColumns().map(column => column.currentWidth())
    ).toEqual([300, 100]);
    expect(table.resize).toHaveBeenLastCalledWith(
      expect.objectContaining({
        column: expect.objectContaining({ width: 300 }),
        prevValue: 200,
        newValue: 300
      })
    );
  });

  it('keeps the fractional tracks when switching the column mode at runtime', async () => {
    const table = await ResizingTable.create(
      'grid',
      [
        { prop: 'A', width: '1fr' },
        { prop: 'B', width: '3fr' }
      ],
      { width: 400 }
    );

    await table.widths({ A: 100, B: 300 });
    table.mode.set('standard');
    // The other column modes lay out fractional widths with the default column width.
    await table.widths({ A: 150, B: 150 });
    table.mode.set('grid');
    await table.widths({ A: 100, B: 300 });
  });

  it('does not let a resize collapse other fractional tracks', async () => {
    const table = await ResizingTable.create(
      'grid',
      [
        { prop: 'A', width: '1fr' },
        { prop: 'B', width: '1fr' }
      ],
      { width: 400 }
    );

    await table.drag('A', 300);
    await table.widths({ A: 380, B: 20 });
    await table.setWidth(800);
    await table.widths({ A: 760, B: 40 });
  });

  it('does not let long cell content grow fractional tracks', async () => {
    const table = await ResizingTable.create(
      'grid',
      [
        { prop: 'A', width: '1fr' },
        { prop: 'B', width: '1fr' }
      ],
      { width: 400 }
    );
    table.rows.set([{ A: 'A 1', B: 'B 1 ' + 'very long content '.repeat(30) }]);
    await table.widths({ A: 200, B: 200 });
  });

  it('keeps explicit pixel widths for pinned columns in the rendered order', async () => {
    const table = await ResizingTable.create(
      'grid',
      [
        { prop: 'A', width: '1fr' },
        { prop: 'B', width: '100px', frozenRight: true },
        { prop: 'C', width: '2fr', frozenLeft: true }
      ],
      { width: 400 }
    );
    await table.widths({ A: 100, B: 100, C: 200 });
  });

  it('fills the available space when fractions add up to less than one', async () => {
    const table = await ResizingTable.create(
      'grid',
      [
        { prop: 'A', width: '0.2fr' },
        { prop: 'B', width: '0.3fr' }
      ],
      { width: 400 }
    );
    await table.widths({ A: 160, B: 240 });
  });
});
