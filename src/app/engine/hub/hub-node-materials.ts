import {
  Color,
  IUniform,
  Material,
  MeshBasicMaterial,
  Object3D,
  ShaderMaterial,
  Texture,
  Vector2,
} from "three";
import type { WebGLRenderer } from "three";
// (types only: three/webgpu is loaded on demand, out of the initial bundle)
import type { WebGPURenderer } from "three/webgpu";

/*
 * The island's materials twice (the WebGPU migration, step 2): the GLSL one (kept, the
 * WebGLRenderer's, the default) and its TSL twin, chosen when the island runs on a
 * node renderer (WebGPURenderer: no ShaderMaterial, no onBeforeCompile). The TSL
 * builders live in hub/tsl (hub-materials.tsl.ts: three/tsl, loaded on demand); this
 * module only holds them once loaded (`hubNodes()`: null on the WebGL path, nothing
 * changed there), so the island's modules pick a material without importing three/tsl.
 *
 * The node renderer on the island is a debug mode for now (`?hubRenderer=nodes`, or
 * `hubDebug.nodes()`): the materials not yet translated (litByHub's light, the
 * ground, the water, the props...) are drawn by three's own conversion, their vertex
 * colors raw, the remaining ShaderMaterials hidden (`hideUntranslated`).
 */

/** The island's renderer: the WebGL one (the default) or a node renderer (debug) */
export type HubRenderer = WebGLRenderer | WebGPURenderer;

/** A material with its uniforms as the classic ones hold them (GLSL or TSL alike) */
export type HubShaderMaterial<
  U extends Record<string, IUniform> = Record<string, IUniform>,
> = Material & { uniforms: U };

/** A GLSL ShaderMaterial built on these uniforms, typed with them */
export function glslMaterial<U extends Record<string, IUniform>>(
  material: ShaderMaterial
): HubShaderMaterial<U> {
  return material as unknown as HubShaderMaterial<U>;
}

export interface DomeUniforms extends Record<string, IUniform> {
  uTime: IUniform<number>;
  uShow: IUniform<number>;
  uColor: IUniform<Color>;
  uGlow: IUniform<Color>;
}

export interface ShaftRayUniforms extends Record<string, IUniform> {
  uStrength: IUniform<number>;
  uTime: IUniform<number>;
  uSky: IUniform<Color>;
}

/** The shaft's shape the ray's motes fall along (model units) */
export interface ShaftRayShape {
  foot: readonly [number, number];
  roof: number;
  ray: readonly [number, number, number];
}

export interface MirrorUniforms extends Record<string, IUniform> {
  tMap: IUniform<Texture>;
  uSize: IUniform<Vector2>;
  uRadius: IUniform<number>;
  uAlpha: IUniform<number>;
}

export interface FarHoleUniforms {
  uCamera: IUniform<Vector2>;
  uHole: IUniform<number>;
}

/** The wading sprite's uniforms (hub-wade.ts WadeLine) */
export interface WadeUniforms {
  line: IUniform<number>;
  time: IUniform<number>;
}

/** The marker's column of light: its basic material's look */
export interface PadColumnLook {
  color: Color;
  opacity: number;
}

/** The TSL twins of the island's isolated materials (hub/tsl/hub-materials.tsl.ts) */
export interface HubNodeMaterials {
  /** race/hub-dome.ts: the race's translucent wall */
  dome(uniforms: DomeUniforms): HubShaderMaterial<DomeUniforms>;
  /** hub-shaft-ray.ts: the light down the mine's air shaft */
  shaftRay(
    uniforms: ShaftRayUniforms,
    shape: ShaftRayShape
  ): HubShaderMaterial<ShaftRayUniforms>;
  /** hub-mirror.ts: the mirror's image put into the toast's frame */
  mirrorQuad(uniforms: MirrorUniforms): HubShaderMaterial<MirrorUniforms>;
  /** hub-markers.ts: a pad's column of light, its bands rising */
  padColumn(look: PadColumnLook, time: IUniform<number>): Material;
  /**
   * hub-wade.ts: the kart's sprite cut at the waterline, set on its own basic
   * material (its node slots: the node renderer's conversion copies them)
   */
  wadeSprite(material: MeshBasicMaterial, uniforms: WadeUniforms): void;
  /**
   * hub-far.ts: the coarse island's hole round the camera, its vertex colors raw
   * (litByHub, the ground and the far water: step 3)
   */
  farHole(uniforms: FarHoleUniforms): Material;
  /** hub-fauna-track.ts: the creatures' hash of a foot into one pixel */
  faunaSeed(foot: IUniform<Vector2>): Material;
}

let installed: HubNodeMaterials | null = null;

/** The TSL twins, when the island runs on a node renderer (else null: GLSL) */
export function hubNodes(): HubNodeMaterials | null {
  return installed;
}

/** The TSL twins installed (the node renderer's island), or removed (null) */
export function setHubNodes(materials: HubNodeMaterials | null) {
  installed = materials;
}

/** Is it a node renderer (WebGPURenderer, whatever its backend) */
export function isNodeRenderer(
  renderer: HubRenderer | null | undefined
): renderer is WebGPURenderer {
  return (
    (renderer as { isWebGPURenderer?: boolean } | null)?.isWebGPURenderer ===
    true
  );
}

/** The island's renderer asked by the debug flag */
export type HubRendererFlag = "webgl" | "nodes" | "nodes-webgpu";

/** The URL's parameter, the session's key (hubDebug.nodes()) */
export const HUB_RENDERER_PARAM = "hubRenderer";
export const HUB_RENDERER_KEY = "retro-ng-kart.hubRenderer";

/**
 * The island's renderer from the debug flag only (never the public setting: the
 * island is not wholly translated yet): `?hubRenderer=nodes` (WebGPURenderer on its
 * WebGL 2 backend), `?hubRenderer=nodes-webgpu` (on WebGPU itself), before the hash
 * or in the hash route's query; else the session's (`hubDebug.nodes()`); else WebGL
 */
export function hubRendererFlag(
  search: string,
  hash = "",
  stored: string | null = null
): HubRendererFlag {
  const query = hash.includes("?") ? hash.slice(hash.indexOf("?")) : "";
  const asked =
    new URLSearchParams(search).get(HUB_RENDERER_PARAM) ??
    new URLSearchParams(query).get(HUB_RENDERER_PARAM) ??
    stored;
  return asked === "nodes" || asked === "nodes-webgpu" ? asked : "webgl";
}

/**
 * The node renderer's island: the ShaderMaterials not yet translated (the mist, the
 * wake) hidden (a node renderer can't draw them: a white default instead, an error
 * each build). Their objects kept as they are (their code still sets their uniforms)
 */
export function hideUntranslated(root: Object3D): number {
  let hidden = 0;
  root.traverse((object) => {
    const material = (object as { material?: Material | Material[] }).material;
    for (const one of Array.isArray(material) ? material : [material]) {
      if (one instanceof ShaderMaterial && one.visible) {
        one.visible = false;
        hidden++;
      }
    }
  });
  return hidden;
}
