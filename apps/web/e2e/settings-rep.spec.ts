import { expect, test } from '@playwright/test';
import { authFile } from './users';

test.use({ storageState: authFile('rep') });

test('a rep sees the policy read-only', async ({ page }) => {
  await page.goto('/settings');

  await expect(page.getByText('Current policy:')).toBeVisible();
  await expect(page.getByText(/^Since /)).toBeVisible();
  await expect(
    page.getByText(
      'Only admins can change the inventory policy. Ask an admin if it needs to change.',
    ),
  ).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /Change to|in use/ }),
  ).toHaveCount(0);
});
