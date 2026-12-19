// (types only: three/webgpu comes from the renderer's factory, loaded on demand)
import type * as ThreeWebGPU from "three/webgpu";
import type { Settings } from "../../shared/services/settings.service";
import { hazeDrawn, hazeUv } from "./heat-haze";

/*
 * The motion blur of a boost (the Ultra profile, the setting « Flou de vitesse »):
 * the frame drawn into a target, then onto the screen by a quad that averages a few
 * samples along the line toward the screen's middle (a zoom blur), the middle kept
 * sharp (the kart). Only while a boost's blur shows: otherwise the frame goes to the
 * screen as before, no target, no quad (nothing paid).
 * The heat haze (render/heat-haze.ts) goes through the same target and the same pass:
 * the blur's quad reads its samples through the haze's offset; the haze alone, its
 * own quad (one sample).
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
  /** The frame drawn here while the blur or the haze shows (the screen's buffer) */
  readonly target: ThreeWebGPU.RenderTarget;
  /** The quad drawing the target blurred (and hazed) onto the screen */
  readonly quad: ThreeWebGPU.QuadMesh;
  /** The quad drawing the target hazed only (no blur: one sample) */
  readonly hazeQuad: ThreeWebGPU.QuadMesh;
  private readonly strength: { value: number };
  private readonly aspect: { value: number };
  private readonly haze: { value: number };
  private readonly time: { value: number };
  private readonly size: ThreeWebGPU.Vector2;
  private readonly materials: ThreeWebGPU.MeshBasicNodeMaterial[];

  constructor(webgpu: typeof ThreeWebGPU) {
    const { TSL } = webgpu;
    // (a stencil like the screen's: the trapdoors' pits drawn the same)
    this.target = new webgpu.RenderTarget(1, 1, {
      depthBuffer: true,
      stencilBuffer: true,
    });
    const strength = TSL.uniform(0);
    const aspect = TSL.uniform(1);
    const haze = TSL.uniform(0);
    const time = TSL.uniform(0);
    this.strength = strength;
    this.aspect = aspect;
    this.haze = haze;
    this.time = time;
    const map = this.target.texture;
    const st = hazeUv(TSL, TSL.uv(), haze, time, aspect);
    const toMiddle = st.sub(0.5);
    const far = TSL.length(toMiddle.mul(TSL.vec2(aspect, 1)));
    const step = TSL.smoothstep(BLUR_INNER, BLUR_OUTER, far)
      .mul(strength)
      .mul(BLUR_LENGTH / (BLUR_SAMPLES - 1));
    let sum = TSL.texture(map, st) as unknown as ThreeWebGPU.Node<"vec4">;
    for (let i = 1; i < BLUR_SAMPLES; i++) {
      sum = sum.add(TSL.texture(map, st.sub(toMiddle.mul(step.mul(i)))));
    }
    const make = (name: string, color: ThreeWebGPU.Node<"vec4">) => {
      const material = new webgpu.MeshBasicNodeMaterial();
      material.colorNode = color;
      // (the alpha kept as drawn: the races' canvas is see-through)
      material.blending = webgpu.NoBlending;
      material.depthTest = false;
      material.depthWrite = false;
      material.name = name;
      return material;
    };
    const blurred = make("motion-blur", sum.div(BLUR_SAMPLES));
    const hazed = make("heat-haze", TSL.texture(map, st));
    this.materials = [blurred, hazed];
    this.quad = new webgpu.QuadMesh(blurred);
    this.hazeQuad = new webgpu.QuadMesh(hazed);
    this.size = new webgpu.Vector2();
  }

  /**
   * The frame drawn by `draw` (to the current target: set to the screen by the
   * caller), blurred by `amount` (0..1) and hazed by `haze` (0..1); both under their
   * minimum, straight to the screen
   */
  render(renderer: Renderer, amount: number, draw: () => void, haze = 0) {
    const blurred = blurDrawn(amount);
    if (!blurred && !hazeDrawn(haze)) {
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
    this.strength.value = blurred ? Math.min(1, amount) : 0;
    this.haze.value = hazeDrawn(haze) ? Math.min(1, haze) : 0;
    // (seconds, wrapped: the sines' precision kept)
    this.time.value = (performance.now() / 1000) % 600;
    this.aspect.value = size.x / Math.max(1, size.y);
    (blurred ? this.quad : this.hazeQuad).render(renderer);
  }

  /**
   * The pipelines of `scene` drawn into the target, and the quads', made ahead
   * (not at the first boost, nor near the first lava)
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
      renderer.compileAsync(this.hazeQuad, this.hazeQuad.camera),
    ]).catch(() => undefined);
  }

  dispose() {
    this.target.dispose();
    for (const material of this.materials) {
      material.dispose();
    }
  }
}
