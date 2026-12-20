import type { HubRenderer } from "./hub-node-materials";

/*
 * The island's honest measures (the console's hubDebug.perf, README's debug mode):
 * the time to load it (its start to its first frame drawn), the CPU's time spent
 * drawing a frame (performance.now round the renders: the screen's sync caps the
 * frame rate, not the work) and the GPU's when the browser tells it (WebGPU's
 * timestamp queries, the renderer made with trackTimestamp: the session's key below,
 * set before the island loads; on the WebGL 2 backend, where the browser exposes its
 * timer query). Nothing measured while nobody asks.
 */

/** The session's key: "1", the next renderer made tracking the GPU's time */
export const HUB_PERF_KEY = "retro-ng-kart.hubPerf";

export interface HubPerfResult {
  /** The renderer measured (webgpu, webgl2) */
  renderer: string;
  frames: number;
  /** The CPU's mean time drawing a frame (ms) */
  cpu: number;
  /** The GPU's mean time per frame (ms), null: not told */
  gpu: number | null;
  /** The frames a second meanwhile (capped by the screen's sync) */
  fps: number;
  /** The island's load: its start to its first frame (ms) */
  load: number | null;
  /**
   * The real time between two frames drawn (ms): its median, its 95th percentile,
   * the share of the frames over 20 ms (a 60 Hz screen's frame missed). The frames
   * per second jump from 60 to 30 when the frames are a little late: these tell by
   * how much.
   */
  interval: FrameIntervals;
  /** The frame's whole work on the main thread (ms, mean): the physics, the HUD… */
  work: number;
  /** The mean draw calls and triangles per frame (the far and the near passes) */
  drawCalls: number;
  triangles: number;
}

/** The real times between the frames drawn (ms) */
export interface FrameIntervals {
  median: number;
  p95: number;
  /** The share of them over SLOW_INTERVAL (0..1) */
  slow: number;
}

/** A frame later than this (ms) missed a 60 Hz screen's refresh */
export const SLOW_INTERVAL = 20;

/** The intervals' median, 95th percentile and slow share */
export function frameIntervals(intervals: readonly number[]): FrameIntervals {
  if (intervals.length === 0) {
    return { median: 0, p95: 0, slow: 0 };
  }
  const sorted = [...intervals].sort((a, b) => a - b);
  const at = (share: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
  return {
    median: round(at(0.5)),
    p95: round(at(0.95)),
    slow:
      Math.round(
        (sorted.filter((ms) => ms > SLOW_INTERVAL).length / sorted.length) * 100
      ) / 100,
  };
}

/** A step of the island's loading: its name, when it began (ms from the start) */
export interface LoadStep {
  step: string;
  at: number;
}

interface Measure {
  frames: number;
  cpu: number;
  work: number;
  worked: number;
  intervals: number[];
  last: number;
  gpu: number[];
  drawCalls: number;
  triangles: number;
  start: number;
  done: (result: HubPerfResult) => void;
}

export class HubPerf {
  private startedAt = 0;
  private load: number | null = null;
  private steps: LoadStep[] = [];
  /** The measures asked while one runs: started one after the other */
  private waiting: (() => void)[] = [];
  private measure: Measure | null = null;
  /** The frames the measure asked */
  private target = 0;

  /** The island's start (its load measured to its first frame) */
  started() {
    this.startedAt = performance.now();
    this.load = null;
    this.measure = null;
    this.steps = [];
    this.waiting = [];
  }

  /** A step of the loading begins (its name: the loading screen's) */
  step(name: string) {
    if (this.load === null) {
      this.steps.push({ step: name, at: performance.now() - this.startedAt });
    }
  }

  /**
   * The loading's steps and their length (ms), the last one up to the first frame
   * (the same name twice: one step)
   */
  loadSteps(): { step: string; ms: number }[] {
    const end = this.load;
    const result: { step: string; ms: number }[] = [];
    this.steps.forEach((step, k) => {
      const next = this.steps[k + 1]?.at ?? end;
      if (next === null) {
        return;
      }
      const ms = Math.round(next - step.at);
      const same = result.find((r) => r.step === step.step);
      if (same) {
        same.ms += ms;
      } else {
        result.push({ step: step.step, ms });
      }
    });
    return result;
  }

  /** The island's load (ms), null: no frame yet */
  loadTime(): number | null {
    return this.load;
  }

  /** The next frames measured: their means once `frames` are drawn */
  run(frames: number, renderer: string): Promise<HubPerfResult> {
    // (one measure at a time: a second one asked meanwhile waits for the first)
    if (this.measure) {
      return new Promise((done) =>
        this.waiting.push(() => void this.start(frames, renderer).then(done))
      );
    }
    return this.start(frames, renderer);
  }

  private start(frames: number, renderer: string): Promise<HubPerfResult> {
    return new Promise((done) => {
      this.measure = {
        frames: 0,
        cpu: 0,
        work: 0,
        worked: 0,
        intervals: [],
        last: -1,
        gpu: [],
        drawCalls: 0,
        triangles: 0,
        start: performance.now(),
        done: (result) => done({ ...result, renderer }),
      };
      this.target = frames;
    });
  }

  /**
   * After a frame's renders: its CPU time (ms), the GPU's asked; its draw calls and
   * triangles (all its passes')
   */
  frame(renderer: HubRenderer, cpu: number, drawCalls = 0, triangles = 0) {
    this.load ??= performance.now() - this.startedAt;
    const measure = this.measure;
    if (!measure) {
      return;
    }
    const now = performance.now();
    if (measure.last >= 0) {
      measure.intervals.push(now - measure.last);
    }
    measure.last = now;
    measure.frames++;
    measure.cpu += cpu;
    measure.drawCalls += drawCalls;
    measure.triangles += triangles;
    if (
      (renderer as { backend?: { trackTimestamp?: boolean } }).backend
        ?.trackTimestamp
    ) {
      // (the last frame's passes, resolved in the background)
      void (
        renderer as { resolveTimestampsAsync(type: string): Promise<unknown> }
      )
        .resolveTimestampsAsync("render")
        .then((ms) => {
          if (typeof ms === "number" && ms > 0) {
            measure.gpu.push(ms);
          }
        });
    }
    if (measure.frames >= this.target) {
      this.measure = null;
      const seconds = (performance.now() - measure.start) / 1000;
      const gpu = measure.gpu;
      measure.done({
        renderer: "",
        frames: measure.frames,
        cpu: round(measure.cpu / measure.frames),
        gpu:
          gpu.length > 0
            ? round(gpu.reduce((a, b) => a + b, 0) / gpu.length)
            : null,
        fps: Math.round(measure.frames / seconds),
        load: this.load === null ? null : Math.round(this.load),
        interval: frameIntervals(measure.intervals),
        work: round(measure.work / Math.max(1, measure.worked)),
        drawCalls: Math.round(measure.drawCalls / measure.frames),
        triangles: Math.round(measure.triangles / measure.frames),
      });
      this.waiting.shift()?.();
    }
  }

  /** A frame's whole work on the main thread (ms), told after `frame` */
  work(ms: number) {
    if (this.measure) {
      this.measure.work += ms;
      this.measure.worked++;
    }
  }
}

function round(ms: number): number {
  return Math.round(ms * 100) / 100;
}
