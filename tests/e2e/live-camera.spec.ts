import { expect, test } from '@playwright/test';

// Chrome's fake camera plays a solid Lincoln Green clip (tests/e2e/fixtures/green.y4m).
test('piece mode live chip names the colour in view', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Piece' }).click();
  const chip = page.locator('.livechip');
  await expect(chip).toBeVisible({ timeout: 15_000 });
  await expect(chip).toContainText('Lincoln Green');

  // At least 8 colour reads a second (brief: performance targets).
  const reads = () => chip.getAttribute('data-reads').then(Number);
  const r0 = await reads();
  await page.waitForTimeout(2000);
  const perSecond = ((await reads()) - r0) / 2;
  console.log(`live colour reads per second: ${perSecond}`);
  expect(perSecond).toBeGreaterThanOrEqual(8);
  await page.screenshot({ path: 'tests/e2e/screens/11-live-piece.png' });

  await page.getByRole('button', { name: 'Capture colour' }).click();
  await expect(page.getByRole('heading', { name: 'Lincoln Green', exact: true })).toBeVisible();
});

test('mirror mode live capture opens the sample screen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Mirror' }).click();
  await expect(page.locator('video')).toBeVisible();
  await page.waitForFunction(() => (document.querySelector('video') as HTMLVideoElement)?.readyState >= 2);
  await page.getByRole('button', { name: 'Take photo' }).click();
  await expect(page.getByRole('heading', { name: 'Tap each garment' })).toBeVisible();
});
