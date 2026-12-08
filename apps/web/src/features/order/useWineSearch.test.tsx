import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWineSearch } from './useWineSearch';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useWineSearch', () => {
  it('searches the trimmed text once typing stops', () => {
    const onSearch = vi.fn();
    const { result } = renderHook(() => useWineSearch('', onSearch));
    act(() => result.current.change(' pinot '));
    expect(result.current.text).toBe(' pinot ');
    act(() => vi.advanceTimersByTime(300));
    expect(onSearch).toHaveBeenCalledExactlyOnceWith('pinot');
  });

  it('set shows the text without searching, and drops a pending search', () => {
    const onSearch = vi.fn();
    const { result } = renderHook(() => useWineSearch('', onSearch));
    act(() => result.current.change('pin'));
    act(() => result.current.set('CM-0412'));
    act(() => vi.advanceTimersByTime(300));
    expect(result.current.text).toBe('CM-0412');
    expect(onSearch).not.toHaveBeenCalled();
  });
});
