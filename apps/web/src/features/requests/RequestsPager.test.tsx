import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RequestsPager } from './RequestsPager';

const cursor = '8f14e45f-ceea-467a-9575-1d3c1f1e6a11';

describe('RequestsPager', () => {
  it('renders nothing on a single first page', () => {
    const { container } = render(
      <RequestsPager nextCursor={null} hasCursor={false} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('links to the next page through the URL on the first page', () => {
    render(<RequestsPager nextCursor={cursor} hasCursor={false} />);
    expect(screen.getByRole('link', { name: 'Next 20' })).toHaveAttribute(
      'href',
      `/requests?cursor=${cursor}`,
    );
    expect(
      screen.queryByRole('link', { name: 'Back to first' }),
    ).not.toBeInTheDocument();
  });

  it('offers only Back to first on the last page', () => {
    render(<RequestsPager nextCursor={null} hasCursor />);
    expect(screen.getByRole('link', { name: 'Back to first' })).toHaveAttribute(
      'href',
      '/requests',
    );
    expect(
      screen.queryByRole('link', { name: 'Next 20' }),
    ).not.toBeInTheDocument();
  });

  it('offers both in the middle', () => {
    render(<RequestsPager nextCursor={cursor} hasCursor />);
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });
});
