/**
 * The largest texture a GPU must accept (WebGPU's maxTextureDimension2D by default,
 * WebGL 2's on most cards): a drawing buffer wider makes an invalid texture, and
 * every frame after it an error (« Invalid TextureView »), nothing drawn.
 */
export const MAX_CANVAS_SIDE = 8192;

/**
 * A renderer's pixel ratio kept so that its canvas stays within MAX_CANVAS_SIDE (a very
 * wide screen at a high resolution profile: ×2 on 5 120 CSS px)
 */
export function capPixelRatio(
  ratio: number,
  container: { clientWidth: number; clientHeight: number } | null | undefined
): number {
  const side = Math.max(
    container?.clientWidth ?? 0,
    container?.clientHeight ?? 0
  );
  return side > 0 ? Math.min(ratio, MAX_CANVAS_SIDE / side) : ratio;
}
