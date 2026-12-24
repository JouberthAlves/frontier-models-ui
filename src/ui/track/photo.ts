import { racingArena, sceneSrc } from '../../data/archive';
import { coverSrc } from '../../data/assets';
import { loadImage } from '../../lib/images';
import { clamp } from '../../lib/math';
import type { Box, Shape } from './shapes';

/** Subject of a photo, as fractions of its width and height, and how much closer than "just covers the shape". */
interface Subject {
  x: number;
  y: number;
  zoom: number;
}
const CENTRE: Subject = { x: 0.5, y: 0.5, zoom: 1 };
const SUBJECTS: Record<string, Subject> = { 'gpt-6.2-sol-v3.5': { x: 0.5, y: 0.56, zoom: 1.3 } };

/** Scene shown while a game has no cover: S3 is the beach; S4, the cliff, where the beach shows almost no sea. */
const SPARE: Record<string, number> = { 'fable-5.2-v4': 4, 'gemini-4-neon-v3.5': 4 };

/** `px`: of the screen, across the whole drawing. */
export async function photoOf(game: number, px: number): Promise<HTMLImageElement | null> {
  const { id } = racingArena[game];
  return (await loadImage(coverSrc(id, px))) ?? loadImage(sceneSrc(id, SPARE[id] ?? 3, 1920));
}

/** Where a photo goes in the drawing: it covers the shape, with its subject as near the heart of it as that allows.
 *  `own` is the game of the photo, which may still be the one of the circuit before. */
export function frameOf(own: number, { naturalWidth, naturalHeight }: HTMLImageElement, { box, heart }: Pick<Shape, 'box' | 'heart'>): Box {
  const { x, y, zoom } = SUBJECTS[racingArena[own].id] ?? CENTRE;
  const scale = Math.max(box.w / naturalWidth, box.h / naturalHeight) * 1.01 * zoom;
  const [w, h] = [naturalWidth * scale, naturalHeight * scale];
  return { x: clamp(heart[0] - x * w, box.x + box.w - w, box.x), y: clamp(heart[1] - y * h, box.y + box.h - h, box.y), w, h };
}
