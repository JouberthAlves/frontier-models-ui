import { useFrame } from '../lay';
import { photos, pieceOf } from './photos';
import { getRoom } from './roomState';

/** The shadow of the model on the papers of the archive, which the page lays on the table by itself: each one gets the
 *  part of it that falls there. */
export function Shade({ photo }: { photo: string }) {
  useFrame(({ older }) => {
    const { photo: now, laid } = getRoom();
    const table = document.querySelector<HTMLElement>('.prints');
    if (now !== photo || !table) return;
    const { w, h } = photos[photo];
    table.style.setProperty('--shade', `url(${pieceOf(`${photo}-shade`)})`);
    table.style.setProperty('--shade-size', `${w * laid.k}px ${h * laid.k}px`);
    // In the hand a paper is out of it.
    table.querySelectorAll<HTMLElement>('[data-older]').forEach(paper => {
      const { corners, near } = older[Number(paper.dataset.older)];
      paper.style.setProperty('--shade-at', near ? '9999px 0' : `${laid.x - corners[0]}px ${laid.y - corners[1]}px`);
    });
  });
  return null;
}
