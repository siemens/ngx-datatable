import { Page } from '@playwright/test';

import { expect, test } from '../support/test-helpers';

test.describe('ghost loader with pinned columns', () => {
  const example = 'column-pinning';
  const columnNames = ['Name', 'Gender', 'Age', 'City', 'State'];
  const getGhostCells = (page: Page) => page.locator('ghost-loader').first().locator('.ghost-cell');

  test.beforeEach(async ({ si, page }) => {
    await si.visitExample(example);
    await page.getByRole('checkbox', { name: 'Ghost loading' }).check();
  });

  test(example + ' ghost rows are aligned with the column headers', async ({ si, page }) => {
    await expect(getGhostCells(page)).toHaveCount(columnNames.length);
    for (const name of columnNames) {
      await expect(page.getByRole('columnheader', { name })).toBeVisible();
    }

    await si.runVisualAndA11yTests('ghost-rows');
  });

  test(
    example + ' pinned ghost cells stay in place when scrolling horizontally',
    async ({ si, page }) => {
      const ghostCells = getGhostCells(page);
      await expect(ghostCells).toHaveCount(columnNames.length);
      await ghostCells.nth(1).hover();
      await page.mouse.wheel(300, 0);
      await expect
        .poll(() => page.locator('.datatable-grid').evaluate(el => el.scrollLeft))
        .toBeGreaterThan(0);

      // Pinned columns stay visible while the center columns scroll.
      await expect(ghostCells.first()).toBeInViewport();
      await expect(ghostCells.last()).toBeInViewport();
      await si.runVisualAndA11yTests('ghost-rows-scrolled');
    }
  );
});
