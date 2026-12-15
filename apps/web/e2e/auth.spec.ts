import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { customerId } from './api';
import { authFile, seedPassword, users } from './users';

const signedOut = { cookies: [], origins: [] };

// Sign-in is throttled to 5 per minute per email. The unhappy paths use emails that
// exist in no seed and no other spec, so they never spend attempts on the real users.
async function submitSignIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

// A cookie the API does not know, as after an expired session.
async function useStaleSession(context: BrowserContext) {
  await context.addCookies([
    {
      name: '__Host-sid',
      value: 'stale-token',
      domain: 'localhost',
      path: '/',
      secure: true,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
}

test.describe('signed in', () => {
  test('shows the name and role of the sales rep', async ({ page }) => {
    await page.goto('/');
    const header = page.getByRole('banner');
    await expect(header).toContainText(users.rep.name);
    await expect(header).toContainText(`(${users.rep.roleLabel})`);
  });

  test('opening the login page while signed in ends on the home page', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(page).toHaveURL('/');
    await expect(
      page.getByRole('heading', { name: 'New order request' }),
    ).toBeVisible();
  });

  test.describe('as admin', () => {
    test.use({ storageState: authFile('admin') });

    test('shows the name and role of the admin', async ({ page }) => {
      await page.goto('/');
      const header = page.getByRole('banner');
      await expect(header).toContainText(users.admin.name);
      await expect(header).toContainText(`(${users.admin.roleLabel})`);
    });
  });

  test('a refresh in the middle of a draft keeps the session and the caller', async ({
    page,
  }) => {
    await page.goto(`/?customer=${customerId}`);
    await expect(page.getByRole('combobox', { name: 'Customer' })).toHaveValue(
      'Taverna Alba',
    );
    await page.getByLabel('Caller name').fill('Giulia Ferrante');

    await page.reload();

    await expect(page).toHaveURL(new RegExp(`customer=${customerId}`));
    await expect(page.getByRole('combobox', { name: 'Customer' })).toHaveValue(
      'Taverna Alba',
    );
    await expect(page.getByRole('banner')).toContainText(users.rep.name);
  });

  test('an expired session during the customer search ends on the login page', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    const combobox = page.getByRole('combobox', { name: 'Customer' });
    // A first search that works proves the page is interactive.
    await combobox.fill('Taverna');
    await expect(page.getByRole('option').first()).toBeVisible();
    // Same cookie name, domain and path, so this replaces the saved session. The proxy
    // lets it through and the API answers 401, which withSession turns into 401 JSON.
    await useStaleSession(context);
    const search = page.waitForResponse('**/api/customers?q=*');
    await combobox.fill('Taverna Alba');
    expect((await search).status()).toBe(401);
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('signed out', () => {
  test.use({ storageState: signedOut });

  for (const path of ['/', '/requests', '/settings']) {
    test(`${path} redirects to the login page without a cookie`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(
        page.getByRole('heading', { name: 'Vintner Orders' }),
      ).toBeVisible();
    });
  }

  test('a stale cookie ends on /login and /login does not loop', async ({
    page,
    context,
  }) => {
    await useStaleSession(context);
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);

    await page.goto('/login');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  test('signing in from /login with a stale cookie works', async ({
    page,
    context,
  }) => {
    await useStaleSession(context);
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();

    // Admin, like the sign-out test: a new sign-in can end the user's other sessions.
    await submitSignIn(page, users.admin.email, seedPassword());
    await expect(page).toHaveURL('/');
    await expect(
      page.getByRole('heading', { name: 'New order request' }),
    ).toBeVisible();
  });

  test('a wrong password shows the message and keeps the email', async ({
    page,
  }) => {
    await page.goto('/login');
    await submitSignIn(page, 'wrong-password@vintner.example', 'nope');
    await expect(page.locator('form').getByRole('alert')).toHaveText(
      'Email or password is incorrect.',
    );
    await expect(page.getByLabel('Email')).toHaveValue(
      'wrong-password@vintner.example',
    );
    await expect(page).toHaveURL(/\/login$/);
  });

  test('the sixth attempt within a minute shows the too-many-attempts message', async ({
    page,
  }) => {
    await page.goto('/login');
    const alert = page.locator('form').getByRole('alert');
    for (let attempt = 1; attempt <= 5; attempt++) {
      await submitSignIn(page, 'throttle@vintner.example', 'nope');
      await expect(alert).toHaveText('Email or password is incorrect.');
      // The form resets the password after each answer; wait for it before the next try.
      await expect(page.getByLabel('Password')).toHaveValue('');
    }
    await submitSignIn(page, 'throttle@vintner.example', 'nope');
    await expect(alert).toHaveText(
      'Too many attempts. Wait a minute and try again.',
    );
  });

  test('a repeated submit sends one request', async ({ page }) => {
    let posts = 0;
    await page.route('**/login', async (route) => {
      if (route.request().method() === 'POST') {
        posts++;
        // Keeps the first one pending so the repeat arrives while it is in flight.
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      await route.continue();
    });
    await page.goto('/login');
    await page.getByLabel('Email').fill('double-submit@vintner.example');
    await page.getByLabel('Password').fill('nope');
    const button = page.getByRole('button', { name: /Sign/ });
    await button.dblclick();
    await page.keyboard.press('Enter');

    await expect(page.locator('form').getByRole('alert')).toHaveText(
      'Email or password is incorrect.',
    );
    expect(posts).toBe(1);
  });

  test('sign-out clears the cookie and the back button shows no protected data', async ({
    page,
    context,
  }) => {
    await page.goto('/login');
    // Signed out, so this sign-in gets its own session and sign-out ends only that one.
    // Admin, not rep, so the rep session the other specs share is never involved.
    await submitSignIn(page, users.admin.email, seedPassword());
    await expect(page).toHaveURL('/');
    await expect(
      page.getByRole('heading', { name: 'New order request' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(
      (await context.cookies()).find((c) => c.name === '__Host-sid'),
    ).toBeUndefined();

    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole('heading', { name: 'New order request' }),
    ).toHaveCount(0);
  });
});
