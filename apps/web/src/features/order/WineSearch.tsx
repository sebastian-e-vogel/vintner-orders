import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { minSearchLength } from './searchQuery';

type WineSearchProps = {
  text: string;
  onChange: (text: string) => void;
};

export function WineSearch({ text, onChange }: WineSearchProps) {
  const isTooShort =
    text.trim().length > 0 && text.trim().length < minSearchLength;
  return (
    <Field
      id="wine-search"
      label="Search name or SKU"
      help={
        isTooShort
          ? `Type at least ${minSearchLength} characters to search.`
          : undefined
      }
    >
      {(controlProps) => (
        <Input
          {...controlProps}
          type="search"
          autoComplete="off"
          value={text}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}
