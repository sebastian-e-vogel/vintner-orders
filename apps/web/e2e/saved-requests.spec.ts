import { expect, test, type Page } from '@playwright/test';
import { authFile } from './users';
import { ensureSavedRequests, saveRequest, setPolicy, wineIds } from './api';

test.describe.configure({ mode: 'serial' });

async function savedCount(page: Page) {
  await page.goto('/requests');
  const status = page.getByRole('status');
  await expect(status).toHaveText(/^\d+ requests?$/);
  return Number((await status.innerText()).split(' ')[0]);
}

test.describe('with two more saved requests', () => {
  let before = 0;

  test.beforeAll(async ({ browser, request }) => {
    // browser.newPage() ignores the project's storage state.
    const page = await browser.newPage({ storageState: authFile('rep') });
    try {
      before = await savedCount(page);
    } finally {
      await page.close();
    }
    try {
      await saveRequest(request, wineIds.inStock, 2);
      await setPolicy(request, 'flexible');
      await saveRequest(request, wineIds.outOfStock, 3);
    } finally {
      await setPolicy(request, 'strict');
    }
  });

  test('lists them newest first and counts them', async ({ page }) => {
    expect(await savedCount(page)).toBe(before + 2);

    // The two newest cards are the ones this spec just saved.
    const cards = page.getByRole('article');
    await expect(cards.first()).toContainText('Flexible policy');
    await expect(cards.first()).toContainText('1 short at save');
    await expect(cards.nth(1)).toContainText('Strict policy');
    await expect(cards.nth(1)).not.toContainText('short at save');
  });

  // Only an admin can reach the policy dialog. The count is global, so it matches `before`.
  test.describe('as admin', () => {
    test.use({ storageState: authFile('admin') });

    test('the policy dialog mentions the saved requests', async ({ page }) => {
      const count = before + 2;
      await page.goto('/settings');
      await page.getByRole('radio', { name: /Flexible/ }).check();
      await page.getByRole('button', { name: 'Change to Flexible…' }).click();

      await expect(page.getByRole('dialog')).toContainText(
        `The ${count} requests already saved keep the policy they were saved under.`,
      );
      await page.getByRole('button', { name: 'Cancel' }).click();
    });
  });
});

test.describe('paging', () => {
  test.beforeAll(async ({ request }) => {
    await ensureSavedRequests(request, 25);
  });

  test('Next 20 leads to older requests and survives a refresh', async ({
    page,
  }) => {
    await page.goto('/requests');
    const cards = page.getByRole('article');
    await expect(cards).toHaveCount(20);
    await expect(page.getByRole('link', { name: 'Back to first' })).toHaveCount(
      0,
    );
    const newest = await cards.first().textContent();

    await page.getByRole('link', { name: 'Next 20' }).click();
    await expect(page).toHaveURL(/\/requests\?cursor=[0-9a-f-]{36}$/);
    await expect(cards.first()).toBeVisible();
    const older = await cards.first().textContent();
    expect(older).not.toBe(newest);

    await page.reload();
    await expect.poll(() => cards.first().textContent()).toBe(older);

    await page.getByRole('link', { name: 'Back to first' }).click();
    await expect(page).toHaveURL(/\/requests$/);
    // Other specs may save requests meanwhile, so check the page, not the card.
    await expect(cards).toHaveCount(20);
    await expect(page.getByRole('link', { name: 'Next 20' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to first' })).toHaveCount(
      0,
    );
  });

  for (const cursor of ['not-a-uuid', 'c1000000-0000-4000-8000-0000000000ff']) {
    test(`a bad cursor (${cursor}) shows a recoverable message`, async ({
      page,
    }) => {
      await page.goto(`/requests?cursor=${cursor}`);
      await expect(
        page
          .getByRole('alert')
          .filter({ hasText: 'This page is not available' }),
      ).toBeVisible();
      await page.getByRole('link', { name: 'Back to first' }).click();
      await expect(page.getByRole('article').first()).toBeVisible();
    });
  }
});
