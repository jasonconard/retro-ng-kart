import type { MeshBasicMaterial } from "three";
import {
  Fn,
  attribute,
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
  positionWorld,
  referenceAttribute,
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
  hubBuildFunctions,
  hubGlowDecode,
  hubTsl,
  hubWindowColor,
} from "./hub-functions.tsl";

/*
 * litByHub (hub-light.ts) in TSL (step 3 of the WebGPU migration): the island's
 * shared light on a vertex-colored basic material, its node slots set (colorNode,
 * positionNode: the node renderer's conversion of the MeshBasicMaterial copies them),
 * the GLSL's order kept line for line:
 *
 * - vertex: the window lit at night decoded from the vertex color (LAMP_VERTEX,
 *   hubWindowColor, the instance's foot), passed on smooth as vColor; the world
 *   position (vHubWorld: three's positionWorld, instanced), the facet's (vHubFacet)
 *   and the biome (the `hubBiome` attribute, vHubBiome), flat;
 * - fragment: the color times the material's, the glow decoded (hubGlowDecode), the
 *   extension's albedo hook (HUB_ALBEDO), the facet's normal from the derivatives
 *   (hubFacetNormal), then hubLit (the weather's ground, the sun, the moon, the
 *   ambient, the glow map, the local lights, the underground, the headlights).
 *
 * The fog is three's own (the scene's linear Fog, its view depth: the GLSL's fog
 * chunks), the output linear (hub.service.ts): no conversion either way.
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

/** A varying passed on flat (the GLSL's `flat varying`) */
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
 * Extensions chained (the GLSL patches composed): their vertex offsets added, their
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
  return {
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

/** litByHub's fragment color (the light applied: the basic pipeline adds none) */
function litColor(extra: HubLitExtra | undefined): V4 {
  return Fn((builder: NodeBuilder) => {
    // (its own functions: three caches a layout function's code, its uniforms
    // declared once, by the first material only)
    const { uniforms } = hubTsl();
    const fn = hubBuildFunctions();
    // (vertex: the window decoded, smooth; GLSL's vColor)
    const raw = attributeOr(builder, "color", "vec3", vec3(1)) as V3;
    const foot = hubFoot();
    const window = hubWindowColor(raw, foot.xy, uniforms.light.uNight) as V3;
    // (the extension's vertex color: the GLSL patches changing vColor)
    const color = varying(
      (extra?.color?.({
        color: window,
        position: positionGeometry as unknown as V3,
        foot,
      }) ?? window) as never,
      "vHubColor"
    ) as unknown as V3;
    const biome = flat<F>(
      attributeOr(builder, "hubBiome", "float", float(0)),
      "vHubBiome"
    );
    const facet = flat<V3>(
      modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz,
      "vHubFacet"
    );
    const world = positionWorld as unknown as V3;
    // (fragment: `diffuseColor *= vColor`, the glow decoded)
    // (tinted: the instance's color before the light, as the GLSL's vColor)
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
    const lit = fn.hubLit(
      out.albedo ?? albedo,
      out.glow ?? glow,
      world,
      hubFacetNormal(world) as unknown as V3,
      out.biome ?? biome,
      out.soft ?? float(0),
      out.swept ?? float(0),
      out.detail ?? float(1)
    ) as V3;
    // (the extension's light after the light: GLSL patches of its last line)
    const shown =
      extra?.light?.({
        color: lit,
        world,
        glow: out.glow ?? glow,
        glowAt: (at) => fn.hubGlowAt(at, uniforms.light.uNight),
      }) ?? lit;
    return vec4(shown, out.alpha ?? float(1));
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
 * litByHub on a node renderer: the light in a basic material's node slots (its
 * vertex colors read by the light itself: three's own product turned off)
 */
export function hubLitMaterial(
  material: MeshBasicMaterial,
  extra?: HubLitExtra
) {
  const slots = material as unknown as {
    colorNode: Node | null;
    positionNode: Node | null;
  };
  slots.colorNode = litColor(extra);
  slots.positionNode = extra?.vertex ? litPosition(extra.vertex) : null;
  if (extra?.tinted) {
    untintedOutput(material);
  }
  material.vertexColors = false;
  material.needsUpdate = true;
}
