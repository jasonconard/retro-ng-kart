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
  /** The mean draw calls and triangles per frame (the far and the near passes) */
  drawCalls: number;
  triangles: number;
}

interface Measure {
  frames: number;
  cpu: number;
  gpu: number[];
  drawCalls: number;
  triangles: number;
  start: number;
  done: (result: HubPerfResult) => void;
}

export class HubPerf {
  private startedAt = 0;
  private load: number | null = null;
  private measure: Measure | null = null;
  /** The frames the measure asked */
  private target = 0;

  /** The island's start (its load measured to its first frame) */
  started() {
    this.startedAt = performance.now();
    this.load = null;
    this.measure = null;
  }

  /** The island's load (ms), null: no frame yet */
  loadTime(): number | null {
    return this.load;
  }

  /** The next frames measured: their means once `frames` are drawn */
  run(frames: number, renderer: string): Promise<HubPerfResult> {
    return new Promise((done) => {
      this.measure = {
        frames: 0,
        cpu: 0,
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
        drawCalls: Math.round(measure.drawCalls / measure.frames),
        triangles: Math.round(measure.triangles / measure.frames),
      });
    }
  }
}

function round(ms: number): number {
  return Math.round(ms * 100) / 100;
}
