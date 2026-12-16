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
}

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
}

interface RenderObjectLike {
  object?: { name?: string; type?: string; isInstancedMesh?: boolean };
  material?: { name?: string; type?: string };
  context?: { renderTarget?: unknown };
}

interface Wrappable {
  backend?: {
    createRenderPipeline?: (
      renderObject: RenderObjectLike,
      promises: unknown
    ) => unknown;
  };
  _nodes?: { getForRender?: (...args: unknown[]) => unknown };
}

export class HubCompileWatch {
  private playing = false;
  private since = 0;
  private stats: CompileStats = HubCompileWatch.empty();

  private static empty(): CompileStats {
    return { sync: 0, background: 0, nodeMs: 0, hitches: 0, recent: [] };
  }

  /** The renderer's pipelines and TSL builds counted from now on */
  attach(renderer: HubRenderer) {
    const target = renderer as unknown as Wrappable;
    const backend = target.backend;
    const create = backend?.createRenderPipeline;
    if (backend && create) {
      backend.createRenderPipeline = (renderObject, promises) => {
        this.pipeline(renderObject, !promises);
        return create.call(backend, renderObject, promises);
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
        }
        return result;
      };
    }
  }

  /** The loading over: counted from now (the warm-up's work not counted) */
  loaded() {
    this.playing = true;
    this.since = performance.now();
    this.stats = HubCompileWatch.empty();
  }

  /** The island left */
  stop() {
    this.playing = false;
  }

  /** A frame's raw time (ms): a hitch counted */
  frame(raw: number) {
    if (this.playing && raw > HITCH_MS) {
      this.stats.hitches++;
    }
  }

  /** What was compiled while playing */
  read(): CompileStats {
    return { ...this.stats, recent: [...this.stats.recent] };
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
    });
    if (this.stats.recent.length > KEPT) {
      this.stats.recent.shift();
    }
  }
}
