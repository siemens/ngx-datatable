import { signal } from '@angular/core';

import { ColumnTrackSize } from '../types/internal.types';
import { columnWidthEqual, updateWidth } from './column';

describe('updateWidth', () => {
  it('keeps the unit when given a number', () => {
    expect(updateWidth(3)({ unit: 'fr', value: 1 })).toEqual({ unit: 'fr', value: 3 });
  });

  it('replaces unit and value when given a track size', () => {
    expect(updateWidth({ unit: 'px', value: 80 })({ unit: 'fr', value: 1 })).toEqual({
      unit: 'px',
      value: 80
    });
  });
});

describe('columnWidthEqual', () => {
  it('does not replace the width when an unchanged width is written', () => {
    const width = signal<ColumnTrackSize>({ unit: 'px', value: 2 }, { equal: columnWidthEqual });
    const initial = width();

    width.update(updateWidth(2));
    width.set({ unit: 'px', value: 2 });

    expect(width()).toBe(initial);
  });
});
