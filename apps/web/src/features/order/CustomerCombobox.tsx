'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/Input';
import type { Customer } from '@vintner/contracts';
import { CustomerOption } from './CustomerOption';
import {
  minQueryLength,
  useCustomerSearch,
  type CustomerSearch,
} from './useCustomerSearch';

type CustomerComboboxProps = {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
  selected: Customer | null;
  inputRef?: React.Ref<HTMLInputElement>;
  onSelect: (customer: Customer) => void;
};

function messageFor(
  status: CustomerSearch['status'],
  count: number,
  typed: boolean,
) {
  if (status === 'idle') {
    return typed ? `Type at least ${minQueryLength} characters to search.` : '';
  }
  if (status === 'loading') return 'Searching…';
  if (status === 'error')
    return 'Could not search customers. Keep typing to try again.';
  return count === 0 ? 'No customers match.' : '';
}

// WAI-ARIA combobox with a listbox popup. The input shows the chosen customer's
// name until the rep types; typing never changes the choice, only picking does.
export function CustomerCombobox({
  id,
  selected,
  inputRef,
  onSelect,
  ...fieldProps
}: CustomerComboboxProps) {
  // null: show the chosen customer's name.
  const [typed, setTyped] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const query = (typed ?? '').trim();
  const { status, customers } = useCustomerSearch(query);

  const listboxId = `${id}-listbox`;
  const optionId = (index: number) => `${id}-option-${index}`;
  const isExpanded = isOpen && customers.length > 0;
  const message = messageFor(status, customers.length, query !== '');

  function close() {
    setIsOpen(false);
    setActiveIndex(-1);
  }

  function pick(customer: Customer) {
    onSelect(customer);
    setTyped(null);
    close();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isExpanded) {
        if (customers.length > 0) setIsOpen(true);
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((index) =>
        Math.min(Math.max(index + step, 0), customers.length - 1),
      );
    } else if (event.key === 'Enter' && isExpanded && activeIndex >= 0) {
      event.preventDefault();
      pick(customers[activeIndex]);
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      close();
    }
  }

  return (
    <div className="relative">
      <Input
        {...fieldProps}
        id={id}
        ref={inputRef}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={isExpanded}
        aria-controls={isExpanded ? listboxId : undefined}
        aria-activedescendant={
          isExpanded && activeIndex >= 0 ? optionId(activeIndex) : undefined
        }
        className="w-full"
        value={typed ?? selected?.name ?? ''}
        onChange={(event) => {
          setTyped(event.target.value);
          setIsOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          setTyped(null);
          close();
        }}
      />
      {isOpen && (isExpanded || message) && (
        <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border border-border bg-surface shadow-md">
          {isExpanded ? (
            <ul id={listboxId} role="listbox" aria-label="Customers">
              {customers.map((customer, index) => (
                <CustomerOption
                  key={customer.id}
                  id={optionId(index)}
                  customer={customer}
                  isActive={index === activeIndex}
                  onPick={() => pick(customer)}
                />
              ))}
            </ul>
          ) : (
            <p aria-hidden="true" className="px-3 py-2 text-sm text-muted">
              {message}
            </p>
          )}
        </div>
      )}
      <p role="status" className="sr-only">
        {isOpen
          ? message ||
            (customers.length > 0 ? `${customers.length} customers found.` : '')
          : ''}
      </p>
    </div>
  );
}
