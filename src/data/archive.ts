import raw from './archive.json';

export type Benchmark = 'racing' | 'orbitarium';
export type Category = 'current' | 'legacy' | 'historical' | 'outdated' | 'open-weight' | 'non-frontier';

export interface Scene {
  n: number;
  w: number;
  h: number;
}

export interface Run {
  key: string;
  benchmark: Benchmark;
  id: string;
  model: string;
  category: Category;
  order: number | null;
  liveUrl: string | null;
  sourceUrl: string | null;
  recordUrl: string | null;
  prompt: string | null;
  /** Fixed scenes in 640 and 1600 px (Racing, current arena). */
  scenes?: Scene[];
  /** One lap of sound was found for this run (Racing, current arena). */
  audio?: boolean;
  /** Outside the current arena: has a picture in public/thumbs. Racing 16:9 (its scene S1), Orbitarium square. */
  thumb?: boolean;
}

export interface Prompt {
  key: string;
  path: string;
  status: string;
  bytes: number;
  lines: number;
  attachment?: string;
}

export interface BenchmarkInfo {
  folder: string;
  currentPrompt: string | null;
  prompts: Prompt[];
}

export interface Archive {
  repo: string;
  commit: { sha: string; short: string };
  benchmarks: Record<Benchmark, BenchmarkInfo>;
  runs: Run[];
}

export const archive = raw as Archive;

/** Current arena of a benchmark, in `current_arena` order. */
const arena = (benchmark: Benchmark) =>
  archive.runs.filter(run => run.benchmark === benchmark && run.category === 'current').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

export const racingArena = arena('racing');
export const orbitArena = arena('orbitarium');

/** The two prompts in use today, Racing first: the ones in the drawer. */
export const promptKeys = [archive.benchmarks.racing.currentPrompt, archive.benchmarks.orbitarium.currentPrompt].filter(key => key !== null);

/** Runs outside the current arenas: the ones with a picture and then the others, both in RUNS.json order. */
export const olderRuns = archive.runs.filter(run => run.category !== 'current').sort((a, b) => Number(b.thumb ?? false) - Number(a.thumb ?? false));

const repoUrl = `https://github.com/${archive.repo}`;

export const promptUrl = (benchmark: Benchmark, path: string) =>
  `${repoUrl}/blob/${archive.commit.sha}/${archive.benchmarks[benchmark].folder}/${path}`;

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

export const sceneSrc = (runId: string, n: number, width: 640 | 1600) =>
  `${base}/scenes/${runId}/s${n}-${width}.webp`;
