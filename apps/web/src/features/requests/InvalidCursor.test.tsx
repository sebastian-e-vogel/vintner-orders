import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { InvalidCursor } from './InvalidCursor';

describe('InvalidCursor', () => {
  it('explains the problem and links back to the first page', () => {
    render(<InvalidCursor />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This page is not available',
    );
    expect(screen.getByRole('link', { name: 'Back to first' })).toHaveAttribute(
      'href',
      '/requests',
    );
  });
});
