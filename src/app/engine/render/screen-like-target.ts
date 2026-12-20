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
