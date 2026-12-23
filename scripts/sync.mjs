#!/usr/bin/env node
// Sync script: reads the Frontier Models archive READ-ONLY (git show / git ls-tree at a pinned
// commit) and writes everything the site shows about the runs:
//   src/data/archive.json                     runs, prompts, links
//   src/data/tracks.json                      the real circuits, in one format (scripts/lib/track.mjs)
//   public/scenes/<runId>/s<N>-{640,1600}.webp  fixed scenes S1–S15
//   public/laps/<runId>-{2400,1200}.webp      40 chase-camera photos of the lap (5 × 8), lined up by zone
//   public/laps/<runId>/<0–39>.webp          the same 40 photos, large, for the open game
//     Runs with a file in scripts/shots/ keep theirs: prints taken from the game itself, far larger than
//     the photos in the archive. Pass --archive-laps to replace them anyway.
//   public/audio/<runId>.mp3                  sound of one lap (needs ffmpeg)
//   public/thumbs/<runId>.webp                S1 of the racing runs outside the current arena
//     The solar systems outside it have no such photo in the archive: a square picture put there by hand is
//     kept, and recorded as the thumb of its run.
//
// Usage: npm run sync -- --fork ../Frontiers-Models --commit <sha> [--only laps,audio,scenes,thumbs]
// Nothing is ever written inside the archive clone.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { writeLapSound } from './lib/sound.mjs';
import { photoStops, readTrack } from './lib/track.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TRACKS_FILE = join(ROOT, 'src', 'data', 'tracks.json');
const DEFAULT_FORK = '../Frontiers-Models';
const DEFAULT_COMMIT = '81dac16372096c3426a7daf00f9d63d2cff25d0d';
// Links point at the archive itself: the fork can lag behind and would leave broken "Code" links.
const REPO = 'bielxdh3/Frontiers-Models';
const MAX_BUFFER = 256 * 1024 * 1024;
// S1–S12 exist since V3.4; night (S13, S14) and cockpit (S15) were only asked from V3.5 on.
const REQUIRED_SCENES = 12;
const LAST_SCENE = 15;

const BENCHMARKS = {
  racing: { folder: 'benchmarks/racing' },
  orbitarium: { folder: 'benchmarks/solar-system' }
};

/* ---------- args ---------- */
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const [name, inline] = arg.slice(2).split('=');
    out[name] = inline ?? argv[i + 1];
    if (inline === undefined) i += 1;
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const fork = resolve(ROOT, args.fork ?? DEFAULT_FORK);
const only = args.only ? new Set(args.only.split(',')) : null;
const wants = part => !only || only.has(part);

/* ---------- git helpers (read-only) ---------- */
function git(gitArgs, options = {}) {
  return execFileSync('git', ['-C', fork, ...gitArgs], {
    encoding: options.buffer ? 'buffer' : 'utf8',
    maxBuffer: MAX_BUFFER,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

const sha = git(['rev-parse', '--verify', `${args.commit ?? DEFAULT_COMMIT}^{commit}`]).trim();
const shortSha = sha.slice(0, 7);

const show = (path, buffer = false) => git(['show', `${sha}:${path}`], { buffer });
const exists = path => {
  try {
    git(['cat-file', '-e', `${sha}:${path}`]);
    return true;
  } catch {
    return false;
  }
};
const lsTree = path =>
  git(['ls-tree', '-r', '--name-only', sha, path])
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

const treeUrl = (folder, path) => `https://github.com/${REPO}/tree/${sha}/${folder}/${path}`;
const blobUrl = (folder, path) => `https://github.com/${REPO}/blob/${sha}/${folder}/${path}`;

/* ---------- prompts ---------- */
const promptKey = path => {
  if (!path) return null;
  const file = path.split('/').pop() ?? '';
  return file.replace(/\.md$/i, '') || null;
};

function readPrompts(benchmark, json) {
  const { folder } = BENCHMARKS[benchmark];
  return Object.entries(json.prompts ?? {}).map(([key, prompt]) => {
    let { bytes, lines } = prompt;
    if (typeof bytes !== 'number' || typeof lines !== 'number') {
      const text = show(`${folder}/${prompt.path}`, true);
      bytes = text.length;
      const newlines = text.toString('utf8').split('\n').length - 1;
      lines = text.length && text[text.length - 1] !== 0x0a ? newlines + 1 : newlines;
    }
    const entry = { key, path: prompt.path, status: prompt.status, bytes, lines };
    if (prompt.required_attachment) entry.attachment = prompt.required_attachment;
    return entry;
  });
}

/* ---------- runs ---------- */
function racingCategory(json, id) {
  if ((json.current_arena ?? []).includes(id)) return 'current';
  if ((json.legacy_runs ?? []).includes(id)) return 'legacy';
  if ((json.open_weight_leader_runs ?? []).includes(id)) return 'open-weight';
  if ((json.non_frontier_runs ?? []).includes(id)) return 'non-frontier';
  if ((json.superseded_runs ?? []).includes(id)) return 'outdated';
  throw new Error(`racing run "${id}" has no category`);
}

function orbitariumCategory(json, run) {
  if ((json.current_arena ?? []).includes(run.id)) return 'current';
  if (run.role === 'historical-baseline') return 'historical';
  if (typeof run.role === 'string' && run.role.startsWith('outdated')) return 'outdated';
  if (run.role === 'non-frontier-run') return 'non-frontier';
  throw new Error(`orbitarium run "${run.id}" has no category (role ${run.role})`);
}

function normalizeRuns(benchmark, json) {
  const { folder } = BENCHMARKS[benchmark];
  const arena = json.current_arena ?? [];
  const provenance = `${folder}/RUN-PROVENANCE.md`;
  return json.runs.map(run => {
    const category = benchmark === 'racing' ? racingCategory(json, run.id) : orbitariumCategory(json, run);
    const path = benchmark === 'racing' ? run.archive_path : run.target_path;
    const hasCode = Boolean(path) && exists(`${folder}/${path}`);
    const liveUrl = benchmark === 'racing' ? (run.live_url ?? run.site_url ?? null) : (run.live_url ?? null);
    return {
      key: `${benchmark}:${run.id}`,
      benchmark,
      id: run.id,
      model: run.model,
      category,
      order: arena.includes(run.id) ? arena.indexOf(run.id) : null,
      liveUrl,
      sourceUrl: hasCode ? treeUrl(folder, path) : null,
      recordUrl: !hasCode && exists(provenance) ? blobUrl(folder, 'RUN-PROVENANCE.md') : null,
      prompt: promptKey(run.prompt)
    };
  });
}

/* ---------- scenes ---------- */
const FPS_SUFFIX = /-(\d+fps|fps\d+)\.png$/i;

function pickScene(files, n) {
  const prefix = `s${n}-`;
  const candidates = files
    .filter(file => {
      const parts = file.split('/');
      const name = parts[parts.length - 1];
      if (parts.includes('compare')) return false;
      return name.toLowerCase().endsWith('.png') && name.startsWith(prefix);
    })
    .sort();
  if (!candidates.length) return null;
  return candidates.find(file => !FPS_SUFFIX.test(file)) ?? candidates[0];
}

async function buildScenes(runs) {
  const { folder } = BENCHMARKS.racing;
  const outRoot = join(ROOT, 'public', 'scenes');
  rmSync(outRoot, { recursive: true, force: true });
  const missing = [];
  const jobs = [];

  for (const run of runs) {
    const base = `${folder}/runs/${run.id}/source/verification`;
    const files = lsTree(base).filter(file => {
      const rest = file.slice(base.length + 1);
      return !rest.includes('/') || rest.startsWith('screenshots/');
    });
    run.scenes = [];
    for (let n = 1; n <= LAST_SCENE; n += 1) {
      const file = pickScene(files, n);
      if (file) jobs.push({ run, n, file });
      else if (n <= REQUIRED_SCENES) missing.push(`${run.id} S${n}`);
    }
  }

  if (missing.length) {
    throw new Error(`Missing scenes:\n  ${missing.join('\n  ')}`);
  }

  for (const { run, n, file } of jobs) {
    const input = await hideOverlay(run.id, show(file, true));
    const dir = join(outRoot, run.id);
    mkdirSync(dir, { recursive: true });
    await sharp(input)
      .resize({ width: 640, withoutEnlargement: true })
      .webp({ quality: 72 })
      .toFile(join(dir, `s${n}-640.webp`));
    const info = await sharp(input)
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(join(dir, `s${n}-1600.webp`));
    run.scenes.push({ n, w: info.width, h: info.height });
    process.stdout.write('.');
  }
  process.stdout.write('\n');
}

// Some runs burned a frame-rate counter into their screenshots. The site never
// shows those numbers, so the counter area is blurred out before resizing.
// Boxes are measured on the 1920×1080 originals and scaled to the real width.
const OVERLAYS = {
  'gpt-6-astra-v3.4': { left: 1830, top: 14, width: 80, height: 36 },
  'sonnet-5.5-v3.4': { left: 0, top: 0, width: 104, height: 21 },
};

async function hideOverlay(runId, input) {
  const box = OVERLAYS[runId];
  if (!box) return input;
  const { width, height } = await sharp(input).metadata();
  const k = width / 1920;
  const region = {
    left: Math.max(0, Math.round(box.left * k)),
    top: Math.max(0, Math.round(box.top * k)),
    width: Math.round(box.width * k),
    height: Math.round(box.height * k),
  };
  region.width = Math.min(region.width, width - region.left);
  region.height = Math.min(region.height, height - region.top);
  // Blur a padded area so the patch takes the colour around the counter, then
  // paste back only the counter box.
  const pad = Math.round(28 * k);
  const outer = {
    left: Math.max(0, region.left - pad),
    top: Math.max(0, region.top - pad),
  };
  outer.width = Math.min(width, region.left + region.width + pad) - outer.left;
  outer.height = Math.min(height, region.top + region.height + pad) - outer.top;
  const blurred = await sharp(input).extract(outer).blur(16).toBuffer();
  const patch = await sharp(blurred)
    .extract({
      left: region.left - outer.left,
      top: region.top - outer.top,
      width: region.width,
      height: region.height,
    })
    .toBuffer();
  return sharp(input).composite([{ input: patch, left: region.left, top: region.top }]).png().toBuffer();
}

/* ---------- laps, circuits and sound ---------- */
const COLS = 5;
const CELL = { w: 480, h: 270 };
const verification = run => `${BENCHMARKS.racing.folder}/runs/${run.id}/source/verification`;

function readCircuits(runs) {
  const tracks = {};
  for (const run of runs) {
    const track = readTrack(run.id, show(`${BENCHMARKS.racing.folder}/runs/${run.id}/source/track.json`));
    tracks[run.id] = track;
    console.log(`track  ${run.id}: ${track.name}, ${track.len} m, zones ${track.zones.join(' ')}`);
  }
  return tracks;
}

/** Sweep photos of a run: [{ file, m }]. Names are metres, except in runs that number the 25 m stops. */
function sweepOf(run, len) {
  const files = lsTree(`${verification(run)}/sweep`).filter(f => /\.(png|jpe?g)$/i.test(f) && !/\/low[-_]/i.test(f));
  const shots = files.map(file => ({ file, m: Number(/(\d+)m?\.\w+$/.exec(file)?.[1]) }));
  const last = Math.max(...shots.map(s => s.m));
  const step = last < len / 10 ? 25 : 1;
  return shots.map(s => ({ ...s, m: s.m * step }));
}

/** The run's lap photos are prints of the game (scripts/shots), complete on disk. */
const hasPrints = id =>
  !('archive-laps' in args) &&
  existsSync(join(ROOT, 'scripts', 'shots', `${id}.mjs`)) &&
  existsSync(join(ROOT, 'public', 'laps', id, '39.webp'));

async function buildLaps(runs, tracks, before) {
  const out = join(ROOT, 'public', 'laps');
  mkdirSync(out, { recursive: true });
  const kept = runs.filter(run => hasPrints(run.id) && before[run.id]);
  for (const entry of readdirSync(out)) {
    if (!kept.some(({ id }) => [id, `${id}-2400.webp`, `${id}-1200.webp`].includes(entry))) rmSync(join(out, entry), { recursive: true, force: true });
  }
  for (const run of runs) {
    const track = tracks[run.id];
    if (kept.includes(run)) {
      track.u = before[run.id].u;
      console.log(`lap    ${run.id}: prints kept`);
      continue;
    }
    const shots = sweepOf(run, track.len);
    if (!shots.length) throw new Error(`${run.id}: no sweep photos`);
    const away = (a, b) => Math.min(Math.abs(a - b), track.len - Math.abs(a - b));
    const picks = photoStops(track).map(u => shots.reduce((a, b) => (away(b.m, u * track.len) < away(a.m, u * track.len) ? b : a)));
    track.u = picks.map(p => Math.round((p.m / track.len) * 1e4) / 1e4);
    const cells = [];
    mkdirSync(join(out, run.id));
    for (const [i, pick] of picks.entries()) {
      const photo = show(pick.file, true);
      await sharp(photo).resize(1120, 630, { fit: 'cover' }).webp({ quality: 66 }).toFile(join(out, run.id, `${i}.webp`));
      cells.push({
        input: await sharp(photo).resize(CELL.w, CELL.h, { fit: 'cover' }).toBuffer(),
        left: (i % COLS) * CELL.w,
        top: Math.floor(i / COLS) * CELL.h
      });
    }
    const sheet = await sharp({ create: { width: COLS * CELL.w, height: (picks.length / COLS) * CELL.h, channels: 3, background: '#000' } })
      .composite(cells)
      .png()
      .toBuffer();
    await sharp(sheet).webp({ quality: 66 }).toFile(join(out, `${run.id}-2400.webp`));
    await sharp(sheet).resize({ width: 1200 }).webp({ quality: 62 }).toFile(join(out, `${run.id}-1200.webp`));
    console.log(`lap    ${run.id}: ${picks.length} photos`);
  }
}

const isPointer = buffer => buffer.length < 400 && buffer.toString('utf8').startsWith('version https://git-lfs');

/** Time of the lap in the game, when the run logged it with the recording. */
function lapSeconds(run) {
  const log = `${verification(run)}/logs/media.json`;
  return exists(log) ? JSON.parse(show(log)).capture?.player?.raceTime : undefined;
}

/** One lap of sound per run. The WAV can be a Git LFS pointer: then the lap video's sound track is used. */
function buildAudio(runs) {
  const out = join(ROOT, 'public', 'audio');
  const tmp = mkdtempSync(join(tmpdir(), 'fm-audio-'));
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const run of runs) {
    const source = ['audio-volta.wav', 'volta.webm']
      .map(name => `${verification(run)}/${name}`)
      .filter(exists)
      .map(path => ({ path, data: show(path, true) }))
      .find(({ data }) => !isPointer(data));
    run.audio = Boolean(source);
    if (!source) {
      console.log(`audio  ${run.id}: none`);
      continue;
    }
    const input = join(tmp, `${run.id}.${source.path.split('.').pop()}`);
    writeFileSync(input, source.data);
    const pieces = writeLapSound(input, join(out, `${run.id}.mp3`), lapSeconds(run));
    console.log(`audio  ${run.id}${pieces ? ': recorded slowly, one lap made of pieces of it' : ''}`);
  }
  rmSync(tmp, { recursive: true, force: true });
}

const THUMBS = join(ROOT, 'public', 'thumbs');

/** A picture made by hand, on disk, is the thumb of a run that has no photo of its own in the archive. */
function keepThumbs(runs) {
  for (const run of runs) run.thumb = existsSync(join(THUMBS, `${run.id}.webp`));
}

async function buildThumbs(runs, byHand) {
  const out = THUMBS;
  mkdirSync(out, { recursive: true });
  for (const entry of readdirSync(out)) {
    if (!byHand.some(run => run.thumb && entry === `${run.id}.webp`)) rmSync(join(out, entry), { recursive: true, force: true });
  }
  for (const run of runs) {
    const base = `${verification(run)}`;
    const file = pickScene(lsTree(base), 1);
    run.thumb = Boolean(file);
    if (file) await sharp(await hideOverlay(run.id, show(file, true))).resize(960, 540, { fit: 'cover' }).webp({ quality: 76 }).toFile(join(out, `${run.id}.webp`));
  }
  console.log(`thumbs ${runs.filter(r => r.thumb).length} of ${runs.length}`);
}

function dirSize(dir) {
  let total = 0;
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = dirSize(full);
      total += sub.total;
      count += sub.count;
    } else if (/\.(webp|mp3)$/.test(entry.name)) {
      total += statSync(full).size;
      count += 1;
    }
  }
  return { total, count };
}

/* ---------- main ---------- */
async function main() {
  console.log(`fork   ${fork}`);
  console.log(`commit ${sha}`);

  const racingJson = JSON.parse(show(`${BENCHMARKS.racing.folder}/RUNS.json`));
  const orbitJson = JSON.parse(show(`${BENCHMARKS.orbitarium.folder}/RUNS.json`));

  const racingRuns = normalizeRuns('racing', racingJson);
  const orbitRuns = normalizeRuns('orbitarium', orbitJson);

  const racingCurrent = racingRuns
    .filter(run => run.category === 'current')
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const orbitCurrent = orbitRuns.filter(run => run.category === 'current');

  // Counts come from the data: a new run in either arena needs no edit here.
  if (!racingCurrent.length) throw new Error('no current racing runs');
  if (!orbitCurrent.length) throw new Error('no current orbitarium runs');
  console.log(`racing ${racingCurrent.length} current · orbitarium ${orbitCurrent.length} current`);

  // With --only, the parts left out keep what the last full sync wrote.
  const outFile = join(ROOT, 'src', 'data', 'archive.json');
  const before = only ? JSON.parse(readFileSync(outFile, 'utf8')) : null;
  const keep = field => run => {
    const old = before?.runs.find(r => r.key === run.key);
    if (old?.[field] !== undefined) run[field] = old[field];
  };

  if (wants('scenes')) await buildScenes(racingCurrent);
  else racingCurrent.forEach(keep('scenes'));

  const tracks = readCircuits(racingCurrent);
  const oldTracks = existsSync(TRACKS_FILE) ? JSON.parse(readFileSync(TRACKS_FILE, 'utf8')) : {};
  if (wants('laps')) await buildLaps(racingCurrent, tracks, oldTracks);
  else for (const id in tracks) tracks[id].u = oldTracks[id].u;
  if (wants('audio')) buildAudio(racingCurrent);
  else racingCurrent.forEach(keep('audio'));
  const others = racingRuns.filter(run => run.category !== 'current');
  const orbitOthers = orbitRuns.filter(run => run.category !== 'current');
  keepThumbs(orbitOthers);
  if (wants('thumbs')) await buildThumbs(others, orbitOthers);
  else others.forEach(keep('thumb'));

  const archive = {
    repo: REPO,
    commit: { sha, short: shortSha },
    benchmarks: {
      racing: {
        folder: BENCHMARKS.racing.folder,
        currentPrompt: racingJson.current_prompt ?? null,
        prompts: readPrompts('racing', racingJson)
      },
      orbitarium: {
        folder: BENCHMARKS.orbitarium.folder,
        currentPrompt: promptKey(Object.values(orbitJson.prompts).find(prompt => prompt.status === 'current')?.path),
        prompts: readPrompts('orbitarium', orbitJson)
      }
    },
    runs: [...racingRuns, ...orbitRuns]
  };

  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(archive, null, 2)}\n`, 'utf8');
  const rows = Object.entries(tracks).map(([id, track]) => `${JSON.stringify(id)}: ${JSON.stringify(track)}`);
  writeFileSync(TRACKS_FILE, `{\n${rows.join(',\n')}\n}\n`, 'utf8');

  for (const dir of ['scenes', 'laps', 'audio', 'thumbs']) {
    const { total, count } = dirSize(join(ROOT, 'public', dir));
    console.log(`${dir.padEnd(7)} ${count} files, ${(total / 1024 / 1024).toFixed(2)} MB`);
  }
  console.log(`racing  ${racingRuns.length} runs (${racingCurrent.length} current)`);
  console.log(`orbit   ${orbitRuns.length} runs (${orbitCurrent.length} current)`);
  console.log(`wrote   ${relative(ROOT, outFile)}`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
