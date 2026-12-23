// The icons for a home screen, drawn from public/favicon.svg. The phone cuts the corners itself, so they go square.
//   node scripts/icons.mjs
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const svg = readFileSync('public/favicon.svg', 'utf8').replace(/ rx="6\.5"/, '');
/** A maskable icon only keeps the circle in its middle: the drawing gets smaller, on the same orange. */
const far = svg.replace('viewBox="0 0 32 32"', 'viewBox="-3.5 -3.5 39 39"').replace('<rect width="32" height="32"', '<rect x="-4" y="-4" width="40" height="40"');

async function draw(source, size, file) {
  await sharp(Buffer.from(source), { density: 1200 }).resize(size, size).png({ palette: true }).toFile(`public/${file}`);
  console.log(file);
}

await draw(svg, 180, 'apple-touch-icon.png');
await draw(far, 512, 'icon-512.png');
