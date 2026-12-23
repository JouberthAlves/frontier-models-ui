import type { KeyboardEvent, ReactNode } from 'react';
import { useTag } from '../useTag';

interface NamesProps<T extends string | number> {
  label: string;
  items: { id: T; name: ReactNode }[];
  chosen: T | null;
  choose: (id: T) => void;
  className?: string;
}

/** Words to choose from, straight on the table, with the cream tag behind the chosen one. The arrow keys walk through
 *  them. */
export function Names<T extends string | number>({ label, items, chosen, choose, className = '' }: NamesProps<T>) {
  const { list, tag } = useTag<HTMLUListElement>(chosen);
  const walk = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step || !document.activeElement?.matches('[data-item]')) return;
    const buttons = [...(list.current?.querySelectorAll<HTMLElement>('[data-item]') ?? [])];
    const at = buttons.findIndex(button => button === document.activeElement) + step;
    const next = buttons[(at + buttons.length) % buttons.length];
    next?.focus();
    next?.click();
    event.preventDefault();
  };
  return (
    <ul ref={list} className={`names ${className}`} aria-label={label} onKeyDown={walk}>
      <li aria-hidden="true">
        <span ref={tag} className={`names__tag ${chosen === null ? 'is-gone' : ''}`} />
      </li>
      {items.map(({ id, name }) => (
        <li key={id}>
          <button type="button" data-item={id} aria-pressed={id === chosen} onClick={() => choose(id)}>
            {name}
          </button>
        </li>
      ))}
    </ul>
  );
}
