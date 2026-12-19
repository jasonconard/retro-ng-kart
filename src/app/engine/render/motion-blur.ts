// (types only: three/webgpu comes from the renderer's factory, loaded on demand)
import type * as ThreeWebGPU from "three/webgpu";
import type { Settings } from "../../shared/services/settings.service";

/*
 * The motion blur of a boost (the Ultra profile, the setting « Flou de vitesse »):
 * the frame drawn into a target, then onto the screen by a quad that averages a few
 * samples along the line toward the screen's middle (a zoom blur), the middle kept
 * sharp (the kart). Only while a boost's blur shows: otherwise the frame goes to the
 * screen as before, no target, no quad (nothing paid).
 */

/** The samples along the line toward the middle */
export const BLUR_SAMPLES = 8;
/** At full strength, the samples spread over this share of the way to the middle */
export const BLUR_LENGTH = 0.09;
/** The blur starts this far from the middle (height = 1), full past BLUR_OUTER */
export const BLUR_INNER = 0.22;
export const BLUR_OUTER = 0.75;
/** Under this strength nothing is drawn through the target */
export const BLUR_MIN = 0.01;

/** The system asks for reduced motion (the blur off whatever the setting) */
export function prefersReducedMotion(): boolean {
  return (
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** The blur's strength this frame: the boost's, the setting on, motion not reduced */
export function motionBlurAmount(
  settings: Pick<Settings, "motionBlur">,
  boost: number,
  reduced = prefersReducedMotion()
): number {
  return settings.motionBlur && !reduced ? boost : 0;
}

/** Is the frame drawn through the blur (else straight to the screen) */
export function blurDrawn(amount: number): boolean {
  return amount >= BLUR_MIN;
}

type Renderer = ThreeWebGPU.WebGPURenderer;

export class MotionBlur {
  /** The frame drawn here while the blur shows (resized to the screen's buffer) */
  readonly target: ThreeWebGPU.RenderTarget;
  /** The quad drawing the target blurred onto the screen */
  readonly quad: ThreeWebGPU.QuadMesh;
  private readonly strength: { value: number };
  private readonly aspect: { value: number };
  private readonly size: ThreeWebGPU.Vector2;
  private readonly material: ThreeWebGPU.MeshBasicNodeMaterial;

  constructor(webgpu: typeof ThreeWebGPU) {
    const { TSL } = webgpu;
    // (a stencil like the screen's: the trapdoors' pits drawn the same)
    this.target = new webgpu.RenderTarget(1, 1, {
      depthBuffer: true,
      stencilBuffer: true,
    });
    const strength = TSL.uniform(0);
    const aspect = TSL.uniform(1);
    this.strength = strength;
    this.aspect = aspect;
    const map = this.target.texture;
    const st = TSL.uv();
    const toMiddle = st.sub(0.5);
    const far = TSL.length(toMiddle.mul(TSL.vec2(aspect, 1)));
    const step = TSL.smoothstep(BLUR_INNER, BLUR_OUTER, far)
      .mul(strength)
      .mul(BLUR_LENGTH / (BLUR_SAMPLES - 1));
    let sum = TSL.texture(map, st) as unknown as ThreeWebGPU.Node<"vec4">;
    for (let i = 1; i < BLUR_SAMPLES; i++) {
      sum = sum.add(TSL.texture(map, st.sub(toMiddle.mul(step.mul(i)))));
    }
    const material = new webgpu.MeshBasicNodeMaterial();
    material.colorNode = sum.div(BLUR_SAMPLES);
    // (the alpha kept as drawn: the races' canvas is see-through)
    material.blending = webgpu.NoBlending;
    material.depthTest = false;
    material.depthWrite = false;
    material.name = "motion-blur";
    this.material = material;
    this.quad = new webgpu.QuadMesh(material);
    this.size = new webgpu.Vector2();
  }

  /**
   * The frame drawn by `draw` (to the current target: set to the screen by the
   * caller), blurred by `amount` (0..1); below BLUR_MIN straight to the screen
   */
  render(renderer: Renderer, amount: number, draw: () => void) {
    if (!blurDrawn(amount)) {
      draw();
      return;
    }
    const size = renderer.getDrawingBufferSize(this.size);
    const target = this.target;
    if (target.width !== size.x || target.height !== size.y) {
      target.setSize(size.x, size.y);
    }
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    draw();
    renderer.setRenderTarget(previous);
    this.strength.value = Math.min(1, amount);
    this.aspect.value = size.x / Math.max(1, size.y);
    this.quad.render(renderer);
  }

  /**
   * The pipelines of `scene` drawn into the target, and the quad's, made ahead
   * (not at the first boost)
   */
  prime(
    renderer: Renderer,
    scene: ThreeWebGPU.Scene,
    camera: ThreeWebGPU.Camera
  ) {
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    const compiled = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(previous);
    return Promise.all([
      compiled,
      renderer.compileAsync(this.quad, this.quad.camera),
    ]).catch(() => undefined);
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
  }
}
