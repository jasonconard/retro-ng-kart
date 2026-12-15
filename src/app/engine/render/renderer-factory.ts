import {
  Object3D,
  Points,
  PointsMaterial,
  WebGLRenderer,
  WebGLRendererParameters,
} from "three";
// (types only: three/webgpu is loaded on demand, out of the initial bundle)
import type * as ThreeWebGPU from "three/webgpu";
import { RendererChoice, RendererUsed, rendererUsed } from "./renderer-choice";

/*
 * The renderers' factory: WebGL (the default, the path the game always had), or
 * WebGPU (experimental: three's WebGPURenderer, node materials, falling back to its
 * own WebGL 2 backend where the browser has no WebGPU).
 *
 * WebGPURenderer ignores onBeforeCompile and has no ShaderMaterial: only the views
 * without any GLSL may use it (the classic races, the garage's showroom). The hub
 * stays on a WebGLRenderer whatever the setting (TODO step 8: its shaders in TSL),
 * but behind its debug flag (`?hubRenderer=nodes`, hub-node-materials.ts).
 */

export type ThreeWebGPUModule = typeof ThreeWebGPU;
export type AnyRenderer = WebGLRenderer | ThreeWebGPU.WebGPURenderer;

export interface RendererOptions {
  choice: RendererChoice;
  canvas?: HTMLCanvasElement;
  alpha?: boolean;
  antialias?: boolean;
  powerPreference?: "high-performance" | "low-power";
  preserveDrawingBuffer?: boolean;
  stencil?: boolean;
  /** WebGPU only: WebGPURenderer on its WebGL 2 backend even where WebGPU is there */
  forceWebGL?: boolean;
  /** WebGPU only: the device lost (the renderer can't draw any more) */
  onDeviceLost?: (message: string) => void;
}

export interface CreatedRenderer {
  renderer: AnyRenderer;
  used: RendererUsed;
  /** three/webgpu, loaded (WebGPU only): its node materials */
  webgpu: ThreeWebGPUModule | null;
}

/** Where the modules come from (replaced by the tests) */
export const rendererLoaders = {
  webgpu: (): Promise<ThreeWebGPUModule> => import("three/webgpu"),
  webgl: (parameters: WebGLRendererParameters) => new WebGLRenderer(parameters),
  hasWebGPU: () => typeof navigator !== "undefined" && "gpu" in navigator,
};

/** Whether this choice asks for WebGPURenderer */
export function wantsWebGPU(choice: RendererChoice): boolean {
  return (
    choice === "webgpu" || (choice === "auto" && rendererLoaders.hasWebGPU())
  );
}

/**
 * A renderer for a choice, ready to draw (WebGPU: initialised; WebGL at once, the
 * path as it always was). WebGPU failing (the module, its init): WebGL.
 */
export async function createRenderer(
  options: RendererOptions
): Promise<CreatedRenderer> {
  const { choice, onDeviceLost, forceWebGL, ...parameters } = options;
  if (wantsWebGPU(choice)) {
    let renderer: ThreeWebGPU.WebGPURenderer | null = null;
    try {
      const webgpu = await rendererLoaders.webgpu();
      renderer = new webgpu.WebGPURenderer(
        forceWebGL ? { ...parameters, forceWebGL } : parameters
      );
      renderer.onDeviceLost = (info) => {
        console.warn(`Rendu ${info.api} perdu : ${info.message}`);
        onDeviceLost?.(info.message);
      };
      await renderer.init();
      const backend = renderer.backend as { isWebGPUBackend?: boolean };
      const used: RendererUsed = backend.isWebGPUBackend
        ? "webgpu"
        : "webgpu-gl";
      rendererUsed.set(used);
      return { renderer, used, webgpu };
    } catch (error) {
      console.warn("WebGPU indisponible, rendu WebGL", error);
      renderer?.dispose();
    }
  }
  return createWebGLRenderer(parameters);
}

/** A WebGL renderer, at once (the default; a WebGPU device lost) */
export function createWebGLRenderer(
  parameters: WebGLRendererParameters
): CreatedRenderer {
  const renderer = rendererLoaders.webgl(parameters);
  rendererUsed.set("webgl");
  return { renderer, used: "webgl", webgpu: null };
}

/**
 * WebGPU draws points 1 px wide whatever their size: the points bigger than that
 * (the splashes' droplets) drawn as instanced sprites instead, the same size, the
 * same positions (their buffer shared: updated as before). The points kept, their
 * material hidden, the sprites their children (removed and disposed with them).
 * Returns the undo (a WebGL renderer back).
 */
export function adaptPointsForWebGPU(
  root: Object3D,
  webgpu: ThreeWebGPUModule
): () => void {
  const undo: (() => void)[] = [];
  const found: Points[] = [];
  root.traverse((object) => {
    if (
      object instanceof Points &&
      object.material instanceof PointsMaterial &&
      object.material.size > 1 / 1000
    ) {
      found.push(object);
    }
  });
  for (const points of found) {
    const source = points.material as PointsMaterial;
    const position = points.geometry.getAttribute("position");
    const material = new webgpu.PointsNodeMaterial({
      color: source.color,
      size: source.size,
      sizeAttenuation: source.sizeAttenuation,
      transparent: source.transparent,
      opacity: source.opacity,
      depthWrite: source.depthWrite,
      depthTest: source.depthTest,
      map: source.map,
    });
    material.positionNode = webgpu.TSL.instancedBufferAttribute(
      position as ThreeWebGPU.BufferAttribute
    );
    const sprite = new webgpu.Sprite(material);
    sprite.count = position.count;
    sprite.frustumCulled = false;
    sprite.renderOrder = points.renderOrder;
    points.add(sprite);
    source.visible = false;
    const dispose = () => material.dispose();
    source.addEventListener("dispose", dispose);
    undo.push(() => {
      source.removeEventListener("dispose", dispose);
      sprite.removeFromParent();
      material.dispose();
      source.visible = true;
    });
  }
  return () => undo.forEach((step) => step());
}
