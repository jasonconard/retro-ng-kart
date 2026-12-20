import type { HubRenderer } from "./hub-node-materials";

/*
 * What the renderer compiles while the island is played (the FPS line, the console's
 * hubDebug.compiles()): WebGPU makes a render pipeline (shaders, the material's state,
 * the target's formats) the first time an object is drawn, at once (a hitch) unless
 * compileAsync made it first, in the background; and three builds a TSL material's
 * shaders (its nodes) on the main thread. Counted from the loading's end: what the
 * warm-up missed. Three's own methods wrapped (internal: looked for, never assumed).
 */

/** A frame this long (ms) counted as a hitch */
export const HITCH_MS = 50;
/** The last compilations kept for the console */
const KEPT = 60;
/** The last hitches kept, with their stages */
const SLOW_KEPT = 12;

/** A pipeline made while playing: where, for what */
export interface CompileEntry {
  /** ms since the loading's end */
  at: number;
  /** At once, in a frame (a hitch), or in the background (compileAsync) */
  sync: boolean;
  /** The screen, or a texture (the discovery's mirror, a shadow) */
  target: "screen" | "texture";
  material: string;
  object: string;
  /** Its named parents, nearest first (an anonymous mesh's owner) */
  parents: string;
  /** Its geometry's attributes (an anonymous mesh told apart) */
  attributes: string;
  /** Where it is on the map (px: x, y), to find an anonymous one */
  where: string;
}

/** A frame over HITCH_MS: where its time went */
export interface SlowFrame {
  /** ms since the loading's end */
  at: number;
  /** Its length (ms: from the frame before) */
  raw: number;
  /** The frame before's own work by stage (ms), the heaviest first */
  stages: [string, number][];
  /**
   * The rest (ms): outside the frame's code (the page, the garbage collector, the
   * regions read, a wait on the GPU)
   */
  outside: number;
  /** What happened just before it (note: a resolution changed...) */
  notes?: string[];
}

/** A note is told with the slow frames of this long after it (ms) */
const NOTE_REACH = 1500;

export interface CompileStats {
  /** Pipelines made at once while playing (each a hitch's share) */
  sync: number;
  /** ...in the background (compileAsync) */
  background: number;
  /** TSL builds' time on the main thread while playing (ms) */
  nodeMs: number;
  /** Frames longer than HITCH_MS while playing */
  hitches: number;
  recent: CompileEntry[];
  /** The last hitches, where their time went */
  slow: SlowFrame[];
  /** The renderer's backend (Safari, an old device: WebGL in WebGPU's place) */
  backend: "webgpu" | "webgl2" | "?";
  /** The quality's changes (the resolution lowered or raised), the last ones */
  quality: QualityChange[];
  /** When the counting began (Date.now(): the log's hours) */
  startedAt: number;
}

/** The quality changed (« Haute → Normale ») */
export interface QualityChange {
  /** ms since the loading's end */
  at: number;
  from: string;
  to: string;
}

/** A line of the log console (the frame counter's Performance level) */
export interface PerfLine {
  /** « 12:04:31 » */
  time: string;
  text: string;
  /** A quality change (cyan), else a compile or a hitch */
  quality: boolean;
}

interface ObjectLike {
  name?: string;
  type?: string;
  isInstancedMesh?: boolean;
  parent?: ObjectLike | null;
  /** Its world matrix (column-major: its position at 12, 13, 14) */
  matrixWorld?: { elements?: ArrayLike<number> };
}

interface RenderObjectLike {
  object?: ObjectLike;
  material?: { name?: string; type?: string };
  geometry?: { attributes?: Record<string, unknown> };
  context?: { renderTarget?: unknown };
}

interface Wrappable {
  backend?: {
    isWebGPUBackend?: boolean;
    createRenderPipeline?: (
      renderObject: RenderObjectLike,
      promises: Promise<unknown>[] | null
    ) => unknown;
  };
  _nodes?: {
    getForRender?: (...args: unknown[]) => unknown;
    _createNodeBuilderState?: (builder: BuilderLike) => unknown;
  };
}

/** A TSL build done (three's NodeBuilder): its shaders' code */
interface BuilderLike {
  vertexShader?: string;
  fragmentShader?: string;
  material?: { name?: string; type?: string };
}

export class HubCompileWatch {
  /**
   * The pipelines made in the background since attached: asked for, and ready (the
   * loading's gauge follows them)
   */
  started = 0;
  ready = 0;
  /** TSL builds' time on the main thread during the loading (ms) */
  loadingNodeMs = 0;
  /**
   * TSL builds during the loading, and those whose shaders were already built (another
   * material of the same code: built for nothing), by material
   */
  loadingBuilds = 0;
  loadingSameBuilds = 0;
  readonly sameBuilds = new Map<string, number>();
  private readonly codes = new Set<string>();
  private playing = false;
  private since = 0;
  private backend: CompileStats["backend"] = "?";
  private lapAt = 0;
  private readonly stages = new Map<string, number>();
  private last: [string, number][] = [];
  private notes: [number, string][] = [];
  private stats: CompileStats = HubCompileWatch.empty();

  private static empty(): CompileStats {
    return {
      sync: 0,
      background: 0,
      nodeMs: 0,
      hitches: 0,
      recent: [],
      slow: [],
      backend: "?",
      quality: [],
      startedAt: Date.now(),
    };
  }

  /** The renderer's pipelines and TSL builds counted from now on */
  attach(renderer: HubRenderer) {
    const target = renderer as unknown as Wrappable;
    const backend = target.backend;
    const create = backend?.createRenderPipeline;
    if (backend) {
      this.backend = backend.isWebGPUBackend ? "webgpu" : "webgl2";
    }
    if (backend && create) {
      this.started = 0;
      this.ready = 0;
      this.loadingNodeMs = 0;
      backend.createRenderPipeline = (renderObject, promises) => {
        this.pipeline(renderObject, !promises);
        const before = promises?.length ?? 0;
        const result = create.call(backend, renderObject, promises);
        // (made in the background: its promise followed, for the loading's gauge)
        if (promises && promises.length > before) {
          this.started++;
          const done = () => {
            this.ready++;
          };
          void promises.at(-1).then(done, done);
        }
        return result;
      };
    }
    const nodes = target._nodes;
    const build = nodes?.getForRender;
    if (nodes && build) {
      nodes.getForRender = (...args: unknown[]) => {
        const start = performance.now();
        const result = build.apply(nodes, args);
        if (this.playing) {
          this.stats.nodeMs += performance.now() - start;
        } else {
          this.loadingNodeMs += performance.now() - start;
        }
        return result;
      };
    }
    const state = nodes?._createNodeBuilderState;
    if (nodes && state) {
      this.loadingBuilds = 0;
      this.loadingSameBuilds = 0;
      this.sameBuilds.clear();
      this.codes.clear();
      nodes._createNodeBuilderState = (builder: BuilderLike) => {
        if (!this.playing) {
          this.loadingBuilds++;
          const code = `${builder.vertexShader ?? ""}\n${builder.fragmentShader ?? ""}`;
          if (this.codes.has(code)) {
            this.loadingSameBuilds++;
            const name =
              builder.material?.name || builder.material?.type || "?";
            this.sameBuilds.set(name, (this.sameBuilds.get(name) ?? 0) + 1);
          } else {
            this.codes.add(code);
          }
        }
        return state.call(nodes, builder);
      };
    }
  }

  /** The loading over: counted from now (the warm-up's work not counted) */
  loaded() {
    this.playing = true;
    this.since = performance.now();
    this.stats = HubCompileWatch.empty();
  }

  /** The quality changed (the resolution lowered or raised): told in the log */
  qualityChanged(from: string, to: string) {
    if (this.playing && from !== to) {
      this.stats.quality.push({
        at: Math.round(performance.now() - this.since),
        from,
        to,
      });
      if (this.stats.quality.length > SLOW_KEPT) {
        this.stats.quality.shift();
      }
    }
  }

  /** The island left */
  stop() {
    this.playing = false;
  }

  /**
   * A frame's raw time (ms): a hitch counted, with the frame before's stages (its
   * work made it late)
   */
  frame(raw: number) {
    if (this.playing && raw > HITCH_MS) {
      this.stats.hitches++;
      const last = this.last;
      const work = last.reduce((sum, [, ms]) => sum + ms, 0);
      this.stats.slow.push({
        at: Math.round(performance.now() - this.since),
        raw: Math.round(raw),
        stages: last
          .filter(([, ms]) => ms >= 1)
          .sort((a, b) => b[1] - a[1])
          .map(([name, ms]) => [name, Math.round(ms)]),
        outside: Math.max(0, Math.round(raw - work)),
        notes: this.recentNotes(),
      });
      if (this.stats.slow.length > SLOW_KEPT) {
        this.stats.slow.shift();
      }
    }
  }

  /**
   * Something that may make the next frames slow (the resolution changed: the GPU's
   * images made again), told with them
   */
  note(text: string) {
    if (this.playing) {
      this.notes.push([performance.now(), text]);
    }
  }

  private recentNotes(): string[] | undefined {
    const now = performance.now();
    this.notes = this.notes.filter(([at]) => now - at < NOTE_REACH);
    return this.notes.length > 0
      ? this.notes.map(([, text]) => text)
      : undefined;
  }

  /** A frame's work begins (its stages timed: lap) */
  begin() {
    this.lapAt = performance.now();
    this.stages.clear();
  }

  /** The time since the last lap given to this stage */
  lap(stage: string) {
    const now = performance.now();
    this.stages.set(stage, (this.stages.get(stage) ?? 0) + now - this.lapAt);
    this.lapAt = now;
  }

  /** The frame's work done: kept for the next frame, if it comes late */
  end() {
    this.lap("autre");
    this.last = [...this.stages];
  }

  /** What was compiled while playing */
  read(): CompileStats {
    return {
      ...this.stats,
      recent: [...this.stats.recent],
      slow: [...this.stats.slow],
      quality: [...this.stats.quality],
      backend: this.backend,
    };
  }

  private pipeline(renderObject: RenderObjectLike, sync: boolean) {
    if (!this.playing) {
      return;
    }
    if (sync) {
      this.stats.sync++;
    } else {
      this.stats.background++;
    }
    const object = renderObject.object;
    const material = renderObject.material;
    this.stats.recent.push({
      at: Math.round(performance.now() - this.since),
      sync,
      target: renderObject.context?.renderTarget ? "texture" : "screen",
      material: material?.name || material?.type || "?",
      object:
        (object?.name || object?.type || "?") +
        (object?.isInstancedMesh ? " (instances)" : ""),
      parents: namedParents(object),
      attributes: Object.keys(renderObject.geometry?.attributes ?? {}).join(
        ","
      ),
      where: mapPosition(object),
    });
    if (this.stats.recent.length > KEPT) {
      this.stats.recent.shift();
    }
  }
}

/** Where an object is on the map (world y = -map y), "" without its matrix */
function mapPosition(object: ObjectLike | undefined): string {
  const elements = object?.matrixWorld?.elements;
  if (!elements || elements.length < 16) {
    return "";
  }
  return `à ${Math.round(elements[12])}, ${Math.round(-elements[13])}`;
}

/** An object's named parents, nearest first (3 at most; the scene's left out) */
function namedParents(object: ObjectLike | undefined): string {
  const names: string[] = [];
  for (
    let parent = object?.parent;
    parent && names.length < 3;
    parent = parent.parent
  ) {
    if (parent.name && parent.type !== "Scene") {
      names.push(parent.name);
    }
  }
  return names.join(" < ");
}

/** The compilations as text (the FPS line's detail, to copy and send) */
export function compileReport(stats: CompileStats, profile: string): string {
  const lines = [
    `${stats.backend} · ${profile} · ${stats.sync} compil. · ${stats.background} en fond · ${stats.hitches} sacc. · nœuds ${Math.round(stats.nodeMs)} ms`,
  ];
  for (const entry of stats.recent.filter((one) => one.sync).slice(-12)) {
    lines.push(
      [
        `${(entry.at / 1000).toFixed(1)} s`,
        entry.target === "screen" ? "écran" : "texture",
        entry.material,
        entry.object,
        entry.parents,
        entry.attributes,
        entry.where,
      ]
        .filter(Boolean)
        .join(" · ")
    );
  }
  const slow = stats.slow.slice(-8);
  if (slow.length > 0) {
    lines.push("Images lentes (le travail de l'image d'avant, en ms) :");
  }
  for (const frame of slow) {
    const parts = [
      ...frame.stages.slice(0, 4).map(([name, ms]) => `${name} ${ms}`),
      `hors code ${frame.outside}`,
      ...(frame.notes ?? []),
    ];
    lines.push(
      `${(frame.at / 1000).toFixed(1)} s · ${frame.raw} ms : ${parts.join(" · ")}`
    );
  }
  return lines.join("\n");
}

/** « 12:04:31 » for a Date.now() */
function clockOf(ms: number): string {
  const date = new Date(ms);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

/**
 * The log console's lines (the frame counter's Performance level): the compiles made
 * at once, the hitches and the quality's changes, the last `count`, oldest first
 */
export function perfLog(stats: CompileStats, count = 4): PerfLine[] {
  const lines: (Omit<PerfLine, "time"> & { at: number })[] = [
    ...stats.recent
      .filter((entry) => entry.sync)
      .map((entry) => ({
        at: entry.at,
        text: `compil. ${entry.material || "matériau"}${entry.object ? ` · ${entry.object}` : ""}`,
        quality: false,
      })),
    ...stats.slow.map((frame) => ({
      at: frame.at,
      text: `saccade ${frame.raw} ms${frame.stages[0] ? ` · ${frame.stages[0][0]}` : ""}`,
      quality: false,
    })),
    ...stats.quality.map((change) => ({
      at: change.at,
      text: `qualité ${change.from} → ${change.to}`,
      quality: true,
    })),
  ];
  return lines
    .sort((a, b) => a.at - b.at)
    .slice(-count)
    .map(({ at, text, quality }) => ({
      time: clockOf(stats.startedAt + at),
      text,
      quality,
    }));
}
