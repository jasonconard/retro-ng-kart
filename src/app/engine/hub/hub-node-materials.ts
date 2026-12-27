import {
  Color,
  IUniform,
  Light,
  Material,
  MeshBasicMaterial,
  Object3D,
  Texture,
  Vector2,
  Vector3,
  Vector4,
} from "three";
// (types only: three/webgpu is loaded on demand, out of the initial bundle)
import type { Node, WebGPURenderer } from "three/webgpu";
import type { RendererChoice } from "../render/renderer-choice";
import type { HubGroundMode } from "./hub-ground";
import type { HubPropNodes } from "./hub-prop-nodes";
import type { ShadowUniforms } from "./hub-shadows";
import type { HorizonUniforms } from "./hub-horizon";
import type { DeepNodes } from "./deep/deep-uniforms";

/*
 * The island's materials in TSL (three's node materials: the island always runs on
 * WebGPURenderer, on WebGPU or on its WebGL 2 backend). The TSL builders live in
 * hub/tsl (hub-materials.tsl.ts: three/tsl, loaded on demand); this module only
 * holds them once loaded (`hubNodes()`), so the island's modules pick a material
 * without importing three/tsl. Not installed (the tests building the island's
 * modules without a renderer): the plain materials, unlit.
 *
 * litByHub's light (hub/tsl/hub-lit.tsl.ts: `lit`, with a node extension, HubLitExtra,
 * for the ground, the decals, the far island, the props with their own look, the
 * creatures), the water, the wake, the grass and the crops, and the
 * isolated materials (the races' dome, the mine's ray of light, the mirror's quad, the
 * pads' columns, the wading kart, the creatures' seed pixel). The classic materials
 * without a look of their own (the sky, the karts' toon, the sprites, the signs'
 * textures...) are three's own conversion; the points are sprites (renderer-factory.ts
 * adaptPointsForWebGPU).
 */

/** The island's renderer (WebGPURenderer, whatever its backend) */
export type HubRenderer = WebGPURenderer;

/** A material holding its uniforms (set by its code, read by its TSL nodes) */
export type HubUniformsMaterial<
  U extends Record<string, IUniform> = Record<string, IUniform>,
> = Material & { uniforms: U };

/**
 * A stand-in while the TSL materials are not installed (the tests): a plain basic
 * material holding the uniforms (its code still sets them), drawing nothing
 */
export function untranslated<U extends Record<string, IUniform>>(
  uniforms: U
): HubUniformsMaterial<U> {
  const material = new MeshBasicMaterial({ visible: false });
  return Object.assign(material, { uniforms });
}

export interface DomeUniforms extends Record<string, IUniform> {
  uTime: IUniform<number>;
  uShow: IUniform<number>;
  uColor: IUniform<Color>;
  uGlow: IUniform<Color>;
}

/** engine/arena/safe-dome.ts: the Survie's safe zone, its radius (map px) */
export interface SafeDomeUniforms extends DomeUniforms {
  uRadius: IUniform<number>;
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
 * What litByHub's TSL gives a vertex extension:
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
   * there)
   */
  offset?: Node<"vec3">;
}

/**
 * What litByHub's TSL gives an albedo extension:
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

/** What it may change (the others kept) */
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
 * window decoded)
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
 * litByHub's extension point: functions run while the material's shaders are built
 * (TSL: they may use `If`, `Discard`, `toVar`...), receiving the hook's nodes and
 * returning those they change. Built in hub/tsl (three/tsl), handed to litByHub;
 * `{}`: the plain light. Chain several with `chainHubLit` (hub/tsl/hub-lit.tsl.ts)
 */
export interface HubLitExtra {
  /**
   * Comment il lit les ombres au sol (hub-shadow-map.ts) : « pixel » à chaque pixel
   * (le sol, les routes, les tabliers), « foot » une fois par sommet au pied de
   * l'objet, au-dessus de son sommet (les décors, les animaux : l'arbre pas assombri
   * par sa propre ombre, le buisson sous un arbre si), « moved » une fois par sommet là
   * où il est (les animaux, déplacés par leur vertex shader : l'ombre suivie pendant
   * qu'ils bougent), « none » pas du tout (le relief lointain) ; par défaut « foot »
   */
  shadow?: "pixel" | "foot" | "moved" | "none";
  vertex?: (vertex: HubLitVertexIn) => HubLitVertexOut;
  /** The vertex color changed (vertex stage: passed on smooth, as vColor) */
  color?: (color: HubLitColorIn) => Node<"vec3">;
  albedo?: (albedo: HubLitAlbedoIn) => HubLitAlbedoOut;
  /** The normal it is lit by, from the facet's (world, unit): a twisted deck's plates */
  normal?: (normal: { normal: Node<"vec3"> }) => Node<"vec3">;
  /** The lit color changed (after the light: a steam's moonlight) */
  light?: (light: HubLitLightIn) => Node<"vec3">;
  /**
   * The instance's color applied to the vertex color before the light (the old
   * vColor: the glow decoded after the tint), not to the lit color (three's own)
   */
  tinted?: boolean;
}

/**
 * A creature's shader (hub-props.ts faunaMaterial): its motion (a motion script,
 * hub/tsl/motion-script.ts), its uniforms
 */
export interface FaunaShader {
  motion: string;
  uniforms: {
    uRideHeight: IUniform<number>;
    uRideBend: IUniform<number>;
    uWildSize: IUniform<number>;
    uCaveBats: IUniform<Vector4[]>;
  };
}

/** hub-water.ts waterMaterial's variants (its waves, its hole, its shore) */
export interface WaterNodeOptions {
  /** The sea's grid: its waves rolling (WATER_WAVES) */
  waves: boolean;
  /** The plane beyond: nothing drawn in this square round its center (px) */
  hole?: { center: Vector2; half: IUniform<number> };
  /** The chunks' facets: their `hubShore` attribute (WATER_VERTEX_SHORE) */
  vertexShore: boolean;
  /**
   * Le niveau de la mer (px, monde) : les facettes des morceaux à ce niveau sont la mer
   * le long des côtes (le liseré du style dessiné de la mer), au-dessus des rivières et
   * des lacs (le leur, plus fin)
   */
  seaLevel?: number;
}

/** The wake's uniforms (hub-wake.ts WakeRibbon) */
export interface WakeUniforms extends Record<string, IUniform> {
  uTime: IUniform<number>;
}

/** engine/arena/paint-layer.ts: the Peinture's floor */
export interface PaintUniforms extends Record<string, IUniform> {
  /** The grid's texture: red the blues' cells, green the reds' (filtered: soft) */
  tPaint: IUniform<Texture>;
  uBlue: IUniform<Color>;
  uRed: IUniform<Color>;
}

/** forges/lava-view.ts : la lave vivante de la Vallée des forges */
export interface LavaUniforms extends Record<string, IUniform> {
  /** Les plaques (forges/lava-plates.ts) : loin d'une fente, leur teinte, un bruit doux */
  tPlates: IUniform<Texture>;
  uLavaTime: IUniform<number>;
  uLava: IUniform<Color>;
}

/** The island's TSL materials (hub/tsl/hub-materials.tsl.ts) */
export interface HubNodeMaterials {
  /**
   * hub-light.ts litByHub: the island's light on a vertex-colored basic material
   * (its node slots set: WebGPURenderer's conversion copies them), an extension's
   * hooks run in it
   */
  lit(material: MeshBasicMaterial, extra?: HubLitExtra): void;
  /** race/hub-dome.ts: the race's translucent wall */
  dome(uniforms: DomeUniforms): HubUniformsMaterial<DomeUniforms>;
  /** engine/arena/safe-dome.ts: the Survie's safe zone, the dome's look shrinking */
  safeDome(uniforms: SafeDomeUniforms): HubUniformsMaterial<SafeDomeUniforms>;
  /** hub-shaft-ray.ts: the light down the mine's air shaft */
  shaftRay(
    uniforms: ShaftRayUniforms,
    shape: ShaftRayShape
  ): HubUniformsMaterial<ShaftRayUniforms>;
  /** hub-mirror.ts: the mirror's image put into the toast's frame */
  mirrorQuad(uniforms: MirrorUniforms): HubUniformsMaterial<MirrorUniforms>;
  /** hub-markers.ts: a pad's column of light, its bands rising */
  padColumn(look: PadColumnLook, time: IUniform<number>): Material;
  /**
   * hub-wade.ts: the kart's sprite cut at the waterline, set on its own basic
   * material (its node slots: WebGPURenderer's conversion copies them)
   */
  wadeSprite(material: MeshBasicMaterial, uniforms: WadeUniforms): void;
  /**
   * The island's mist (hub/tsl/hub-mist.tsl.ts) over a plain basic material's
   * output (its node slot: the anti-gravity wall's road, back and folds)
   */
  misted(material: MeshBasicMaterial): void;
  /** hub-far.ts: litByHub's extension for the coarse island, its hole round the camera */
  farHole(uniforms: FarHoleUniforms): HubLitExtra;
  /** hub-horizon.ts : les arbres et les maisons au loin ; `far` : la passe lointaine */
  horizon(uniforms: HorizonUniforms, far: boolean): HubLitExtra;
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
  /** hub-decks.ts: litByHub's extension of the decks' roadways (planks, plates) */
  deck(): HubLitExtra;
  /** hub-materials.ts withMaterialGrain: the pixel-art grain of marked faces */
  grain(): HubLitExtra;
  /** hub-props.ts: litByHub's extensions of the props with their own patch */
  props: HubPropNodes;
  /**
   * hub-props.ts faunaMaterial: litByHub's extension for a creature, its vertices
   * moved by its motion (its script walked as TSL: hub/tsl/hub-fauna.tsl.ts), tinted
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
  wake(uniforms: WakeUniforms): HubUniformsMaterial<WakeUniforms>;
  /**
   * engine/arena/paint-layer.ts: the Peinture's paint on the arena's floor (its
   * grid's texture thresholded: round blobs, ragged edges, a gloss)
   */
  paint(uniforms: PaintUniforms): HubUniformsMaterial<PaintUniforms>;
  /** forges/lava-view.ts : la lave qui coule (hub/tsl/hub-lava.tsl.ts) */
  lava(uniforms: LavaUniforms): HubUniformsMaterial<LavaUniforms>;
  /** hub-shadows.ts : les ombres au sol des décors (des taches douces instanciées) */
  shadows(uniforms: ShadowUniforms): HubUniformsMaterial<ShadowUniforms>;
  /**
   * hub-kart3d.ts HubKartLights : la couleur d'une lumière de three lue par objet
   * (son colorNode) — moins la part `share` de l'ombre au sol sur le kart dessiné
   */
  shadedLight(
    light: Light,
    shade: (object: Object3D) => number,
    share: number,
    room: { readonly color: Color; share(object: Object3D): number }
  ): Node;
  /** deep/deep-uniforms.ts : les matières du grand fond (hub/tsl/hub-deep.tsl.ts) */
  deep: DeepNodes;
}

let installed: HubNodeMaterials | null = null;

/** The TSL materials, once installed (null: the tests, the island not started) */
export function hubNodes(): HubNodeMaterials | null {
  return installed;
}

/** The TSL materials installed (the island's renderer ready), or removed (null) */
export function setHubNodes(materials: HubNodeMaterials | null) {
  installed = materials;
}

/** The island's renderer asked by the debug flag */
export type HubRendererFlag = "nodes" | "nodes-webgpu";

/** The URL's parameter, the session's key (hubDebug.nodes()) */
export const HUB_RENDERER_PARAM = "hubRenderer";
export const HUB_RENDERER_KEY = "retro-ng-kart.hubRenderer";

/**
 * The island's renderer asked by the debug flag, to compare (the setting's choice
 * overridden): `?hubRenderer=nodes` (WebGPURenderer on its WebGL 2 backend),
 * `?hubRenderer=nodes-webgpu` (on WebGPU itself), before the hash or in the hash
 * route's query; else the session's (`hubDebug.nodes()`); else null (the setting's)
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
  return asked === "nodes" || asked === "nodes-webgpu" ? asked : null;
}

/** The renderer the island asks the factory for */
export interface HubNodePlan {
  choice: RendererChoice;
  /** On three's WebGL 2 backend even where WebGPU is there */
  forceWebGL: boolean;
}

/**
 * The island's renderer: the debug flag's if any (`nodes`: the WebGL 2 backend;
 * `nodes-webgpu`: WebGPU), else the public setting's (renderer-factory.ts). A device
 * lost before (`lost`): the WebGL 2 backend until the page is reloaded
 */
export function hubNodePlan(
  flag: HubRendererFlag | null,
  setting: RendererChoice,
  lost = false
): HubNodePlan {
  if (flag) {
    return { choice: "webgpu", forceWebGL: flag === "nodes" };
  }
  return { choice: setting, forceWebGL: lost };
}
