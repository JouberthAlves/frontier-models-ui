// Sound of one lap out of its recording.
import { execFileSync } from 'node:child_process';

const RATE = 44100;
const PIECES = 40; // as many as the photos of the lap, taken at the same places of the recording
const FADE = 0.3; // seconds shared by two pieces
const MAX_BUFFER = 512 * 1024 * 1024;

const ffmpeg = (args, input) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: MAX_BUFFER });
const encode = ['-vn', '-ac', '1', '-ar', String(RATE), '-b:a', '64k', '-map_metadata', '-1'];

/** Writes the mp3. `lapSeconds`: the time of the lap in the game, when the archive tells it. A game recorded
 *  on a slow computer takes many times that: then the sound is made of pieces of the recording, in order and
 *  each at its own speed, so it lasts one lap and still walks with the photos. */
export function writeLapSound(source, target, lapSeconds) {
  const samples = lapSeconds ? new Int16Array(new Uint8Array(ffmpeg(['-i', source, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'])).buffer) : null;
  if (!samples || samples.length < 2 * lapSeconds * RATE) {
    ffmpeg(['-i', source, ...encode, target]);
    return false;
  }
  const out = new Float32Array(Math.round(lapSeconds * RATE));
  const step = out.length / PIECES;
  const fade = Math.round(FADE * RATE);
  for (let i = 0; i < PIECES; i++) {
    const to = Math.round(i * step);
    const length = Math.min(Math.round(step) + fade, out.length - to);
    const from = Math.round((i / PIECES) * samples.length);
    for (let k = 0; k < length; k++) {
      const rise = i > 0 && k < fade ? Math.sin((k / fade) * (Math.PI / 2)) : 1;
      const fall = i < PIECES - 1 && k > length - fade ? Math.sin(((length - k) / fade) * (Math.PI / 2)) : 1;
      out[to + k] += samples[from + k] * rise * fall;
    }
  }
  const pcm = Int16Array.from(out, value => Math.max(-32768, Math.min(32767, Math.round(value))));
  ffmpeg(['-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', '-', ...encode, target], Buffer.from(pcm.buffer));
  return true;
}
