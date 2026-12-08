import { useState } from 'react';
import { useDebouncedCallback } from './useDebouncedCallback';

const debounceMs = 300;

// Keeps the typed text and calls `onSearch` with the trimmed text once typing stops.
export function useWineSearch(
  query: string,
  onSearch: (query: string) => void,
) {
  const [text, setText] = useState(query);
  const debounced = useDebouncedCallback(onSearch, debounceMs);

  function change(next: string) {
    setText(next);
    debounced.run(next.trim());
  }

  function clear() {
    debounced.cancel();
    setText('');
    onSearch('');
  }

  // Sets the text without searching, and drops a pending search.
  function set(next: string) {
    debounced.cancel();
    setText(next);
  }

  return { text, change, clear, set };
}
