import { useRef } from 'react';
import { Select } from 'radix-ui';
import { Icon } from './Icon';

interface Option {
  value: string;
  label: string;
}
interface PickerProps {
  label: string;
  /** Empty: nothing chosen, the button shows the label. */
  value: string;
  groups: { label?: string; options: Option[] }[];
  onPick: (value: string) => void;
}

export function Picker({ label, value, groups, onPick }: PickerProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  /** The list closes by hand, not by key: the focus that comes back to the button must not show its ring. */
  const byHand = (hand: boolean) => trigger.current?.toggleAttribute('data-by-hand', hand);
  const chosen = groups.flatMap(group => group.options).find(option => option.value === value);
  return (
    <Select.Root value={value} onValueChange={onPick}>
      <Select.Trigger
        ref={trigger}
        className="button picker"
        aria-label={chosen ? `${label} ${chosen.label}` : label}
        onBlur={() => trigger.current?.dataset.state === 'closed' && byHand(false)}
        onKeyDown={() => byHand(false)}
      >
        <span>
          <Select.Value placeholder={label} />
        </span>
        <Icon name="up" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="picker-list"
          position="popper"
          side="top"
          sideOffset={6}
          collisionPadding={12}
          onPointerDownOutside={() => byHand(true)}
          onPointerUpCapture={() => byHand(true)}
          onKeyDownCapture={() => byHand(false)}
        >
          <Select.Viewport>
            {groups.map(group => (
              <Select.Group key={group.label ?? ''}>
                {group.label && <Select.Label>{group.label}</Select.Label>}
                {group.options.map(option => (
                  <Select.Item key={option.value} value={option.value}>
                    <Select.ItemText>{option.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Group>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
