import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { SkuNote } from './SkuNote';

it('shows the SKU and clears it with Show all wines', async () => {
  const onShowAll = vi.fn();
  render(<SkuNote sku="CM-0412" found onShowAll={onShowAll} />);
  expect(screen.getByText('Showing CM-0412')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Show all wines' }));
  expect(onShowAll).toHaveBeenCalledOnce();
});

it('says no wine has the SKU, and still offers Show all wines', () => {
  render(<SkuNote sku="NOPE" found={false} onShowAll={() => {}} />);
  expect(screen.getByText('No wine with SKU NOPE.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Show all wines' })).toBeVisible();
});
