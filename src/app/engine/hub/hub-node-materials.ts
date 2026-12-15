import {
  Color,
  IUniform,
  Material,
  MeshBasicMaterial,
  Object3D,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import type { WebGLRenderer } from "three";
// (types only: three/webgpu is loaded on demand, out of the initial bundle)
import type { Node, WebGPURenderer } from "three/webgpu";
import type { RendererChoice } from "../render/renderer-choice";
import type { HubGroundMode } from "./hub-ground";
import type { HubPropNodes } from "./hub-prop-nodes";

/*
 * The island's materials twice (the WebGPU migration, step 2): the GLSL one (kept, the
 * WebGLRenderer's, the default) and its TSL twin, chosen when the island runs on a
 * node renderer (WebGPURenderer: no ShaderMaterial, no onBeforeCompile). The TSL
 * builders live in hub/tsl (hub-materials.tsl.ts: three/tsl, loaded on demand); this
 * module only holds them once loaded (`hubNodes()`: null on the WebGL path, nothing
 * changed there), so the island's modules pick a material without importing three/tsl.
 *
 * The node renderer on the island: the public setting's WebGPU (experimental, or
 * auto: hubNodePlan), or the debug flag (`?hubRenderer=nodes`, or `hubDebug.nodes()`,
 * to compare): litByHub's light is translated (step 3: hubLit below, its
 * plain users and those with a node extension), the ground's look and the decals too
 * (step 4: `ground`), the water, the wake and the mist (step 5: `water`, `wake`,
 * `mist`), the grass and the crops (step 6), the props with their own patch
 * (step 7a: `props`, hub/tsl/hub-props.tsl.ts), the creatures (step 7b). The
 * classic materials without a patch (the sky, the karts' toon, the sprites, the
 * signs' textures...) are three's own conversion; the points are sprites
 * (renderer-factory.ts adaptPointsForWebGPU); a ShaderMaterial left would be hidden
 * (`hideUntranslated`: none on the island since step 5).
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

/** The grass's shader (hub-grass.ts): its uniforms, its numbers */
export interface GrassShader {
  uniforms: {
    uGrassCenter: IUniform<Vector3>;
    uGrassFoot: IUniform<Vector3[]>;
    uGrassTip: IUniform<Vector3[]>;
    uGrassGround: IUniform<Vector3[]>;
    uGrassSpeck: IUniform<Vector4[]>;
  };
  farKeep: number;
  inner: number;
  thinBand: number;
  modelHeight: number;
}

/** The crops' shader (hub-crops.ts): its uniforms, its numbers */
export interface CropShader {
  uniforms: {
    uCropCenter: IUniform<Vector3>;
    uCropShape: IUniform<Vector4[]>;
    uCropFoot: IUniform<Vector3[]>;
    uCropTop: IUniform<Vector3[]>;
    uCropEar: IUniform<Vector3[]>;
    uCropGround: IUniform<Vector3[]>;
    uCropHeart: IUniform<Vector3[]>;
    uCropTall: IUniform<Vector4[]>;
    uCropCob: IUniform<Vector3[]>;
    uCropSun: IUniform<Vector4>;
  };
  farKeep: number;
  inner: number;
  thinBand: number;
  /** The cob's husk and kernels (linear rgb) */
  cobHusk: readonly [number, number, number];
  cobKernel: readonly [number, number, number];
}

/** The marker's column of light: its basic material's look */
export interface PadColumnLook {
  color: Color;
  opacity: number;
}

/**
 * What litByHub's TSL gives a vertex extension (its GLSL's `// HUB_VERTEX` hook):
 * nodes of the vertex stage
 */
export interface HubLitVertexIn {
  /** The vertex's world position (the instance's and the model's matrices applied) */
  world: Node<"vec3">;
  /** The geometry's own position (model space, before the instance's matrix) */
  position: Node<"vec3">;
  /** The instance's (or the mesh's) foot: its origin in the world */
  foot: Node<"vec3">;
}

export interface HubLitVertexOut {
  /**
   * The vertex moved (world units, added to its world position: projected and lit
   * there, as the GLSL moving `gl_Position` and vHubWorld together)
   */
  offset?: Node<"vec3">;
}

/**
 * What litByHub's TSL gives an albedo extension (its GLSL's `// HUB_ALBEDO` hook):
 * nodes of the fragment stage
 */
export interface HubLitAlbedoIn {
  /** The albedo (the vertex color times the material's, the glow decoded) */
  albedo: Node<"vec3">;
  /** 1 on a glowing fragment (red over 1.5), else 0 */
  glow: Node<"float">;
  /** The fragment's world position (vHubWorld) */
  world: Node<"vec3">;
  /** The facet's world position (flat: vHubFacet) */
  facet: Node<"vec3">;
  /**
   * The fragment's biome (flat: vHubBiome; the one an extension before changed, a
   * ground's join: hubBiomeAt)
   */
  biome: Node<"float">;
  /** The values so far (an extension before may have changed them; else 0, 0, 1) */
  soft: Node<"float">;
  swept: Node<"float">;
  detail: Node<"float">;
}

/** What it may change (the others kept), as the GLSL hook's writable variables */
export interface HubLitAlbedoOut {
  albedo?: Node<"vec3">;
  /** The biome whose weather the fragment gets (hubBiomeAt) */
  biome?: Node<"float">;
  /** 0..1: the facet's normal bent up, its light softened (hubSoft) */
  soft?: Node<"float">;
  /** 0..1: the weather's cover kept off (hubSwept) */
  swept?: Node<"float">;
  /** The ground's texture as a brightness factor kept under a cover (hubDetail) */
  detail?: Node<"float">;
  /** 0..1: how much the fragment glows (hubGlow: a signpost's name lit at night) */
  glow?: Node<"float">;
  /** The fragment's opacity, times the material's (diffuseColor.a: a dust devil's) */
  alpha?: Node<"float">;
}

/**
 * What litByHub's TSL gives a vertex color extension (the vertex stage, after the
 * window decoded: the GLSL patches changing vColor)
 */
export interface HubLitColorIn {
  /** The vertex color (vColor: a lit window decoded) */
  color: Node<"vec3">;
  /** The geometry's own position (model space, before the instance's matrix) */
  position: Node<"vec3">;
  /** The instance's (or the mesh's) foot: its origin in the world */
  foot: Node<"vec3">;
}

/** What litByHub's TSL gives an extension after the light (fragment) */
export interface HubLitLightIn {
  /** The lit color (the light applied, the headlights added) */
  color: Node<"vec3">;
  /** The fragment's world position (vHubWorld) */
  world: Node<"vec3">;
  /** 1 on a glowing fragment, else 0 */
  glow: Node<"float">;
  /** The glow map's light at a world point (hubGlowAt, the material's own function) */
  glowAt: (world: Node<"vec3">) => Node<"vec3">;
}

/**
 * litByHub's extension point on a node renderer (its GLSL `extra.patch`'s twin):
 * functions run while the material's shaders are built (TSL: they may use `If`,
 * `Discard`, `toVar`...), receiving the hook's nodes and returning those they change.
 * Built in hub/tsl (three/tsl), handed to litByHub as `extra.nodes`; `{}`: the plain
 * light (the GLSL patch's look left out: a later step). Chain several with
 * `chainHubLit` (hub/tsl/hub-lit.tsl.ts)
 */
export interface HubLitExtra {
  vertex?: (vertex: HubLitVertexIn) => HubLitVertexOut;
  /** The vertex color changed (vertex stage: passed on smooth, as vColor) */
  color?: (color: HubLitColorIn) => Node<"vec3">;
  albedo?: (albedo: HubLitAlbedoIn) => HubLitAlbedoOut;
  /** The lit color changed (after the light: a steam's moonlight) */
  light?: (light: HubLitLightIn) => Node<"vec3">;
  /**
   * The instance's color applied to the vertex color before the light (the GLSL's
   * vColor: the glow decoded after the tint), not to the lit color (three's own)
   */
  tinted?: boolean;
}

/** A creature's shader (hub-props.ts faunaMaterial): its motion (GLSL), its uniforms */
export interface FaunaShader {
  motion: string;
  uniforms: {
    uRideHeight: IUniform<number>;
    uRideBend: IUniform<number>;
    uWildSize: IUniform<number>;
    uCaveBats: IUniform<Vector4[]>;
  };
}

/** hub-water.ts waterMaterial's variants (its GLSL's defines and hole) */
export interface WaterNodeOptions {
  /** The sea's grid: its waves rolling (WATER_WAVES) */
  waves: boolean;
  /** The plane beyond: nothing drawn in this square round its center (px) */
  hole?: { center: Vector2; half: IUniform<number> };
  /** The chunks' facets: their `hubShore` attribute (WATER_VERTEX_SHORE) */
  vertexShore: boolean;
}

/** The wake's uniforms (hub-wake.ts WakeRibbon) */
export interface WakeUniforms extends Record<string, IUniform> {
  uTime: IUniform<number>;
}

/** The mist's uniforms (hub-mist.ts gorgeMistUniforms) */
export type MistUniforms = Record<string, IUniform>;

/** The TSL twins of the island's isolated materials (hub/tsl/hub-materials.tsl.ts) */
export interface HubNodeMaterials {
  /**
   * hub-light.ts litByHub: the island's light on a vertex-colored basic material
   * (its node slots set: the node renderer's conversion copies them), an extension's
   * hooks run in it
   */
  lit(material: MeshBasicMaterial, extra?: HubLitExtra): void;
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
  /** hub-far.ts: litByHub's extension for the coarse island, its hole round the camera */
  farHole(uniforms: FarHoleUniforms): HubLitExtra;
  /** hub-markers.ts: litByHub's extension for a pad, its glowing ring's waves */
  padLit(time: IUniform<number>): HubLitExtra;
  /** hub-fauna-track.ts: the creatures' hash of a foot into one pixel */
  faunaSeed(foot: IUniform<Vector2>): Material;
  /**
   * hub-grass.ts: the grass's clumps placed, bent (the wind, the kart) and lit in
   * the vertex stage, set on its own basic material (its node slots)
   */
  grass(material: MeshBasicMaterial, shader: GrassShader): void;
  /** hub-crops.ts: the crops' tufts (low or tall: maize, sunflowers), as the grass */
  crops(material: MeshBasicMaterial, shader: CropShader): void;
  /**
   * hub-ground.ts withHubGround: litByHub's extension for a ground material, the
   * ground's look (its noise, its joins, its rock, its sands...), then the circuits'
   * decals (hub-decals.ts)
   */
  ground(mode: HubGroundMode): HubLitExtra;
  /** hub-far.ts: the far island's rivers and lakes (hub-water.ts FAR_WATER) */
  farWater(): HubLitExtra;
  /** hub-materials.ts withMaterialGrain: the pixel-art grain of marked faces */
  grain(): HubLitExtra;
  /** hub-props.ts: litByHub's extensions of the props with their own patch */
  props: HubPropNodes;
  /**
   * hub-props.ts faunaMaterial: litByHub's extension for a creature, its vertices
   * moved by its motion (its GLSL walked as TSL: hub/tsl/hub-fauna.tsl.ts), tinted
   */
  fauna(shader: FaunaShader): HubLitExtra;
  /** Extensions chained (hub/tsl/hub-lit.tsl.ts chainHubLit) */
  chain(...extras: (HubLitExtra | undefined)[]): HubLitExtra;
  /**
   * hub-water.ts: the water's look (bands, shallows, foam, waves, light) set on its
   * basic material (hub/tsl/hub-water.tsl.ts)
   */
  water(material: MeshBasicMaterial, options: WaterNodeOptions): void;
  /** hub-wake.ts: the wake's ribbon behind the kart in the shallows */
  wake(uniforms: WakeUniforms): HubShaderMaterial<WakeUniforms>;
  /** hub-mist.ts: Gorge rouage's mist sheets, `sheet` a sheet's alpha at full mist */
  mist(uniforms: MistUniforms, sheet: number): HubShaderMaterial<MistUniforms>;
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

/** The island's renderer asked by the debug flag (webgl: the classic one forced) */
export type HubRendererFlag = "webgl" | "nodes" | "nodes-webgpu";

/** The URL's parameter, the session's key (hubDebug.nodes()) */
export const HUB_RENDERER_PARAM = "hubRenderer";
export const HUB_RENDERER_KEY = "retro-ng-kart.hubRenderer";

/**
 * The island's renderer asked by the debug flag, to compare (the setting's choice
 * overridden): `?hubRenderer=nodes` (WebGPURenderer on its WebGL 2 backend),
 * `?hubRenderer=nodes-webgpu` (on WebGPU itself), `?hubRenderer=webgl` (the classic
 * WebGLRenderer), before the hash or in the hash route's query; else the session's
 * (`hubDebug.nodes()`); else null (the setting's)
 */
export function hubRendererFlag(
  search: string,
  hash = "",
  stored: string | null = null
): HubRendererFlag | null {
  const query = hash.includes("?") ? hash.slice(hash.indexOf("?")) : "";
  const asked =
    new URLSearchParams(search).get(HUB_RENDERER_PARAM) ??
    new URLSearchParams(query).get(HUB_RENDERER_PARAM) ??
    stored;
  return asked === "nodes" || asked === "nodes-webgpu" || asked === "webgl"
    ? asked
    : null;
}

/** The node renderer the island asks the factory for (null: the classic WebGL) */
export interface HubNodePlan {
  choice: Exclude<RendererChoice, "webgl">;
  /** On three's WebGL 2 backend even where WebGPU is there (the debug's `nodes`) */
  forceWebGL: boolean;
}

/**
 * The island's renderer: the debug flag's if any, else the public setting's (WebGL:
 * the WebGLRenderer and the GLSL, as always; WebGPU: WebGPURenderer and the TSL
 * twins, three's WebGL 2 backend where WebGPU is missing; auto: WebGPU where the
 * browser gives an adapter, else the classic WebGL: renderer-factory.ts). A device
 * lost before (`lost`): the classic WebGL until the page is reloaded
 */
export function hubNodePlan(
  flag: HubRendererFlag | null,
  setting: RendererChoice,
  lost = false
): HubNodePlan | null {
  if (flag === "nodes" || flag === "nodes-webgpu") {
    return { choice: "webgpu", forceWebGL: flag === "nodes" };
  }
  if (flag === "webgl" || setting === "webgl" || lost) {
    return null;
  }
  return { choice: setting, forceWebGL: false };
}

/**
 * The node renderer's island: the ShaderMaterials not yet translated (none of the
 * island's own since step 5: the mist and the wake have their twins) hidden (a node renderer can't draw them: a white default instead, an error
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
