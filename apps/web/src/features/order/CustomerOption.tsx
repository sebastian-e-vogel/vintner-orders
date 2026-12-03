import type { Customer } from '@vintner/contracts';

type CustomerOptionProps = {
  id: string;
  customer: Customer;
  isActive: boolean;
  onPick: () => void;
};

export function CustomerOption({
  id,
  customer,
  isActive,
  onPick,
}: CustomerOptionProps) {
  return (
    // Keyboard use goes through the input (aria-activedescendant), so the option takes no focus.
    <li
      id={id}
      role="option"
      aria-selected={isActive}
      className="cursor-pointer px-3 py-2 aria-selected:bg-primary aria-selected:text-primary-foreground"
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
    >
      <span className="block font-medium">{customer.name}</span>
      <span className="block text-sm">
        {customer.contactName} · {customer.email}
      </span>
    </li>
  );
}
