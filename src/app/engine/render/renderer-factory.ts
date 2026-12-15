import {
  BufferAttribute,
  InstancedBufferAttribute,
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
 * WebGPURenderer ignores onBeforeCompile and has no ShaderMaterial: the views on it
 * have no GLSL (the classic races, the garage's showroom) or their TSL twins (the
 * island: hub-node-materials.ts, its GLSL kept for the WebGLRenderer, the default).
 * Auto: WebGPU only where the browser gives an adapter, else the classic WebGL (never
 * three's WebGL 2 backend: that one only when WebGPU is asked).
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
  /** WebGPU only: the GPU's time measured (timestamp queries: the debug's measures) */
  trackTimestamp?: boolean;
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
  /** Whether the browser gives a WebGPU adapter (auto: else the classic WebGL) */
  adapter: async (): Promise<boolean> => {
    const gpu = (navigator as { gpu?: { requestAdapter(): Promise<unknown> } })
      .gpu;
    try {
      return !!(await gpu?.requestAdapter());
    } catch {
      return false;
    }
  },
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
  const { choice, onDeviceLost, forceWebGL, trackTimestamp, ...parameters } =
    options;
  // (auto: an adapter there, or the classic WebGL; WebGPU asked: three falls back to
  // its WebGL 2 backend by itself)
  if (
    wantsWebGPU(choice) &&
    (choice !== "auto" || forceWebGL || (await rendererLoaders.adapter()))
  ) {
    let renderer: ThreeWebGPU.WebGPURenderer | null = null;
    try {
      const webgpu = await rendererLoaders.webgpu();
      renderer = new webgpu.WebGPURenderer({
        ...parameters,
        ...(forceWebGL ? { forceWebGL } : {}),
        ...(trackTimestamp ? { trackTimestamp } : {}),
      });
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

/** The points drawn as sprites (adaptPointsForWebGPU): not adapted twice */
const ADAPTED = "webgpuSprites";

/**
 * WebGPU draws points 1 px wide whatever their size (and three's WebGL 2 backend
 * gives their texture no uv): the points drawn as instanced sprites instead, the same
 * size, the same positions and colors (their buffers shared: updated as before), the
 * same texture. The points kept, their material hidden, the sprites their children
 * (removed and disposed with them); the material's look (color, opacity) and the
 * draw range followed each draw. Points already adapted left as they are (call it
 * again for new ones). Returns the undo (a WebGL renderer back).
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
      object.material.size > 1 / 1000 &&
      !object.userData[ADAPTED]
    ) {
      found.push(object);
    }
  });
  const { TSL } = webgpu;
  for (const points of found) {
    const source = points.material as PointsMaterial;
    const geometry = points.geometry;
    // (plain attributes: the points' own)
    const position = geometry.getAttribute("position") as BufferAttribute;
    const colors = geometry.getAttribute("color") as
      BufferAttribute | undefined;
    const material = new webgpu.PointsNodeMaterial({
      color: source.color,
      size: source.size,
      sizeAttenuation: source.sizeAttenuation,
      transparent: source.transparent,
      opacity: source.opacity,
      depthWrite: source.depthWrite,
      depthTest: source.depthTest,
      blending: source.blending,
      alphaTest: source.alphaTest,
      fog: source.fog,
      map: source.map,
    });
    // (read once an instance: an instanced attribute on the same array, its version
    // following the points' own, a plain one would be read once a vertex)
    const shared = [position, colors].map((attribute) =>
      attribute
        ? new InstancedBufferAttribute(attribute.array, attribute.itemSize)
        : null
    );
    const [positions, tints] = shared;
    material.positionNode = TSL.instancedBufferAttribute(
      positions as unknown as ThreeWebGPU.InstancedBufferAttribute
    );
    if (source.vertexColors && tints) {
      // (each point's color: an instance's, times the material's and its texture)
      const tint = TSL.instancedBufferAttribute(
        tints as unknown as ThreeWebGPU.InstancedBufferAttribute,
        "vec3"
      ) as unknown as ThreeWebGPU.Node<"vec3">;
      material.colorNode = TSL.vec4(tint, 1).mul(TSL.materialColor);
    }
    const sprite = new webgpu.Sprite(material);
    sprite.count = position.count;
    sprite.frustumCulled = false;
    sprite.renderOrder = points.renderOrder;
    // (the points' look and draw range, changed by their code, followed)
    // (at least 2: the render object's key changes between one instance and more)
    sprite.onBeforeRender = () => {
      [position, colors].forEach((attribute, k) => {
        const copy = shared[k];
        if (attribute && copy && copy.version !== attribute.version) {
          copy.version = attribute.version;
        }
      });
      material.color.copy(source.color);
      material.opacity = source.opacity;
      sprite.count = Math.max(
        2,
        Math.min(position.count, geometry.drawRange.count)
      );
    };
    points.add(sprite);
    points.userData[ADAPTED] = true;
    source.visible = false;
    const dispose = () => material.dispose();
    source.addEventListener("dispose", dispose);
    undo.push(() => {
      source.removeEventListener("dispose", dispose);
      sprite.removeFromParent();
      material.dispose();
      source.visible = true;
      delete points.userData[ADAPTED];
    });
  }
  return () => undo.forEach((step) => step());
}
