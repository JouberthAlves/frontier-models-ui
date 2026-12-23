import type { Target } from '../types';
import type { Kit } from './place';

/** A click on a shared piece leads to the place it stands for, from wherever the visitor is. */
export function leads({ emit, rig }: Kit, target: Target) {
  if (target.kind === 'wedge') {
    rig.face(target.index);
    emit({ type: 'author', author: target.index });
    emit({ type: 'go', place: 'orbitarium' });
  } else if (target.kind === 'ring') {
    emit({ type: 'elect', game: target.index });
    emit({ type: 'go', place: 'racing' });
  } else if (target.kind === 'drawer') emit({ type: 'go', place: 'prompts' });
}
