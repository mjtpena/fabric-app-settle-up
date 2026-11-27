import { test } from '@playwright/test';
import { openApp } from '@x10/shared/e2e';

const OWNER = 'Clara Vance';

test.describe('Settle Up redesign screenshots', () => {
  test('capture 6 high-signal screenshots', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS, 'Set SCREENSHOTS=1 to capture screenshots');
    const phone = info.project.name === 'phone';
    await page.emulateMedia({ reducedMotion: 'reduce' });

    if (!phone) {
      // 1. desktop-light-stage.png (simplified hero view)
      await page.emulateMedia({ colorScheme: 'light' });
      await openApp(page, '/', OWNER);
      await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
      await page.getByTestId('untangle-btn').click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: 'docs/redesign/desktop-light-stage.png' });

      // 2. desktop-dark-stage.png
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.waitForTimeout(400);
      await page.screenshot({ path: 'docs/redesign/desktop-dark-stage.png' });

      // 3. desktop-lens.png (raw debts 11 ribbons in light theme)
      await page.emulateMedia({ colorScheme: 'light' });
      await page.getByTestId('untangle-btn').click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: 'docs/redesign/desktop-lens.png' });

      // 4. desktop-tool.png (Receipt Spike tool)
      await page.goto(`/?as=${encodeURIComponent(OWNER)}#/spike`);
      await page.waitForTimeout(500);
      await page.screenshot({ path: 'docs/redesign/desktop-tool.png', fullPage: true });
    } else {
      // 5. phone-light-stage.png
      await page.emulateMedia({ colorScheme: 'light' });
      await openApp(page, '/', OWNER);
      await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
      await page.getByTestId('untangle-btn').click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: 'docs/redesign/phone-light-stage.png' });

      // 6. phone-dark-stage.png
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.waitForTimeout(400);
      await page.screenshot({ path: 'docs/redesign/phone-dark-stage.png' });
    }
  });
});
