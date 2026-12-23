/** px of the tile, and the most that one of them darkens or lightens what is under it, of 255. */
const SIZE = 128;
const MOST = 6;

/** The grain of the film, for `background`: without it the wide even orange of a photo shows the squares that its file
 *  was cut in. */
export function grain(): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) return 'none';
  const image = context.createImageData(SIZE, SIZE);
  for (let i = 0; i < image.data.length; i += 4) {
    const much = Math.random() * 2 - 1;
    image.data.fill(much > 0 ? 255 : 0, i, i + 3);
    image.data[i + 3] = Math.round(Math.abs(much) * MOST);
  }
  context.putImageData(image, 0, 0);
  return `url(${canvas.toDataURL()})`;
}
