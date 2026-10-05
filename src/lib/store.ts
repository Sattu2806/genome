import { chapterIds, type ChapterId } from "@/content/chapters";

/**
 * A mutable, render-free store. Scroll and pointer values change every frame,
 * so nothing here goes through React state: the canvas reads it in useFrame
 * and the HTML reads it from the GSAP ticker.
 *
 * Each chapter section reports three phases in 0..1:
 *   enter — its top travelling from the bottom of the viewport to the top
 *   pin   — the sticky stretch while it fills the screen
 *   exit  — its bottom travelling from the bottom of the viewport to the top
 */
export type ChapterState = {
  enter: number;
  pin: number;
  exit: number;
  top: number;
  height: number;
};

const blank = (): ChapterState => ({ enter: 0, pin: 0, exit: 0, top: 0, height: 1 });

export const store = {
  scrollY: 0,
  velocity: 0,
  vw: 1,
  vh: 1,
  /** Pointer in -1..1, already eased. */
  pointer: { x: 0, y: 0 },
  /** Seconds since the preloader finished; drives intro choreography. */
  introAt: -1,
  chapters: Object.fromEntries(chapterIds.map((id) => [id, blank()])) as Record<ChapterId, ChapterState>,
};

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);

/** How present a chapter's model is. The windows overlap so one model burns in as the last burns out. */
export function presence(id: ChapterId) {
  const c = store.chapters[id];
  return smoothstep(0.1, 0.72, c.enter) * (1 - smoothstep(0.25, 0.88, c.exit));
}

/** Parts share the pinned stretch evenly, with a little breathing room at each end. */
export const PART_START = 0.05;
export const PART_END = 0.95;

export function partProgress(id: ChapterId, count: number) {
  const pin = store.chapters[id].pin;
  const t = clamp01((pin - PART_START) / (PART_END - PART_START)) * count;
  const index = Math.min(count - 1, Math.floor(t));
  return { index: pin < PART_START ? -1 : index, local: pin < PART_START ? 0 : t - index, t };
}

/** Local 0..1 progress of a sub-window of the pinned stretch. */
export const windowed = (id: ChapterId, from: number, to: number) =>
  clamp01((store.chapters[id].pin - from) / (to - from));

/** The chapter currently owning the screen (largest visible share), or null between chapters. */
export function activeChapter(): ChapterId | null {
  let best: ChapterId | null = null;
  let bestScore = 0.02;
  for (const id of chapterIds) {
    const c = store.chapters[id];
    const score = c.enter * (1 - c.exit);
    if (score > bestScore + 1e-4) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

export function measureChapters() {
  store.vw = window.innerWidth;
  store.vh = window.innerHeight;
  for (const id of chapterIds) {
    const el = document.querySelector<HTMLElement>(`[data-chapter="${id}"]`);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    store.chapters[id].top = rect.top + window.scrollY;
    store.chapters[id].height = el.offsetHeight;
  }
  updateChapters(window.scrollY);
}

export function updateChapters(y: number) {
  store.scrollY = y;
  const vh = store.vh;
  for (const id of chapterIds) {
    const c = store.chapters[id];
    const rel = y - c.top;
    const run = Math.max(1, c.height - vh);
    c.enter = clamp01((rel + vh) / vh);
    c.pin = clamp01(rel / run);
    c.exit = clamp01((rel - run) / vh);
  }
}
