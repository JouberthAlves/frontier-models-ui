import file from '@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2?url';
import { insist } from '../lib/images';

/** Resolves when the letters of the site are here. The browser asks for a font only once: if the connection failed, the
 *  page would stay in the letters of the system for the whole visit. */
export async function letters(): Promise<void> {
  const faces = await document.fonts.load('700 1em Archivo').catch(() => []);
  if (faces.length) return;
  await insist(async () => {
    const face = new FontFace('Archivo', `url(${file}) format('woff2')`, { weight: '100 900', stretch: '62% 125%' });
    document.fonts.add(await face.load());
  });
}
