import type { ComponentType } from 'react';
import type { Place } from '../../state/store';
import { Archive } from './Archive';
import { Author } from './Author';
import { Home } from './Home';
import { Orbitarium } from './Orbitarium';
import { Prompts } from './Prompts';
import type { PlaceProps } from './props';
import { Race } from './Race';
import { Racing } from './Racing';

/** The page of every place. */
export const PAGES: Record<Place, ComponentType<PlaceProps>> = {
  home: Home,
  racing: Racing,
  race: Race,
  orbitarium: Orbitarium,
  author: Author,
  prompts: Prompts,
  archive: Archive
};
