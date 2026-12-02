import { expect, test } from '../support/test-helpers';

test.describe('sorting', () => {
  test.describe('client side sorting', () => {
    const example = 'client-side-sorting';
    test(example, async ({ si, page }) => {
      await si.visitExample(example);

      const companyHeader = page.locator('datatable-header-cell[title="Company"]');
      const companySortButton = companyHeader.getByRole('button', { name: 'Company' });
      const firstRow = page.locator('datatable-body-row').first();

      await si.runVisualAndA11yTests('default-sort');

      await companySortButton.click();

      await expect(companyHeader).toHaveClass(/sort-active/);
      await expect(companyHeader).toHaveClass(/sort-asc/);

      expect(firstRow.getByRole('cell', { name: 'Accidency' })).toBeTruthy();

      await si.runVisualAndA11yTests('sorting-asc');

      await companySortButton.click();

      await expect(companyHeader).toHaveClass(/sort-active/);
      await expect(companyHeader).toHaveClass(/sort-desc/);

      expect(firstRow.getByRole('cell', { name: 'Zolar' })).toBeTruthy();

      await si.runVisualAndA11yTests('sorting-desc');

      await companySortButton.click();

      await expect(companyHeader).not.toHaveClass(/sort-active/);
      await expect(companyHeader).not.toHaveClass(/sort-asc/);
      await expect(companyHeader).not.toHaveClass(/sort-desc/);
      expect(
        firstRow.getByRole('cell', { name: 'Johnson, Johnson and Partners, LLC CMP DDC' })
      ).toBeTruthy();

      await si.runVisualAndA11yTests('sorting-unset');
    });
  });

  test.describe('default sorting', () => {
    const example = 'default-sort';
    test(example, async ({ si, page }) => {
      await si.visitExample(example);

      const nameHeader = page.locator('datatable-header-cell[title="Name"]');
      const nameSortButton = nameHeader.getByRole('button', { name: 'Name' });
      const firstRow = page.locator('datatable-body-row').first();

      await expect(nameHeader).toHaveClass(/sort-active/);
      await expect(nameHeader).toHaveClass(/sort-desc/);

      expect(firstRow.getByRole('cell', { name: 'Yvonne Parsons' })).toBeTruthy();

      await si.runVisualAndA11yTests('default-name-sorting-desc');

      await nameSortButton.click();

      await expect(nameHeader).toHaveClass(/sort-active/);
      await expect(nameHeader).toHaveClass(/sort-asc/);

      expect(firstRow.getByRole('cell', { name: 'Alexander Foley' })).toBeTruthy();

      await si.runVisualAndA11yTests('sort-name-by-asc');

      await nameSortButton.click();

      await expect(nameHeader).not.toHaveClass(/sort-active/);
      await expect(nameHeader).not.toHaveClass(/sort-asc/);
      await expect(nameHeader).not.toHaveClass(/sort-desc/);

      expect(firstRow.getByRole('cell', { name: 'Ethel Price' })).toBeTruthy();

      await si.runVisualAndA11yTests('unset-name-sort');
    });
  });

  test.describe('server side sorting', () => {
    const example = 'server-side-sorting';
    test(example, async ({ si, page }) => {
      await si.visitExample(example);

      const companyHeader = page.locator('datatable-header-cell[title="Company"]');
      const companySortButton = companyHeader.getByRole('button', { name: 'Company' });
      const firstRow = page.locator('datatable-body-row').first();
      const loadingIndicator = page.locator('datatable-progress').locator('div[class="bar"]');

      await companySortButton.click();

      await expect(companyHeader).toHaveClass(/sort-active/);
      await expect(companyHeader).toHaveClass(/sort-asc/);

      await expect(loadingIndicator).toHaveCount(0);

      expect(firstRow.getByRole('cell', { name: 'Aquamate' })).toBeTruthy();

      await si.runVisualAndA11yTests('sorting-asc');

      await companySortButton.click();

      await expect(companyHeader).toHaveClass(/sort-active/);
      await expect(companyHeader).toHaveClass(/sort-desc/);

      await expect(loadingIndicator).toHaveCount(0);

      expect(firstRow.getByRole('cell', { name: 'Xyqag' })).toBeTruthy();

      await si.runVisualAndA11yTests('sorting-desc');

      await companySortButton.click();

      await expect(loadingIndicator).toHaveCount(0);

      await expect(companyHeader).toHaveClass(/sort-active/);
      await expect(companyHeader).toHaveClass(/sort-asc/);

      await si.runVisualAndA11yTests('sorting-asc-again');
    });
  });

  test.describe('custom sorting comparator', () => {
    const example = 'comparator';
    test(example, async ({ si, page }) => {
      await si.visitExample(example);

      const companyHeader = page.locator('datatable-header-cell[title="Company"]');
      const companySortButton = companyHeader.getByRole('button', { name: 'Company' });
      const firstRow = page.locator('datatable-body-row').first();

      await companySortButton.click();

      await expect(companyHeader).toHaveClass(/sort-active/);
      await expect(companyHeader).toHaveClass(/sort-asc/);

      expect(firstRow.getByRole('cell', { name: 'Aquamate' })).toBeTruthy();

      await si.runVisualAndA11yTests('comparator-sorting-asc');

      await companySortButton.click();

      await expect(companyHeader).toHaveClass(/sort-active/);
      await expect(companyHeader).toHaveClass(/sort-desc/);

      expect(firstRow.getByRole('cell', { name: 'Xyqag' })).toBeTruthy();

      await si.runVisualAndA11yTests('comparator-sorting-desc');

      await companySortButton.click();

      await expect(companyHeader).toHaveClass(/sort-active/);
      await expect(companyHeader).toHaveClass(/sort-asc/);

      await si.runVisualAndA11yTests('comparator-sorting-asc-again');
    });
  });

  test.describe('header label overflow', () => {
    const example = 'client-side-sorting';
    test('keeps sort icon inside narrow header when label overflows', async ({ si, page }) => {
      await si.visitExample(example);

      const companyHeader = page.locator('datatable-header-cell[title="Company"]');
      const companySortButton = companyHeader.getByRole('button', { name: 'Company' });

      await companySortButton.click();
      await expect(companyHeader).toHaveClass(/sort-asc/);

      const resizeHandle = companyHeader.locator('.resize-handle');
      const handleBox = await resizeHandle.boundingBox();
      const headerBox = await companyHeader.boundingBox();
      if (!handleBox || !headerBox) {
        throw new Error('Resize handle or header bounding box not found');
      }

      const targetWidth = 75;
      await resizeHandle.hover({ force: true, position: { x: 0, y: 0 } });
      await page.mouse.down();
      await page.mouse.move(handleBox.x - (headerBox.width - targetWidth), handleBox.y, {
        steps: 5
      });
      await page.mouse.up();

      await si.runVisualAndA11yTests('narrow-header-overflow');
    });
  });
});
