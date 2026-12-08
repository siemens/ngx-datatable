import { parseColumnWidth, toInternalColumn } from './column-helper';

describe('parseColumnWidth', () => {
  it('parses numbers as pixel sizes', () => {
    expect(parseColumnWidth(80)).toEqual({ unit: 'px', value: 80 });
  });

  it('parses px and fr strings, including decimals and surrounding whitespace', () => {
    expect(parseColumnWidth('120px')).toEqual({ unit: 'px', value: 120 });
    expect(parseColumnWidth(' 1.5fr ')).toEqual({ unit: 'fr', value: 1.5 });
    expect(parseColumnWidth('.5fr')).toEqual({ unit: 'fr', value: 0.5 });
  });

  it('returns undefined for unsupported or invalid widths', () => {
    for (const width of [
      NaN,
      Infinity,
      -1,
      '-1fr',
      '-1px',
      '10%',
      '1 fr',
      'fr',
      'px',
      '80',
      'auto',
      undefined,
      null
    ]) {
      expect(parseColumnWidth(width)).toBeUndefined();
    }
  });
});

describe('toInternalColumn', () => {
  it('parses the width and falls back to the default width for invalid widths', () => {
    const columns = toInternalColumn(
      [
        { prop: 'id', width: 90 },
        { prop: 'code', width: '100px' },
        { prop: 'name', width: '1fr' },
        { prop: 'age', width: NaN },
        { prop: 'email' }
      ],
      120
    );

    expect(columns.map(column => column.width())).toEqual([
      { unit: 'px', value: 90 },
      { unit: 'px', value: 100 },
      { unit: 'fr', value: 1 },
      { unit: 'px', value: 120 },
      { unit: 'px', value: 120 }
    ]);
  });

  it('falls back to the default width for fr widths if they are not kept', () => {
    const [column] = toInternalColumn([{ prop: 'name', width: '1fr' }], 120, false);

    expect(column.width()).toEqual({ unit: 'px', value: 120 });
  });
});
