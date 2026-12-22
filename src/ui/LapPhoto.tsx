import { lapSrc } from '../data/assets';
import { PHOTOS } from '../dome/geometry';

export const COLUMNS = 5;
export const LINES = PHOTOS / COLUMNS;

/** One of the 40 photos of a lap, cut from its sheet. The box around it sets the size. */
export const LapPhoto = ({ run, photo }: { run: string; photo: number }) => (
  <span className="lap-photo">
    <img src={lapSrc(run)} alt="" style={{ transform: `translate(${(-100 * (photo % COLUMNS)) / COLUMNS}%, ${(-100 * Math.floor(photo / COLUMNS)) / LINES}%)` }} />
  </span>
);
