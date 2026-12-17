import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const fx = (n: string) => `tests/e2e/fixtures/${n}`;
const shots = 'tests/e2e/screens';
mkdirSync(shots, { recursive: true });

async function openGallery(page: Page, file: string) {
  await page.locator('input[type=file]:not([capture])').first().setInputFiles(fx(file));
}

async function tapStage(page: Page, rx: number, ry: number) {
  const stage = page.locator('.stage');
  const box = (await stage.boundingBox())!;
  await stage.click({ position: { x: box.width * rx, y: box.height * ry } });
}

test('flat flow: three known swatches match combination 121 at 100', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Wada Scanner' })).toBeVisible();
  await page.screenshot({ path: `${shots}/01-home-fallback.png` });
  await page.getByRole('button', { name: 'Flat' }).click();
  await openGallery(page, 'flat.png');
  await expect(page.getByRole('heading', { name: 'Tap each garment' })).toBeVisible();
  for (const rx of [250 / 1200, 600 / 1200, 950 / 1200]) await tapStage(page, rx, 0.5);
  await expect(page.locator('.pin')).toHaveCount(3);
  await expect(page.getByText('Brown', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Top', exact: true }).first().click();
  await page.screenshot({ path: `${shots}/02-sample.png`, fullPage: true });
  await page.getByRole('button', { name: 'Match' }).click();
  await expect(page.locator('.score .num')).toHaveText('100');
  await expect(page.locator('.score .word')).toHaveText('Harmonious');
  await expect(page.locator('.plate.large .no')).toHaveText('No. 121');
  await page.screenshot({ path: `${shots}/03-result.png`, fullPage: true });
});

test('missing colour, wardrobe suggestion and neutrals', async ({ page }) => {
  await page.goto('/');
  // Add an Ochraceous Salmon shirt to the wardrobe.
  await page.getByRole('button', { name: 'Wardrobe' }).click();
  await page.locator('input[type=file]').first().setInputFiles(fx('salmon.png'));
  await expect(page.getByRole('heading', { name: 'New piece' })).toBeVisible();
  await page.getByRole('button', { name: 'Top', exact: true }).click();
  await page.locator('#piece-name').fill('Salmon shirt');
  await page.screenshot({ path: `${shots}/04-piece-editor.png`, fullPage: true });
  await page.getByRole('button', { name: 'Add to wardrobe' }).click();
  await expect(page.getByRole('heading', { name: /Tops/ })).toBeVisible();
  await page.screenshot({ path: `${shots}/05-wardrobe.png`, fullPage: true });
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  // Strict, so near matches (Brown vs Cinnamon Rufous) don't complete a different combination.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Strict' }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();

  // Brown + black + Lincoln Green: the black pin is neutral, Ochraceous Salmon is missing.
  await openGallery(page, 'flat-missing.png');
  for (const rx of [250 / 1200, 600 / 1200, 950 / 1200]) await tapStage(page, rx, 0.5);
  await expect(page.getByRole('button', { name: /^Neutral/, pressed: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Match' }).click();
  await expect(page.locator('.score .num')).toHaveText('67');
  await expect(page.locator('.score .word')).toHaveText('Close');
  await expect(page.locator('.plate.large .no')).toHaveText('No. 121');
  const missing = page.locator('.card', { hasText: 'Missing colour' });
  await expect(missing.getByText('Ochraceous Salmon')).toBeVisible();
  await expect(missing.getByRole('button', { name: /Top, Salmon shirt/ })).toBeVisible();
  await page.screenshot({ path: `${shots}/06-result-missing.png`, fullPage: true });
  // Combination detail lists the shirt under Ochraceous Salmon.
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Browse the book' }).click();
  await page.locator('#browse-search').fill('121');
  await page.getByRole('button', { name: /Combination 121/ }).click();
  await expect(page.getByRole('heading', { name: 'No. 121' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Top, ΔE/ })).toBeVisible();
  await page.screenshot({ path: `${shots}/07-combo.png`, fullPage: true });
});

test('piece flow by photo opens the colour page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Piece' }).click();
  await openGallery(page, 'green.png');
  await expect(page.getByRole('heading', { name: 'Tap the garment' })).toBeVisible();
  await page.getByRole('button', { name: 'Find matches' }).click();
  await expect(page.getByRole('heading', { name: 'Lincoln Green', exact: true })).toBeVisible();
  await page.screenshot({ path: `${shots}/08-colour.png`, fullPage: true });
});

test('browse filters and search', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Browse the book' }).click();
  await expect(page.getByText('348 shown')).toBeVisible();
  await page.getByRole('button', { name: '4 colours' }).click();
  await expect(page.getByText('108 shown')).toBeVisible();
  await page.screenshot({ path: `${shots}/09-browse.png` });
  await page.getByRole('button', { name: '159 colours' }).click();
  await page.locator('#browse-search').fill('lilac');
  await expect(page.locator('.grid3 .plate').first()).toContainText('Lilac');
});

test('backup: export, then import into a fresh browser', async ({ page, browser }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Wardrobe' }).click();
  await page.locator('input[type=file]').first().setInputFiles(fx('green.png'));
  await page.getByRole('button', { name: 'Bottom', exact: true }).click();
  await page.getByRole('button', { name: 'Add to wardrobe' }).click();
  await expect(page.getByRole('heading', { name: /Bottoms/ })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.screenshot({ path: `${shots}/10-settings.png`, fullPage: true });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^wada-wardrobe-\d{4}-\d{2}-\d{2}\.json$/);
  const file = await download.path();

  const fresh = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await fresh.newPage();
  await p2.goto('/');
  await p2.getByRole('button', { name: 'Menu' }).click();
  await p2.getByRole('button', { name: 'Settings' }).click();
  await expect(p2.getByText('0 pieces in your wardrobe.')).toBeVisible();
  await p2.locator('input[type=file][accept*="json"]').setInputFiles(file!);
  await p2.getByRole('button', { name: 'Merge' }).click();
  await expect(p2.getByText('1 piece in your wardrobe.')).toBeVisible();
  await fresh.close();
});

test('works offline after the first load', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Wada Scanner' })).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Browse the book' }).click();
  await expect(page.getByText('348 shown')).toBeVisible();
  await context.setOffline(false);
});
