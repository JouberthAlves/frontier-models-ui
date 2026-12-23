import { insist } from '../lib/images';

/** About a minute and a half. After that the photos take over. */
const TRIES = 7;

let code: Promise<typeof import('../studio/studio') | null> | null = null;

/** The 3D studio, with three.js in it: asked for once, before the page itself, and never by whoever sees the photos. */
export const studioCode = () => (code ??= insist(() => import('../studio/studio'), TRIES));
