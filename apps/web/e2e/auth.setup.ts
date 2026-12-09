import { expect, test } from '@playwright/test';
import { authFile, seedPassword, users, type Role } from './users';

// One real sign-in per role (the API allows 5 per minute per email). Specs reuse the saved cookies.
for (const role of Object.keys(users) as Role[]) {
  test(`sign in as ${role}`, async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(users[role].email);
    await page.getByLabel('Password').fill(seedPassword());
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL('/');
    await page.context().storageState({ path: authFile(role) });
  });
}
