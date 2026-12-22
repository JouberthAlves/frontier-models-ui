import { ToggleGroup } from 'radix-ui';

interface TogglesProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string; lang?: string }[];
  onPick: (value: T) => void;
  className?: string;
}

/** One choice always on, out of a few: languages, lap sections, bodies and prompts. */
export function Toggles<T extends string>({ label, value, options, onPick, className = '' }: TogglesProps<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      role="radiogroup"
      className={`toggles ${className}`}
      aria-label={label}
      value={value}
      onValueChange={next => next && onPick(next as T)}
    >
      {options.map(option => (
        <ToggleGroup.Item key={option.value} value={option.value} lang={option.lang}>
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
