import './styles/base.css';
import './styles/home.css';
import './styles/places.css';
import './styles/track.css';
// The rest belongs to parts of the page, and is written into index.html with these.
import './styles/places/archive.css';
import './styles/guide.css';
import './styles/navigation.css';
import './styles/notice.css';
import './styles/places/author.css';
import './styles/places/orbitarium.css';
import './styles/places/prompts.css';
import './styles/places/race.css';
import './styles/places/racing.css';
import { studioCode } from './entry/studioCode';
import { insist } from './lib/images';
import { getVersion } from './state/version';

// Next to nothing is here, so that the page and the studio are asked for at the same time.
if (getVersion() === '3d') void studioCode();
else void insist(() => Promise.all([import('./ui/still/engine'), import('./ui/still/Room')]));
void insist(() => import('./page')).then(page => page?.open());
