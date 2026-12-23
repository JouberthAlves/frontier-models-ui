import type { Place } from '../../state/store';
import { archive } from './archive';
import { author } from './author';
import { home } from './home';
import { orbitarium } from './orbitarium';
import type { PlaceMaker } from './place';
import { prompts } from './prompts';
import { race } from './race';
import { racing } from './racing';

/** Every place of the site. The order is the one in which they change the pose: a place that stands on another one
 *  comes after it. */
export const PLACES: [Place, PlaceMaker][] = [
  ['home', home],
  ['racing', racing],
  ['race', race],
  ['orbitarium', orbitarium],
  ['author', author],
  ['prompts', prompts],
  ['archive', archive]
];
