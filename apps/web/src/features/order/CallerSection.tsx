import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { CustomerCombobox } from './CustomerCombobox';
import { UsualContact } from './UsualContact';
import type { CallerErrors } from './callerValidation';
import type { Customer } from '@vintner/contracts';

type CallerSectionProps = {
  customer: Customer | null;
  name: string;
  phone: string;
  errors: CallerErrors;
  customerRef?: React.Ref<HTMLInputElement>;
  nameRef?: React.Ref<HTMLInputElement>;
  phoneRef?: React.Ref<HTMLInputElement>;
  onCustomerChange: (customer: Customer) => void;
  onNameChange: (name: string) => void;
  onPhoneChange: (phone: string) => void;
};

export function CallerSection({
  customer,
  name,
  phone,
  errors,
  customerRef,
  nameRef,
  phoneRef,
  onCustomerChange,
  onNameChange,
  onPhoneChange,
}: CallerSectionProps) {
  return (
    <section
      aria-labelledby="caller-heading"
      className="mt-6 flex flex-col gap-5 rounded-md border border-border bg-surface p-6"
    >
      <h2
        id="caller-heading"
        className="flex items-center gap-3 text-lg font-medium"
      >
        <span
          aria-hidden="true"
          className="grid size-6 place-items-center rounded-full bg-primary text-sm text-primary-foreground"
        >
          1
        </span>
        Who&apos;s calling?
      </h2>
      <div className="grid gap-4 md:grid-cols-3">
        <Field
          id="caller-customer"
          label="Customer"
          help="Type at least 3 letters of the customer or contact name."
          error={errors.customer}
        >
          {(controlProps) => (
            <CustomerCombobox
              {...controlProps}
              selected={customer}
              inputRef={customerRef}
              onSelect={onCustomerChange}
            />
          )}
        </Field>
        <Field id="caller-name" label="Caller name" error={errors.name}>
          {(controlProps) => (
            <Input
              {...controlProps}
              ref={nameRef}
              type="text"
              value={name}
              onChange={(event) => onNameChange(event.target.value)}
            />
          )}
        </Field>
        <Field
          id="caller-phone"
          label="Caller phone"
          help="Digits, spaces and hyphens, with an optional + at the start. At least 7 digits."
          error={errors.phone}
        >
          {(controlProps) => (
            <Input
              {...controlProps}
              ref={phoneRef}
              type="tel"
              value={phone}
              onChange={(event) => onPhoneChange(event.target.value)}
            />
          )}
        </Field>
      </div>
      {customer && (
        <UsualContact
          name={customer.contactName}
          phone={customer.phone}
          isInUse={name === customer.contactName && phone === customer.phone}
          onUse={() => {
            onNameChange(customer.contactName);
            onPhoneChange(customer.phone);
          }}
        />
      )}
    </section>
  );
}
