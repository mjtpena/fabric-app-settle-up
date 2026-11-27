import { expect, test } from '@playwright/test';
import { openApp } from '@x10/shared/e2e';

const OWNER = 'Clara Vance';

test.describe('Settle Up E2E & Acceptance Criteria', () => {
  test('smoke: loads ribbon counter with no console errors and creates an expense', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await openApp(page, '/', OWNER);
    await expect(page.getByTestId('ribbon-counter-stage')).toBeVisible();
    await expect(page.getByTestId('ribbon-count-badge')).toContainText('11 pairwise ribbons');

    // Navigate to Receipt Spike and create a record
    await openApp(page, '/spike', OWNER);
    await page.getByLabel('Description').fill('Festive hot chocolate round');
    await page.getByLabel('Amount').fill('42');
    await page.getByRole('button', { name: 'Add expense' }).click();
    await expect(page.getByText('Festive hot chocolate round')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('AC3: Untangle shows seeded 11 becoming 5; reduced motion swaps without moving', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, '/', OWNER);

    await expect(page.getByTestId('ribbon-count-badge')).toContainText('11 pairwise ribbons');
    await expect(page.locator('[data-testid^="ribbon-band-"]')).toHaveCount(11);

    await page.getByTestId('untangle-btn').click();
    await expect(page.getByTestId('ribbon-count-badge')).toContainText('11 → 5 simplified transfers');
    await expect(page.locator('[data-testid^="ribbon-band-"]')).toHaveCount(5);
  });

  test('AC4: Recording a payment updates balances and ribbons', async ({ page }) => {
    await openApp(page, '/settle', OWNER);

    // Fill the first suggested minimal transfer and record it
    await page.getByRole('button', { name: 'Fill payment' }).first().click();
    await page.getByRole('button', { name: 'Record payment' }).click();

    // Transfers left should drop from 5 to 4
    await expect(page.getByText('4 transfers remaining')).toBeVisible();

    // Return to Ribbon Counter and verify simplified ribbon count is now 4
    await openApp(page, '/', OWNER);
    await page.getByTestId('untangle-btn').click();
    await expect(page.locator('[data-testid^="ribbon-band-"]')).toHaveCount(4);
  });

  test('AC5: List view transfers match the ribbons exactly', async ({ page }) => {
    await openApp(page, '/', OWNER);

    // Switch to simplified lens (5 ribbons)
    await page.getByTestId('untangle-btn').click();
    const ribbonCount = await page.locator('[data-testid^="ribbon-band-"]').count();
    expect(ribbonCount).toBe(5);

    // Switch to List view
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.getByTestId('transfers-table')).toBeVisible();
    const rowCount = await page.getByTestId('transfers-table').locator('tbody tr').count();
    expect(rowCount).toBe(ribbonCount);
  });

  test('centrepiece supports lens switch, Today focus, and ?nowebgl', async ({ page }, info) => {
    const phone = info.project.name === 'phone';
    await openApp(page, '/?nowebgl=1', OWNER);
    await expect(page.getByTestId('ribbon-counter-stage')).toBeVisible();

    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Balances/ }).click();
    await expect(page.getByTestId('ribbon-count-badge')).toContainText('simplified transfers');

    if (phone) {
      await page.getByRole('button', { name: /^Today/ }).click();
    }
    await page.getByRole('button', { name: /Largest transfer/ }).click();
    await expect(page.getByTestId('ribbon-counter-stage')).toBeVisible();
  });
});
