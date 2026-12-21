/*
 * A render target drawn exactly as the screen is: the same color format (the canvas's,
 * bgra8unorm on Apple's GPUs), the same multisampling, the same color space and the
 * same depth-stencil. WebGPU makes a pipeline per material AND per target's formats:
 * a scene drawn into a target unlike the screen needs all its pipelines made again
 * (the loading's compile twice as long, the discoveries' mirror's ~110 pipelines on
 * top of the screen's ~130). Drawn into a target like the screen, its pipelines are
 * the screen's own: none more.
 *
 * Every target the island's scene is drawn into goes through here: the discoveries'
 * mirror and photo, the motion blur and heat haze's; the drawn style's outlines
 * tomorrow (their pass reading the scene's target: switched on without a single new
 * pipeline, no freeze).
 */

interface TargetLike {
  samples: number;
  depthBuffer: boolean;
  stencilBuffer: boolean;
  texture: { colorSpace: string; internalFormat?: string | null };
}

interface RendererLike {
  /** MSAA's samples (0: none) */
  readonly samples: number;
  outputColorSpace: string;
  /** three's backend (its utils: internal, looked for, never assumed) */
  backend: object;
}

/** The targets made like the screen (likeScreen) */
const SCREEN_LIKE = new WeakSet<object>();

/** three's render contexts (internal: looked for, never assumed) */
interface ContextsInsides {
  get?: (
    target: object | null,
    mrt?: unknown,
    depth?: number,
    camera?: unknown
  ) => { stateKey?: string };
}

/** The render contexts already sharing the screen's builds */
const SHARING = new WeakSet<object>();

/**
 * The materials' TSL builds of a target made like the screen shared with the screen's:
 * three keys a build by its render context's state (the target's formats, « default »
 * for the screen), so each material was built again for the mirror, the photo, the
 * blur (the loading's TSL a good deal longer) for the same shaders, the same pipelines.
 * Their context's state is the screen's: one build for both.
 */
function shareScreenBuilds(renderer: object) {
  const contexts = (renderer as { _renderContexts?: ContextsInsides })
    ._renderContexts;
  const get = contexts?.get;
  if (!contexts || !get || SHARING.has(contexts)) {
    return;
  }
  SHARING.add(contexts);
  contexts.get = (target, mrt = null, depth = 0, camera = null) => {
    const context = get.call(contexts, target, mrt, depth, camera);
    if (target && SCREEN_LIKE.has(target)) {
      const screen = get.call(contexts, null, mrt, depth, camera).stateKey;
      if (typeof screen === "string") {
        context.stateKey = screen;
      }
    }
    return context;
  };
}

interface BackendInsides {
  isWebGPUBackend?: boolean;
  utils?: { getPreferredCanvasFormat?: () => string };
}

/**
 * The target made like the screen, before it is first drawn (its textures made
 * then); true when its pixels come in the canvas's BGRA order (read back: red and
 * blue swapped, `bgraToRgba`)
 */
export function likeScreen(
  target: TargetLike,
  renderer: RendererLike
): boolean {
  target.samples = renderer.samples;
  target.depthBuffer = true;
  target.stencilBuffer = true;
  target.texture.colorSpace = renderer.outputColorSpace;
  SCREEN_LIKE.add(target);
  shareScreenBuilds(renderer);
  // (WebGPU only: the WebGL 2 backend reads `internalFormat` as a GL format)
  const backend = renderer.backend as BackendInsides;
  const format = backend.isWebGPUBackend
    ? backend.utils?.getPreferredCanvasFormat?.()
    : undefined;
  if (format && format !== "rgba8unorm") {
    target.texture.internalFormat = format;
    return format === "bgra8unorm";
  }
  return false;
}

/** BGRA pixels put in RGBA order (in place) */
export function bgraToRgba(pixels: Uint8Array): Uint8Array {
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const blue = pixels[i];
    pixels[i] = pixels[i + 2];
    pixels[i + 2] = blue;
  }
  return pixels;
}

/**
 * The pixels made opaque (in place): the grass and the crops write a lower alpha (no
 * outlines on them, render/outline.ts), unseen on the opaque screen, kept out of an
 * image read back (the notebook's photos)
 */
export function opaquePixels(pixels: Uint8Array): Uint8Array {
  for (let i = 3; i < pixels.length; i += 4) {
    pixels[i] = 255;
  }
  return pixels;
}
