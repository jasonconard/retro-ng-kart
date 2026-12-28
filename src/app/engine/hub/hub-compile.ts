import type { Camera, Material, Object3D, RenderTarget, Scene } from "three";
import type { HubRenderer } from "./hub-node-materials";

/*
 * The island's warm-up (HubService.compileNodes): WebGPU makes a render pipeline
 * (shaders, the material's state, the image's formats) the first time an object is
 * drawn, at once, a hitch, unless compileAsync made it first, in the background. Three's
 * compileAsync takes the objects as a frame would (in the camera's view, shown, on its
 * layers, for the image drawn to now): here, as asked, every one of them, for any image.
 */

/** A layer the camera doesn't draw: new objects wait there for their shaders */
export const WARM_LAYER = 31;

/** How a compile is made (HubService.compileNodes) */
export interface CompileOptions {
  /**
   * Its objects out of the camera's view too, and the hidden ones (the grass until
   * its first fill, the decks and far models shown by distance, the materials waiting
   * for their texture): their lights never (a light more changes every material's
   * environment: all built again)
   */
  everywhere?: boolean;
  /** The image drawn to (null: the screen) */
  target?: RenderTarget | null;
  /** Run round its start (the props' empty types shown meanwhile) */
  reveal?: (compile: () => void) => void;
}

/**
 * The renderer's compileAsync on `object`, the camera seeing the warm-up's hidden
 * layer, `everywhere` nothing culled, drawn to `target`: all set back once three has
 * read the objects (at once, before its first wait); the target again once it is
 * done (three puts back the one it found at each of its steps)
 */
export function compileEverywhere(
  renderer: HubRenderer,
  object: Object3D,
  camera: Camera,
  scene: Scene | null,
  options: CompileOptions
): Promise<unknown> {
  const culled: Object3D[] = [];
  const hidden: Object3D[] = [];
  const unseen: Material[] = [];
  if (options.everywhere) {
    object.traverse((child) => {
      if (child.frustumCulled) {
        child.frustumCulled = false;
        culled.push(child);
      }
      if (!child.visible && !hasLight(child)) {
        child.visible = true;
        hidden.push(child);
      }
      const material = (child as { material?: Material | Material[] }).material;
      for (const one of [material ?? []].flat()) {
        if (!one.visible) {
          one.visible = true;
          unseen.push(one);
        }
      }
    });
  }
  const mask = camera.layers.mask;
  camera.layers.enable(WARM_LAYER);
  const previous = renderer.getRenderTarget();
  if (options.target) {
    renderer.setRenderTarget(options.target);
  }
  try {
    const compiled = renderer.compileAsync(object, camera, scene);
    const target = options.target;
    return target
      ? compiled.finally(() => {
          if (renderer.getRenderTarget() === target) {
            renderer.setRenderTarget(previous);
          }
        })
      : compiled;
  } finally {
    if (options.target) {
      renderer.setRenderTarget(previous);
    }
    camera.layers.mask = mask;
    for (const child of culled) {
      child.frustumCulled = true;
    }
    for (const child of hidden) {
      child.visible = false;
    }
    for (const material of unseen) {
      material.visible = false;
    }
  }
}

/** A light in this object or under it */
function hasLight(object: Object3D): boolean {
  let found = false;
  object.traverse((child) => {
    found ||= (child as { isLight?: boolean }).isLight === true;
  });
  return found;
}

interface Counted {
  usedTimes?: number;
}

interface PipelineLike extends Counted {
  vertexProgram?: Counted;
  fragmentProgram?: Counted;
}

interface KeepInsides {
  _pipelines?: {
    getForRender?: (...args: unknown[]) => PipelineLike | undefined;
  } | null;
  _nodes?: {
    getForRender?: (...args: unknown[]) => Counted | undefined;
  } | null;
}

/**
 * What the renderer compiled kept as long as it lives (the island's: disposed when it
 * is left). Three lets a pipeline, its shaders and its TSL build go with the last
 * object using them: a prop type's mesh grown (a new one in its place), a circuit's
 * traps let go then found again were compiled again, at once, in a frame. Each one
 * counted once more, never back to none. Three's insides: looked for, never assumed.
 */
export function keepCompiled(renderer: HubRenderer) {
  const insides = renderer as unknown as KeepInsides;
  const kept = new WeakSet<object>();
  const keep = (one: Counted | undefined) => {
    if (one && typeof one.usedTimes === "number" && !kept.has(one)) {
      kept.add(one);
      one.usedTimes++;
    }
  };
  const pipelines = insides._pipelines;
  const pipelineFor = pipelines?.getForRender;
  if (pipelines && pipelineFor) {
    pipelines.getForRender = (...args: unknown[]) => {
      const pipeline = pipelineFor.apply(pipelines, args);
      keep(pipeline);
      keep(pipeline?.vertexProgram);
      keep(pipeline?.fragmentProgram);
      return pipeline;
    };
  }
  const nodes = insides._nodes;
  const nodesFor = nodes?.getForRender;
  if (nodes && nodesFor) {
    nodes.getForRender = (...args: unknown[]) => {
      const state = nodesFor.apply(nodes, args);
      keep(state);
      return state;
    };
  }
}

/** Under the loading screen, a real frame waited for this often (ms): its gauge */
const REAL_FRAME_EVERY = 400;

/**
 * Three's compileAsync waits for the next frame after every 8 ms of work, 100 ms when
 * none comes: on an iPad compiling, none does, hundreds of waits, over a minute of a
 * first loading. Under the loading screen there is nothing to keep smooth: until the
 * returned function is called, a frame asked for comes at once (in a task of its own),
 * a real one now and then for the gauge.
 */
export function hurryFrames(target: Window = window): () => void {
  const real = target.requestAnimationFrame;
  const channel = new MessageChannel();
  let waiting: FrameRequestCallback[] = [];
  let last = performance.now();
  channel.port1.onmessage = () => {
    const now = performance.now();
    const due = waiting;
    waiting = [];
    for (const callback of due) {
      callback(now);
    }
  };
  const hurried = (callback: FrameRequestCallback): number => {
    const now = performance.now();
    if (now - last >= REAL_FRAME_EVERY) {
      last = now;
      return real.call(target, callback);
    }
    waiting.push(callback);
    if (waiting.length === 1) {
      channel.port2.postMessage(null);
    }
    return 0;
  };
  target.requestAnimationFrame = hurried;
  return () => {
    if (target.requestAnimationFrame === hurried) {
      target.requestAnimationFrame = real;
    }
    // (those still waiting: with the next real frame)
    const left = waiting;
    waiting = [];
    for (const callback of left) {
      real.call(target, callback);
    }
    channel.port1.close();
  };
}
