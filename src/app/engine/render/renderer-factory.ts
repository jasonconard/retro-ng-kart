import {
  BufferAttribute,
  ColorManagement,
  InstancedBufferAttribute,
  Object3D,
  Points,
  PointsMaterial,
} from "three";
// (types only: three/webgpu is loaded on demand, out of the initial bundle)
import type * as ThreeWebGPU from "three/webgpu";
import { RendererChoice, RendererUsed, rendererUsed } from "./renderer-choice";
import { keepTexturesSteady } from "./steady-textures";

/*
 * The renderers' factory: always three's WebGPURenderer (node materials, TSL), on
 * WebGPU where the browser gives an adapter, else on its own WebGL 2 backend (the
 * fallback: the devices without WebGPU). three/webgpu is loaded on demand (the
 * menus don't need it).
 */

export type ThreeWebGPUModule = typeof ThreeWebGPU;

/**
 * A render with three's color management on (the menus' karts: the showroom, the
 * garage's pictures). The island and the races turn it off for good when their
 * modules load (their colors as written, the output linear), and WebGPURenderer's
 * nodes then skip the sRGB output (and the textures' decoding) where the old
 * WebGLRenderer always converted: the karts darker once a race or the island ran.
 * On for the render only (the nodes are built during it).
 */
export function colorManaged<T>(render: () => T): T {
  const was = ColorManagement.enabled;
  ColorManagement.enabled = true;
  try {
    return render();
  } finally {
    ColorManagement.enabled = was;
  }
}
export type AnyRenderer = ThreeWebGPU.WebGPURenderer;

export interface RendererOptions {
  choice: RendererChoice;
  canvas?: HTMLCanvasElement;
  alpha?: boolean;
  antialias?: boolean;
  powerPreference?: "high-performance" | "low-power";
  stencil?: boolean;
  /** On the WebGL 2 backend whatever the choice (a debug flag, a device lost) */
  forceWebGL?: boolean;
  /** The device lost (the renderer can't draw any more) */
  onDeviceLost?: (message: string) => void;
  /** The GPU's time measured (timestamp queries: the debug's measures) */
  trackTimestamp?: boolean;
}

export interface CreatedRenderer {
  renderer: AnyRenderer;
  used: RendererUsed;
  /** three/webgpu, loaded: its node materials */
  webgpu: ThreeWebGPUModule;
}

/** Where the modules come from (replaced by the tests) */
export const rendererLoaders = {
  webgpu: (): Promise<ThreeWebGPUModule> => import("three/webgpu"),
  /** Whether the browser gives a WebGPU adapter (auto: else the WebGL 2 backend) */
  adapter: async (): Promise<boolean> => {
    const gpu = (
      globalThis.navigator as
        { gpu?: { requestAdapter(): Promise<unknown> } } | undefined
    )?.gpu;
    try {
      return !!(await gpu?.requestAdapter());
    } catch {
      return false;
    }
  },
  /**
   * La carte graphique vraiment donnée (demandée puis rendue), null sans WebGPU dans
   * ce navigateur
   */
  device: async (): Promise<boolean | null> => {
    const gpu = (
      globalThis.navigator as
        | {
            gpu?: {
              requestAdapter(): Promise<{
                requestDevice(): Promise<{ destroy(): void }>;
              } | null>;
            };
          }
        | undefined
    )?.gpu;
    if (!gpu) {
      return null;
    }
    try {
      const device = await (await gpu.requestAdapter())?.requestDevice();
      device?.destroy();
      return !!device;
    } catch {
      return false;
    }
  },
};

/** Entre deux demandes de la carte graphique perdue (ms) */
const DEVICE_RETRY = 500;

/**
 * Après une perte, le navigateur peut refuser la carte graphique quelques secondes :
 * redemandée jusqu'à `wait` ms (au-delà, le démarrage se fera en WebGL 2, bien plus
 * long à charger)
 */
export async function deviceBack(wait: number): Promise<boolean> {
  const until = performance.now() + wait;
  for (;;) {
    const back = await rendererLoaders.device();
    if (back !== false) {
      return back === true;
    }
    if (performance.now() >= until) {
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, DEVICE_RETRY));
  }
}

/** Whether this choice draws on the WebGL 2 backend (auto: no WebGPU adapter) */
async function onWebGL2(options: RendererOptions): Promise<boolean> {
  if (options.forceWebGL || options.choice === "webgl2") {
    return true;
  }
  // (webgpu forced: three falls back to WebGL 2 by itself where WebGPU is missing)
  return options.choice === "auto" && !(await rendererLoaders.adapter());
}

/**
 * La carte graphique reprise par Safari (iPad : au chargement, faute de mémoire) a pour
 * raison « destroyed », comme notre propre `dispose` : three la passe sous silence.
 * Dite ici quand ce n'est pas nous qui l'avons rendue. La page quittée ou rechargée :
 * sa mémoire rendue aussitôt, sinon la partie suivante se charge à côté de l'ancienne
 */
function watchDestroyed(renderer: ThreeWebGPU.WebGPURenderer) {
  const device = (
    renderer.backend as {
      device?: {
        lost?: Promise<{ reason?: string; message?: string }>;
        destroy?: () => void;
      } | null;
    }
  ).device;
  if (!device?.lost) {
    return;
  }
  let released = false;
  const leave = (event: PageTransitionEvent) => {
    // (gardée par le navigateur pour un retour en arrière : rien rendu)
    if (!event.persisted) {
      released = true;
      device.destroy?.();
    }
  };
  globalThis.addEventListener?.("pagehide", leave);
  const dispose = renderer.dispose.bind(renderer);
  renderer.dispose = () => {
    released = true;
    globalThis.removeEventListener?.("pagehide", leave);
    return dispose();
  };
  void device.lost.then((info) => {
    if (released || info.reason !== "destroyed") {
      return;
    }
    // (plus rien à dessiner : three s'arrête, sans erreur à chaque image)
    (renderer as unknown as { _isDeviceLost: boolean })._isDeviceLost = true;
    renderer.onDeviceLost({
      api: "WebGPU",
      message: info.message || "destroyed",
      reason: "destroyed",
      originalEvent: info,
    });
  });
}

/**
 * A WebGPURenderer for a choice, initialised (ready to draw). WebGPU failing to
 * start: made again on the WebGL 2 backend.
 */
export async function createRenderer(
  options: RendererOptions
): Promise<CreatedRenderer> {
  const { choice, onDeviceLost, forceWebGL, trackTimestamp, ...parameters } =
    options;
  const [webgpu, webgl2] = await Promise.all([
    rendererLoaders.webgpu(),
    onWebGL2({ choice, forceWebGL }),
  ]);
  const make = async (force: boolean) => {
    const renderer = new webgpu.WebGPURenderer({
      ...parameters,
      ...(force ? { forceWebGL: true } : {}),
      ...(trackTimestamp ? { trackTimestamp } : {}),
    });
    keepTexturesSteady(renderer);
    renderer.onDeviceLost = (info) => {
      console.warn(`Rendu ${info.api} perdu : ${info.message}`);
      onDeviceLost?.(info.message);
    };
    try {
      await renderer.init();
    } catch (error) {
      renderer.dispose();
      throw error;
    }
    watchDestroyed(renderer);
    return renderer;
  };
  let renderer: ThreeWebGPU.WebGPURenderer;
  try {
    renderer = await make(webgl2);
  } catch (error) {
    if (webgl2) {
      throw error;
    }
    console.warn("WebGPU indisponible, rendu WebGL 2", error);
    renderer = await make(true);
  }
  const backend = renderer.backend as { isWebGPUBackend?: boolean };
  const used: RendererUsed = backend.isWebGPUBackend ? "webgpu" : "webgl2";
  rendererUsed.set(used);
  return { renderer, used, webgpu };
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
 * again for new ones). Returns the undo.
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
