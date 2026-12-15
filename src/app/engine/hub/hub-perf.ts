import type { HubRenderer } from "./hub-node-materials";

/*
 * The island's honest measures (the console's hubDebug.perf, README's debug mode):
 * the time to load it (its start to its first frame drawn), the CPU's time spent
 * drawing a frame (performance.now round the renders: the screen's sync caps the
 * frame rate, not the work) and the GPU's when the browser tells it (WebGPU's
 * timestamp queries, the renderer made with trackTimestamp: the session's key below,
 * set before the island loads; WebGL: EXT_disjoint_timer_query_webgl2, where the
 * browser exposes it). Nothing measured while nobody asks.
 */

/** The session's key: "1", the next node renderer made tracking the GPU's time */
export const HUB_PERF_KEY = "retro-ng-kart.hubPerf";

export interface HubPerfResult {
  /** The renderer measured (webgl, webgpu, webgpu-gl) */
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
}

/** EXT_disjoint_timer_query_webgl2's names */
const TIME_ELAPSED = 0x88_bf;
const GPU_DISJOINT = 0x8f_bb;

interface Measure {
  frames: number;
  cpu: number;
  gpu: number[];
  start: number;
  done: (result: HubPerfResult) => void;
}

export class HubPerf {
  private startedAt = 0;
  private load: number | null = null;
  private measure: Measure | null = null;
  /** The frames the measure asked */
  private target = 0;
  /** WebGL's timer queries in flight (one a frame) */
  private queries: WebGLQuery[] = [];
  private query: WebGLQuery | null = null;

  /** The island's start (its load measured to its first frame) */
  started() {
    this.startedAt = performance.now();
    this.load = null;
    this.measure = null;
    this.queries = [];
    this.query = null;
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
        start: performance.now(),
        done: (result) => done({ ...result, renderer }),
      };
      this.target = frames;
    });
  }

  /** Before a frame's renders: WebGL's timer started (measuring only) */
  gpuBegin(renderer: HubRenderer) {
    const gl = this.measure && webgl(renderer);
    if (!gl || this.query) {
      return;
    }
    const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    if (!ext) {
      return;
    }
    this.query = gl.createQuery();
    if (this.query) {
      gl.beginQuery(TIME_ELAPSED, this.query);
    }
  }

  /** After a frame's renders: its CPU time (ms), the GPU's asked */
  frame(renderer: HubRenderer, cpu: number) {
    this.load ??= performance.now() - this.startedAt;
    const measure = this.measure;
    if (!measure) {
      return;
    }
    measure.frames++;
    measure.cpu += cpu;
    const gl = webgl(renderer);
    if (gl) {
      if (this.query) {
        gl.endQuery(TIME_ELAPSED);
        this.queries.push(this.query);
        this.query = null;
      }
      this.readQueries(gl, measure);
    } else if (
      (renderer as { backend?: { trackTimestamp?: boolean } }).backend
        ?.trackTimestamp
    ) {
      // (WebGPU: the last frame's passes, resolved in the background)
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
      });
    }
  }

  /** WebGL's finished timer queries read (ns), the disjoint ones dropped */
  private readQueries(gl: WebGL2RenderingContext, measure: Measure) {
    const disjoint = gl.getParameter(GPU_DISJOINT) as boolean;
    while (this.queries.length > 0) {
      const query = this.queries[0];
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        return;
      }
      this.queries.shift();
      if (!disjoint) {
        const ns = gl.getQueryParameter(query, gl.QUERY_RESULT) as number;
        measure.gpu.push(ns / 1e6);
      }
      gl.deleteQuery(query);
    }
  }
}

/** The classic renderer's WebGL 2 context (null: a node renderer) */
function webgl(renderer: HubRenderer): WebGL2RenderingContext | null {
  return "getContext" in renderer &&
    !(renderer as { isWebGPURenderer?: boolean }).isWebGPURenderer
    ? (renderer.getContext() as WebGL2RenderingContext)
    : null;
}

function round(ms: number): number {
  return Math.round(ms * 100) / 100;
}
