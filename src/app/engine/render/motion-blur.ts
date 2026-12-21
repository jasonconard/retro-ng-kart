// (types only: three/webgpu comes from the renderer's factory, loaded on demand)
import type * as ThreeWebGPU from "three/webgpu";
import type { Settings } from "../../shared/services/settings.service";
import { hazeDrawn, hazeUv } from "./heat-haze";
import { likeScreen } from "./screen-like-target";
import {
  outlined,
  outlineFade,
  outlineStep,
  outlineTint,
  OutlineUniforms,
  outlineUniforms,
} from "./outline";

/*
 * The motion blur of a boost (the Ultra profile, the setting « Flou de vitesse »):
 * the frame drawn into a target, then onto the screen by a quad that averages a few
 * samples along the line toward the screen's middle (a zoom blur), the middle kept
 * sharp (the kart). Only while a boost's blur shows: otherwise the frame goes to the
 * screen as before, no target, no quad (nothing paid).
 * The heat haze (render/heat-haze.ts) goes through the same target and the same pass:
 * the blur's quad reads its samples through the haze's offset; the haze alone, its
 * own quad (one sample).
 * The drawn style's outlines (render/outline.ts) too: both quads trace them from the
 * target's depth when they are on; on, the frame goes through the target even with no
 * blur nor haze (the haze's quad, at 0: a copy with the outlines).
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
  /**
   * Each quad alone in a scene, drawn as a scene (not by QuadMesh.render): see render
   */
  readonly blurPass: ThreeWebGPU.Scene;
  readonly hazePass: ThreeWebGPU.Scene;
  /** The quads' camera (their triangle placed by its vertex node: any will do) */
  readonly camera: ThreeWebGPU.OrthographicCamera;
  private readonly strength: { value: number };
  private readonly aspect: { value: number };
  private readonly haze: { value: number };
  private readonly time: { value: number };
  /** The outlines' uniforms (render/outline.ts) */
  private readonly outline: OutlineUniforms;
  /** Through the target even with nothing to add (a measure: hubDebug.outlines("copy")) */
  forceTarget = false;
  /** The target's depth (read by the outlines) */
  readonly depth: ThreeWebGPU.DepthTexture;
  private readonly size: ThreeWebGPU.Vector2;
  private readonly materials: ThreeWebGPU.MeshBasicNodeMaterial[];

  constructor(webgpu: typeof ThreeWebGPU, renderer?: Renderer) {
    const { TSL } = webgpu;
    // (a stencil like the screen's: the trapdoors' pits drawn the same; its depth
    // the screen's format, depth24plus-stencil8, kept in a texture for the outlines:
    // the same pipelines)
    const depth = new webgpu.DepthTexture(1, 1);
    depth.format = webgpu.DepthStencilFormat;
    depth.type = webgpu.UnsignedInt248Type;
    this.depth = depth;
    this.target = new webgpu.RenderTarget(1, 1, {
      depthBuffer: true,
      stencilBuffer: true,
      depthTexture: depth,
    });
    // (drawn like the screen: the scene's pipelines the screen's own, none made at
    // the first boost or near the lava; render/screen-like-target.ts)
    if (renderer) {
      likeScreen(this.target, renderer);
    }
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
    const outline = outlineUniforms(webgpu);
    this.outline = outline;
    let sum = TSL.texture(map, st) as unknown as ThreeWebGPU.Node<"vec4">;
    for (let i = 1; i < BLUR_SAMPLES; i++) {
      sum = sum.add(TSL.texture(map, st.sub(toMiddle.mul(step.mul(i)))));
    }
    // (the screen's triangle, as QuadMesh.render sets it while it draws: kept here,
    // the quads drawn as scenes)
    const corner = (values: number[]) =>
      TSL.array(values.map((v) => TSL.float(v)))
        .element(TSL.vertexIndex)
        .toFloat();
    const screen = TSL.vec4(corner([-1, -1, 3]), corner([3, -1, -1]), 0, 1);
    const make = (name: string, color: ThreeWebGPU.Node<"vec4">) => {
      const material = new webgpu.MeshBasicNodeMaterial();
      material.colorNode = color;
      material.vertexNode = screen;
      // (the alpha kept as drawn: the races' canvas is see-through)
      material.blending = webgpu.NoBlending;
      material.depthTest = false;
      material.depthWrite = false;
      material.name = name;
      return material;
    };
    const line = (color: ThreeWebGPU.Node<"vec4">) =>
      outlined(TSL, color, st, depth, map, outline);
    const blurred = make("motion-blur", line(sum.div(BLUR_SAMPLES)));
    const hazed = make(
      "heat-haze",
      line(TSL.texture(map, st) as unknown as ThreeWebGPU.Node<"vec4">)
    );
    this.materials = [blurred, hazed];
    this.quad = new webgpu.QuadMesh(blurred);
    this.hazeQuad = new webgpu.QuadMesh(hazed);
    this.camera = new webgpu.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const pass = (quad: ThreeWebGPU.QuadMesh) => {
      quad.frustumCulled = false;
      const scene = new webgpu.Scene();
      scene.add(quad);
      return scene;
    };
    this.blurPass = pass(this.quad);
    this.hazePass = pass(this.hazeQuad);
    this.size = new webgpu.Vector2();
  }

  /**
   * The outlines on or off for the next frames (the drawn style): `camera`'s depth
   * (its near, far, opening), `night` (0..1) their color, `fogFar` where they fade.
   * Only uniforms: nothing compiled
   */
  setOutline(
    on: boolean,
    camera?: { near: number; far: number; fov: number; aspect: number },
    night = 0,
    fogFar = Infinity
  ) {
    const main = this.outline.main.value;
    main.x = on ? 1 : 0;
    if (!on || !camera) {
      return;
    }
    const [start, end] = outlineFade(fogFar);
    main.z = start;
    main.w = end;
    const tanY = Math.tan(((camera.fov / 2) * Math.PI) / 180);
    this.outline.view.value.set(
      tanY * camera.aspect,
      tanY,
      camera.near,
      camera.far
    );
    outlineTint(night, this.outline.tint.value);
  }

  /** The outlines' uniforms and the target's size (hubDebug.outlines) */
  outlineState(): string {
    const { main, view, tint, size } = this.outline;
    const v = (u: { value: ThreeWebGPU.Vector4 }) =>
      u.value
        .toArray()
        .map((n) => Math.round(n * 1000) / 1000)
        .join(" ");
    return `allumés ${v(main)} · vue ${v(view)} · teinte ${v(tint)} · taille ${v(size)} · cible ${this.target.width}×${this.target.height}`;
  }

  /** Are the outlines on (the frame drawn through the target) */
  get outlining(): boolean {
    return this.outline.main.value.x > 0.5;
  }

  /**
   * The frame drawn by `draw` (to the current target: set to the screen by the
   * caller), blurred by `amount` (0..1) and hazed by `haze` (0..1), outlined if they
   * are on (setOutline); all off, straight to the screen
   */
  render(renderer: Renderer, amount: number, draw: () => void, haze = 0) {
    const blurred = blurDrawn(amount);
    if (!blurred && !hazeDrawn(haze) && !this.outlining && !this.forceTarget) {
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
    if (this.outlining) {
      this.outline.main.value.y = outlineStep(renderer.getPixelRatio());
      this.outline.size.value.set(size.x, size.y, 0, 0);
    }
    // (as a scene, not QuadMesh.render: three draws a QuadMesh to the screen without
    // its multisampling, straight on the canvas, and the next pass drawn to the screen
    // with it (the discovery's mirror, hub-mirror.ts) loads the multisampled buffer
    // instead, the frame before the blur or the haze, and resolves it over the whole
    // canvas: the island frozen under the mirror. Drawn as a scene, with the
    // multisampling as any other: the buffer holds this frame)
    renderer.render(blurred ? this.blurPass : this.hazePass, this.camera);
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
      renderer.compileAsync(this.blurPass, this.camera),
      renderer.compileAsync(this.hazePass, this.camera),
    ]).catch(() => undefined);
  }

  dispose() {
    this.target.dispose();
    this.depth.dispose();
    for (const material of this.materials) {
      material.dispose();
    }
  }
}
