import { describe, expect, it } from 'vitest';
import { urlWith } from './urlParams';

describe('urlWith', () => {
  it('sets a param and keeps the others', () => {
    expect(urlWith(new URLSearchParams('customer=c1'), { q: 'pinot' })).toBe(
      '/?customer=c1&q=pinot',
    );
  });

  it('replaces a param', () => {
    expect(
      urlWith(new URLSearchParams('q=old&customer=c1'), { q: 'new' }),
    ).toBe('/?q=new&customer=c1');
  });

  it('removes a param with null, and returns / when none are left', () => {
    expect(urlWith(new URLSearchParams('q=old&customer=c1'), { q: null })).toBe(
      '/?customer=c1',
    );
    expect(urlWith(new URLSearchParams('q=old'), { q: null })).toBe('/');
  });
});
