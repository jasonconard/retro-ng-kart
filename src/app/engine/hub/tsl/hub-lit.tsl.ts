import type { MeshBasicMaterial } from "three";
import {
  Fn,
  If,
  attribute,
  int,
  length,
  smoothstep,
  uniform,
  buffer,
  float,
  instanceColor,
  instanceIndex,
  instancedBufferAttribute,
  instancedDynamicBufferAttribute,
  mat4,
  materialColor,
  modelWorldMatrix,
  modelWorldMatrixInverse,
  positionGeometry,
  positionLocal,
  output,
  positionWorld,
  referenceAttribute,
  step,
  varying,
  vec3,
  vec4,
} from "three/tsl";
// (three's values from three/webgpu, not "three": this chunk keeps to the node build)
import {
  DynamicDrawUsage,
  InterleavedBufferAttribute,
  InterpolationSamplingType,
} from "three/webgpu";
import type { InstancedMesh, Node, NodeBuilder } from "three/webgpu";
import { hubMisted } from "./hub-mist.tsl";
import {
  OUTLINE_SILHOUETTE_ALPHA,
  OUTLINE_SILHOUETTE_BIOME,
} from "../../render/outline";
import type {
  HubLitAlbedoIn,
  HubLitAlbedoOut,
  HubLitColorIn,
  HubLitExtra,
  HubLitLightIn,
  HubLitVertexIn,
  HubLitVertexOut,
} from "../hub-node-materials";
import {
  hubFacetNormal,
  hubFromCamera,
  hubBuildFunctions,
  hubShadowAt,
  hubGlowDecode,
  hubTsl,
  hubWindowColor,
} from "./hub-functions.tsl";
import { keyByNodes } from "./node-key";

/*
 * litByHub (hub-light.ts) in TSL: the island's shared light on a vertex-colored basic
 * material, its node slots set (colorNode, positionNode: WebGPURenderer's conversion
 * of the MeshBasicMaterial copies them), in this order:
 *
 * - vertex: the window lit at night decoded from the vertex color (hubWindowColor,
 *   the instance's foot), passed on smooth as vColor; the world
 *   position (vHubWorld: three's positionWorld, instanced), the facet's (vHubFacet)
 *   and the biome (the `hubBiome` attribute, vHubBiome), flat;
 * - fragment: the color times the material's, the glow decoded (hubGlowDecode), the
 *   extension's albedo hook, the facet's normal from the derivatives
 *   (hubFacetNormal), then hubLit (the weather's ground, the sun, the moon, the
 *   ambient, the glow map, the local lights, the underground, the headlights).
 *
 * The fog is three's own (the scene's linear Fog, its view depth), the output linear (hub.service.ts): no conversion either way.
 *
 * Flat varyings: WebGL takes the triangle's last vertex, WGSL (WebGPU) its first.
 * The same on every vertex of a facet (the props' instances, the decks), alike; the
 * chunks' facets made so too (chunks.ts flatFacets: their last vertex's biome and
 * paint at all three, the WebGL look kept), a facet across two biomes the same on
 * both.
 */

type F = Node<"float">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** three's limit of vertex buffers it binds an instanced mesh's matrices beside */
const MAX_VERTEX_BUFFERS = 8;

/** A geometry attribute, or a constant when the geometry has none (as WebGL: 0) */
function attributeOr(
  builder: NodeBuilder,
  name: string,
  type: "float" | "vec3",
  fallback: Node
): Node {
  return builder.geometry?.hasAttribute(name)
    ? (attribute(name, type) as unknown as Node)
    : fallback;
}

/**
 * The instanced mesh's matrix, read as three's instancing reads it (Instance.js:
 * the object's attribute by reference, else a uniform buffer, else its columns)
 */
function instanceMatrixOf(builder: NodeBuilder, mesh: InstancedMesh): Node {
  // (one read per build: each node read anew takes its own attribute locations, 4
  // a matrix, and WebGL 2 has 16 at most)
  const known = instanceMatrices.get(builder);
  if (known) {
    return known;
  }
  const matrix = readInstanceMatrix(builder, mesh);
  instanceMatrices.set(builder, matrix);
  return matrix;
}

/** The instance's matrix read once per build (its builder's) */
const instanceMatrices = new WeakMap<NodeBuilder, Node>();

function readInstanceMatrix(builder: NodeBuilder, mesh: InstancedMesh): Node {
  const loose = builder as unknown as {
    renderer: { isRenderer?: boolean };
    needsPreviousData(): boolean;
    getUniformBufferLimit(): number;
  };
  const buffers =
    Object.keys(mesh.geometry.attributes).length +
    1 +
    (mesh.instanceColor ? 1 : 0) +
    (loose.needsPreviousData() ? 1 : 0);
  if (loose.renderer.isRenderer === true && buffers <= MAX_VERTEX_BUFFERS) {
    return referenceAttribute("instanceMatrix", "mat4") as unknown as Node;
  }
  const matrices = mesh.instanceMatrix;
  const count = Math.max(matrices.count, 1);
  if (count * 64 <= loose.getUniformBufferLimit()) {
    const matrixBuffer = buffer(
      matrices.array as never,
      "mat4",
      count
    ) as unknown as { element(index: Node): Node };
    return matrixBuffer.element(instanceIndex as unknown as Node);
  }
  const read =
    matrices.usage === DynamicDrawUsage
      ? instancedDynamicBufferAttribute
      : instancedBufferAttribute;
  const columns = [0, 4, 8, 12].map((offset) =>
    read(new InterleavedBufferAttribute(matrices as never, 4, offset) as never)
  );
  return mat4(...(columns as [never, never, never, never])) as unknown as Node;
}

/**
 * PART_VERTEX's hubModel (vertex): the model's matrix in the world, the instance's
 * applied (`modelMatrix * instanceMatrix`), the mesh's when not instanced
 */
export const hubModel = Fn((builder: NodeBuilder) => {
  const object = builder.object as InstancedMesh;
  if (
    object?.isInstancedMesh === true &&
    (object.instanceMatrix as { isInstancedBufferAttribute?: boolean })
      ?.isInstancedBufferAttribute === true
  ) {
    return modelWorldMatrix.mul(
      instanceMatrixOf(builder, object) as Node<"mat4">
    );
  }
  return modelWorldMatrix;
}, "mat4") as unknown as () => Node<"mat4">;

/**
 * LAMP_VERTEX's foot (vertex): the instance's origin in the world (`modelMatrix *
 * instanceMatrix * (0, 0, 0, 1)`), the mesh's when not instanced
 */
export const hubFoot = Fn((builder: NodeBuilder) => {
  const origin = vec4(0, 0, 0, 1);
  const object = builder.object as InstancedMesh;
  if (
    object?.isInstancedMesh === true &&
    (object.instanceMatrix as { isInstancedBufferAttribute?: boolean })
      ?.isInstancedBufferAttribute === true
  ) {
    const instance = instanceMatrixOf(builder, object) as Node<"mat4">;
    return modelWorldMatrix.mul(instance.mul(origin)).xyz;
  }
  return modelWorldMatrix.mul(origin).xyz;
}, "vec3") as unknown as () => V3;

/** A varying passed on flat (`flat varying`) */
export function flat<T extends Node>(node: Node, name: string): T {
  const out = varying(node as never, name);
  (
    out as unknown as {
      setInterpolation(type: string): void;
    }
  ).setInterpolation(InterpolationSamplingType.FLAT);
  return out as unknown as T;
}

/**
 * Extensions chained: their vertex offsets added, their
 * albedo hooks in turn (each one given what the one before changed)
 */
export function chainHubLit(
  ...extras: (HubLitExtra | undefined)[]
): HubLitExtra {
  const list = extras.filter((extra): extra is HubLitExtra => !!extra);
  const vertices = list.flatMap((extra) =>
    extra.vertex ? [extra.vertex] : []
  );
  const albedos = list.flatMap((extra) => (extra.albedo ? [extra.albedo] : []));
  const colors = list.flatMap((extra) => (extra.color ? [extra.color] : []));
  const lights = list.flatMap((extra) => (extra.light ? [extra.light] : []));
  const normal = list.find((extra) => extra.normal)?.normal;
  // (la lecture des ombres : la dernière donnée)
  const shadow = list.reduce<HubLitExtra["shadow"]>(
    (found, extra) => extra.shadow ?? found,
    undefined
  );
  return {
    shadow,
    normal,
    tinted: list.some((extra) => extra.tinted) || undefined,
    vertex:
      vertices.length > 0
        ? (input: HubLitVertexIn): HubLitVertexOut => {
            let offset: V3 | undefined;
            for (const vertex of vertices) {
              const moved = vertex(
                offset ? { ...input, world: input.world.add(offset) } : input
              ).offset;
              if (moved) {
                offset = offset ? offset.add(moved) : moved;
              }
            }
            return { offset };
          }
        : undefined,
    albedo:
      albedos.length > 0
        ? (input: HubLitAlbedoIn): HubLitAlbedoOut => {
            let out: HubLitAlbedoOut = {};
            for (const albedo of albedos) {
              const given: HubLitAlbedoIn = {
                ...input,
                albedo: out.albedo ?? input.albedo,
                biome: out.biome ?? input.biome,
                soft: out.soft ?? input.soft,
                swept: out.swept ?? input.swept,
                detail: out.detail ?? input.detail,
                glow: out.glow ?? input.glow,
              };
              out = { ...out, ...albedo(given) };
            }
            return out;
          }
        : undefined,
    color:
      colors.length > 0
        ? (input: HubLitColorIn): V3 =>
            colors.reduce(
              (color, change) => change({ ...input, color }),
              input.color
            )
        : undefined,
    light:
      lights.length > 0
        ? (input: HubLitLightIn): V3 =>
            lights.reduce(
              (color, change) => change({ ...input, color }),
              input.color
            )
        : undefined,
  };
}

/**
 * The instance's biome as given (flat: vHubBiome), OUTLINE_SILHOUETTE_BIOME added for
 * the types drawn in their silhouette only (render/outline.ts)
 */
function givenBiome(): F {
  return flat<F>(
    Fn((builder: NodeBuilder) =>
      attributeOr(builder, "hubBiome", "float", float(0))
    )() as unknown as Node,
    "vHubBiome"
  );
}

/** 1 for the types drawn in their silhouette only, 0 for the others */
function silhouetteOnly(given: F): F {
  return step(OUTLINE_SILHOUETTE_BIOME - 0.5, given) as unknown as F;
}

/**
 * La hauteur d'un objet au-dessus de son pied (px, à l'échelle de son modèle : la
 * boîte de sa géométrie), gardée sur lui
 */
function shadowTopOf(object: {
  geometry?: {
    boundingBox: { max: { z: number } } | null;
    computeBoundingBox?: () => void;
  };
  userData: Record<string, unknown>;
}): number {
  const known = object.userData["hubShadowTop"];
  if (typeof known === "number") {
    return known;
  }
  const geometry = object.geometry;
  if (geometry && !geometry.boundingBox) {
    geometry.computeBoundingBox?.();
  }
  const top = Math.max(0, geometry?.boundingBox?.max.z ?? 0);
  object.userData["hubShadowTop"] = top;
  return top;
}

/** Au-dessus du sommet d'un objet, la lecture à son pied (px) : pas sa propre ombre */
const SHADOW_ABOVE = 3;
/**
 * Les objets qui lisent les ombres au sol à leur pied : les petits (un buisson, une
 * fleur, un rocher : jusqu'à SHADOW_SMALL px de haut). Les grands (un arbre, un
 * bâtiment, un pilier : fondu jusqu'à SHADOW_BIG), faits de plusieurs pièces,
 * s'assombriraient de leur propre ombre : ils la lisent au pixel, mais seulement celle
 * d'un objet nettement plus haut que leur sommet (le canal a du masque, hubShadowAt) —
 * le toit d'une maison sous un grand arbre, un petit arbre sous un plus grand
 */
const SHADOW_SMALL = 16;
const SHADOW_BIG = 32;

/**
 * Un animal lit l'ombre à chaque sommet, à sa place du moment : un peu au-dessus (px),
 * qu'un sommet posé au sol soit dans la tranche ombrée
 */
const SHADOW_MOVED_LIFT = 1;

/**
 * Les ombres au sol sur ce matériau (hub-shadow-map.ts) : au pixel, une fois par sommet
 * au pied de l'objet au-dessus de son sommet, une fois par sommet là où il est (un
 * animal, déplacé par son vertex shader : il ne jette pas d'ombre dans le masque), ou
 * pas du tout
 */
function litShade(
  mode: "pixel" | "foot" | "moved" | "none",
  world: V3,
  foot: V3
): F {
  if (mode === "none") {
    return float(0) as unknown as F;
  }
  if (mode === "pixel") {
    return hubShadowAt(world);
  }
  if (mode === "moved") {
    // (au sommet : sa position dans le monde, le mouvement de l'animal compris — le
    // positionNode appliqué ; sa vraie hauteur, un oiseau en vol au-dessus de la
    // tranche n'est pas assombri)
    const moved = positionWorld as unknown as V3;
    const at = vec3(moved.xy, moved.z.add(SHADOW_MOVED_LIFT));
    return varying(
      hubShadowAt(at as unknown as V3) as never,
      "vHubShade"
    ) as unknown as F;
  }
  const top = uniform(0)
    .setName("uShadowTop")
    .onObjectUpdate(({ object }) =>
      shadowTopOf(object as unknown as Parameters<typeof shadowTopOf>[0])
    ) as unknown as F;
  // (la taille de l'exemplaire : son axe z, la matrice de son instance comprise)
  const model = hubModel() as unknown as { element(index: Node): V4 };
  const scale = length(model.element(int(2) as unknown as Node).xyz);
  const height = top.mul(scale);
  const at = vec3(foot.xy, foot.z.add(height).add(SHADOW_ABOVE));
  const small = float(1).sub(smoothstep(SHADOW_SMALL, SHADOW_BIG, height));
  const footShade = varying(
    hubShadowAt(at as unknown as V3).mul(small) as never,
    "vHubShade"
  ) as unknown as F;
  // (un grand décor : au pixel, l'ombre d'un plus haut que lui seulement ; lu
  // seulement s'il est grand et les ombres allumées — rien sur Téléphone et Tablette,
  // coupées par défaut)
  const big = varying(float(1).sub(small) as never, "vHubBig") as unknown as F;
  const summit = varying(
    foot.z.add(height) as never,
    "vHubSummit"
  ) as unknown as F;
  const on = (hubTsl().uniforms.shadow.uShadowMapLight as V4).z;
  const above = float(0).toVar();
  If(big.greaterThan(0.001).and(on.greaterThan(0.001)), () => {
    above.assign(hubShadowAt(world, summit).mul(big));
  });
  return footShade.add(above) as unknown as F;
}

/** litByHub's fragment color (the light applied: the basic pipeline adds none) */
function litColor(extra: HubLitExtra | undefined, given: F): V4 {
  return Fn((builder: NodeBuilder) => {
    // (its own functions: three caches a layout function's code, its uniforms
    // declared once, by the first material only)
    const { uniforms } = hubTsl();
    const fn = hubBuildFunctions();
    // (vertex: the window decoded, smooth: vColor)
    const raw = attributeOr(builder, "color", "vec3", vec3(1)) as V3;
    const foot = hubFoot();
    const window = hubWindowColor(raw, foot.xy, uniforms.light.uNight) as V3;
    // (the extension's vertex color)
    const color = varying(
      (extra?.color?.({
        color: window,
        position: positionGeometry as unknown as V3,
        foot,
      }) ?? window) as never,
      "vHubColor"
    ) as unknown as V3;
    // (its biome, without the silhouette's mark)
    const biome = given.sub(
      silhouetteOnly(given).mul(OUTLINE_SILHOUETTE_BIOME)
    ) as unknown as F;
    const facet = flat<V3>(
      modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz,
      "vHubFacet"
    );
    const world = positionWorld as unknown as V3;
    // (fragment: `diffuseColor *= vColor`, the glow decoded)
    // (tinted: the instance's color before the light, in vColor)
    const tint =
      extra?.tinted && (builder.object as InstancedMesh)?.instanceColor
        ? color.mul(instanceColor as unknown as V3)
        : color;
    const decoded = hubGlowDecode(
      (materialColor as unknown as V3).mul(tint)
    ).toVar() as unknown as V4;
    const albedo = decoded.xyz;
    const glow = decoded.w;
    // (the HUB_ALBEDO hook)
    const out =
      extra?.albedo?.({
        albedo,
        glow,
        world,
        facet,
        biome,
        soft: float(0),
        swept: float(0),
        detail: float(1),
      }) ?? {};
    const facing = hubFacetNormal(hubFromCamera()) as unknown as V3;
    const lit = fn.hubLit(
      out.albedo ?? albedo,
      out.glow ?? glow,
      world,
      extra?.normal?.({ normal: facing }) ?? facing,
      out.biome ?? biome,
      out.soft ?? float(0),
      out.swept ?? float(0),
      out.detail ?? float(1),
      litShade(extra?.shadow ?? "foot", world, foot)
    ) as V3;
    // (the extension's light after the light)
    const shown =
      extra?.light?.({
        color: lit,
        world,
        glow: out.glow ?? glow,
        glowAt: (at) => fn.hubGlowAt(at, uniforms.light.uNight),
      }) ?? lit;
    // (the island's mist over it all: hub-mist.tsl.ts)
    return vec4(hubMisted(shown, world), out.alpha ?? float(1));
  }, "vec4")() as unknown as V4;
}

/** The HUB_VERTEX hook in the position's slot (local: after the instance's matrix) */
function litPosition(vertex: NonNullable<HubLitExtra["vertex"]>): V3 {
  return Fn(() => {
    const world = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz;
    const { offset } = vertex({
      world: world as unknown as V3,
      position: positionGeometry as unknown as V3,
      foot: hubFoot(),
    });
    if (!offset) {
      return positionLocal;
    }
    return positionLocal.add(modelWorldMatrixInverse.mul(vec4(offset, 0)).xyz);
  }, "vec3")() as unknown as V3;
}

/**
 * The instance's color left out of three's own product (NodeMaterial
 * setupDiffuseColor multiplies the color node by it: the lit color here, the tint
 * already applied before the light). Set on the classic material, copied by the node
 * renderer's conversion (NodeLibrary.fromMaterial copies its own properties)
 */
function untintedOutput(material: MeshBasicMaterial) {
  (material as unknown as Record<string, unknown>)["setupDiffuseColor"] =
    function (this: object, builder: NodeBuilder) {
      const object = builder.object as { instanceColor?: unknown };
      const tint = object.instanceColor;
      object.instanceColor = null;
      try {
        (
          Object.getPrototypeOf(this) as {
            setupDiffuseColor(builder: NodeBuilder): void;
          }
        ).setupDiffuseColor.call(this, builder);
      } finally {
        object.instanceColor = tint;
      }
    };
}

/**
 * litByHub: the light in a basic material's node slots (its
 * vertex colors read by the light itself: three's own product turned off)
 */
export function hubLitMaterial(
  material: MeshBasicMaterial,
  extra?: HubLitExtra
) {
  const slots = material as unknown as {
    colorNode: Node | null;
    positionNode: Node | null;
    outputNode: Node | null;
  };
  const given = givenBiome();
  slots.colorNode = litColor(extra, given);
  // (its alpha: the silhouette only for some types, render/outline.ts; the screen is
  // opaque, the alpha does not show)
  const shown = output as unknown as V4;
  slots.outputNode = vec4(
    shown.xyz,
    shown.w.mul(
      float(1).sub(
        silhouetteOnly(given).mul(1 - OUTLINE_SILHOUETTE_ALPHA)
      ) as unknown as F
    )
  ) as unknown as Node;
  slots.positionNode = extra?.vertex ? litPosition(extra.vertex) : null;
  if (extra?.tinted) {
    untintedOutput(material);
  }
  material.vertexColors = false;
  keyByNodes(material);
  material.needsUpdate = true;
}
