interface Connection {
  saveData?: boolean;
  effectiveType?: string;
}
const connection = () => (navigator as Navigator & { connection?: Connection }).connection;

/** The visitor asked for less data. */
export const savesData = () => connection()?.saveData ?? false;
/** There is room to download what may never be looked at. Only Chromium says how fast the connection is. */
export const isGenerous = () => !savesData() && (connection()?.effectiveType ?? '4g') === '4g';
