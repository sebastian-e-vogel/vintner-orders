import { expect, test, type Page } from '@playwright/test';
import { customerId, wineIds } from './api';

// The tests save requests, so they run in order and count relative to the start.
test.describe.configure({ mode: 'serial' });

async function savedCount(page: Page) {
  await page.goto('/requests');
  const status = page.getByRole('status');
  await expect(status).toHaveText(/^\d+ requests?$/);
  const text = await status.innerText();
  return Number(text.split(' ')[0]);
}

// Types part of the seeded customer's name, then picks it from the keyboard.
async function pickCustomer(page: Page) {
  await page.getByRole('combobox', { name: 'Customer' }).fill('Taverna');
  await expect(page.getByRole('option').first()).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`customer=${customerId}`));
}

async function fillDraft(page: Page) {
  await page.goto('/');
  await pickCustomer(page);
  await page.getByLabel('Caller name').fill('Giulia Ferrante');
  await page.getByLabel('Caller phone').fill('+39 055 555 0101');
  await page.locator(`#quantity-${wineIds.inStock}`).fill('1');
}

test('the new order page shows the policy from the API', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: 'New order request' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Strict' })).toBeVisible();
});

test('finds the caller by typing, arrows and Enter, and restores it on reload', async ({
  page,
}) => {
  await page.goto('/');
  await pickCustomer(page);
  const combobox = page.getByRole('combobox', { name: 'Customer' });
  await expect(combobox).toHaveValue('Taverna Alba');
  await expect(
    page.getByRole('heading', { name: 'Last time', level: 2 }),
  ).toBeVisible();

  await page.reload();
  await expect(combobox).toHaveValue('Taverna Alba');
  await expect(
    page.getByRole('heading', { name: 'Last time', level: 2 }),
  ).toBeVisible();
});

test('asks for 3 characters and shows no suggestions before that', async ({
  page,
}) => {
  await page.goto('/');
  const combobox = page.getByRole('combobox', { name: 'Customer' });
  await combobox.fill('Ta');
  await expect(
    page.getByText(/Type at least 3 characters/).first(),
  ).toBeVisible();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await combobox.press('Escape');
  await expect(combobox).toHaveAttribute('aria-expanded', 'false');
});

test('an unknown customer in the URL shows no caller', async ({ page }) => {
  await page.goto('/?customer=not-a-customer');
  await expect(page.getByRole('combobox', { name: 'Customer' })).toHaveValue(
    '',
  );
  await expect(
    page.getByRole('heading', { name: 'Last time', level: 2 }),
  ).toHaveCount(0);
});

test('an empty draft cannot be reviewed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Review and save/ }).click();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('group', { name: /Before you can save, fix these/ }),
  ).toBeFocused();
});

test('saves a request from the keyboard and lists it', async ({ page }) => {
  const before = await savedCount(page);
  await fillDraft(page);

  await page.keyboard.press('ControlOrMeta+Enter');
  const dialog = page.getByRole('dialog', { name: 'Read back to the caller' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Enter');

  await expect(
    page.getByRole('dialog', { name: 'Request saved' }),
  ).toBeVisible();
  await page.reload();
  expect(await savedCount(page)).toBe(before + 1);
});

test('a double submit saves one request', async ({ page }) => {
  const before = await savedCount(page);
  await fillDraft(page);

  await page.getByRole('button', { name: /Review and save/ }).click();
  await page
    .getByRole('button', { name: 'Caller confirmed — save request' })
    .dblclick();

  await expect(
    page.getByRole('dialog', { name: 'Request saved' }),
  ).toBeVisible();
  expect(await savedCount(page)).toBe(before + 1);
});

test('searching wines keeps the draft, and the search survives a reload', async ({
  page,
}) => {
  await page.goto('/');
  const search = page.getByLabel('Search name or SKU');
  const panel = page.getByRole('complementary', { name: 'This request' });
  await page.locator(`#quantity-${wineIds.inStock}`).fill('4');
  await expect(panel).toContainText('Rosso del Colle');

  // Under 3 characters: a hint, and nothing is sent.
  await search.fill('ri');
  await expect(page.getByText('Type at least 3 characters')).toBeVisible();
  await expect(page).not.toHaveURL(/q=/);

  await search.fill('riesling');
  await expect(page).toHaveURL(/q=riesling/);
  await expect(search).toBeFocused();
  await expect(page.getByText('Showing 2 wines')).toBeVisible();
  await expect(page.locator(`#quantity-${wineIds.inStock}`)).toHaveCount(0);
  await expect(panel).toContainText('Rosso del Colle');

  // The first quantity is one Tab past the producer select.
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Show')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page
      .getByRole('textbox', { name: /Quantity for Fjordhaug Vinhus/ })
      .first(),
  ).toBeFocused();

  await page.reload();
  await expect(search).toHaveValue('riesling');
  await expect(page.getByText('Showing 2 wines')).toBeVisible();

  await search.fill('zzzzz');
  await expect(page.getByText(/No wines match/)).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toHaveValue('');
  await expect(page).not.toHaveURL(/q=/);
});

test('filtering wines by producer keeps the draft, and the filter survives a reload', async ({
  page,
}) => {
  await page.goto('/');
  const show = page.getByLabel('Show');
  const panel = page.getByRole('complementary', { name: 'This request' });
  await page.locator(`#quantity-${wineIds.inStock}`).fill('4');
  await expect(panel).toContainText('Rosso del Colle');

  await show.selectOption('Fjordhaug Vinhus');
  await expect(page).toHaveURL(/producer=Fjordhaug\+Vinhus/);
  await expect(page.getByRole('heading', { level: 3 })).toHaveText([
    'Fjordhaug Vinhus',
  ]);
  await expect(page.locator(`#quantity-${wineIds.inStock}`)).toHaveCount(0);
  await expect(panel).toContainText('Rosso del Colle');

  await page.reload();
  await expect(show).toHaveValue('Fjordhaug Vinhus');
  await expect(page.getByRole('heading', { level: 3 })).toHaveText([
    'Fjordhaug Vinhus',
  ]);

  await show.selectOption('');
  await expect(page).not.toHaveURL(/producer=/);
  await expect(page.locator(`#quantity-${wineIds.inStock}`)).toBeVisible();

  await page.goto('/?producer=Nobody');
  await expect(page.getByText(/No wines match/)).toBeVisible();
  await expect(show).toHaveValue('Nobody');
});

test('a recent wine that is off the page opens through ?sku= and takes focus', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator(`#quantity-${wineIds.inStock}`)).toBeVisible();
  await page.getByLabel('Search name or SKU').fill('riesling');
  await expect(page).toHaveURL(/q=riesling/);
  await expect(page.locator(`#quantity-${wineIds.inStock}`)).toHaveCount(0);

  await page
    .getByRole('region', { name: 'Your recent wines' })
    .getByRole('button', { name: /Rosso del Colle/ })
    .first()
    .click();
  await expect(page).toHaveURL(/sku=/);
  await expect(page).not.toHaveURL(/q=/);
  await expect(page.locator(`#quantity-${wineIds.inStock}`)).toBeFocused();

  await page.getByRole('button', { name: 'Show all wines' }).click();
  await expect(page).not.toHaveURL(/sku=/);
  await expect(page.locator(`#quantity-${wineIds.inStock}`)).toBeVisible();
});
