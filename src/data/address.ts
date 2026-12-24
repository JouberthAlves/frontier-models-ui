const base = import.meta.env.BASE_URL.replace(/\/$/, '');
/** A few letters that stand for what is in each folder of `public` with pictures and sounds (vite.config.ts). */
const versions: Record<string, string | undefined> = import.meta.env.VITE_FILES ?? {};

/** Address of a file of `public`. It changes with the files of its folder: a browser that kept the old ones, which it may
 *  do for a year (vercel.json), asks for the new ones as soon as the code is new. */
export function fileAt(path: string): string {
  const version = versions[path.slice(0, path.indexOf('/'))];
  return `${base}/${path}${version ? `?v=${version}` : ''}`;
}
