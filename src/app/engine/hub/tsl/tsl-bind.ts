import type { BufferAttribute, Texture } from "three";
import {
  renderGroup,
  storage,
  texture,
  uniform,
  uniformArray,
} from "three/tsl";
import { Vector4 } from "three/webgpu";
import type { Node, TextureNode, UniformArrayNode } from "three/webgpu";

/*
 * The bridge from the island's uniforms (the `{ uName: { value } }` groups its
 * modules set: HUB_LIGHT, HUB_WIND...) to TSL nodes, the same values, never copied
 * twice:
 *
 * - an object value (Vector2/3/4, Color, a Vector4[]): the node holds the very same
 *   object, mutated in place by the setters (`.copy`, `.set`): nothing to copy, no lag;
 * - a number (or a value the setters replace): the node reads the source back each
 *   render (`onRenderUpdate`);
 * - a Float32Array (the wetness, packed four to a vector): a vec4 array refilled from
 *   it each render, its packing kept (`hubWetAt` reads it so);
 * - a texture (replaced when loaded): a factory, a fresh texture node per use, each
 *   following the source each render (a node's sampled clones would keep the old one).
 *
 * The shared uniforms go in the render group (one upload per render, not per object).
 * IMPORTANT: this module imports three/tsl (three's node system, ~1 MB): import it
 * (and everything under hub/tsl) only from code loaded on demand, never from the
 * initial bundle (tsl-isolation.spec.ts checks it).
 */

/** A uniform as the island's modules hold it (`{ value }`) */
export interface GlslUniform<T = unknown> {
  value: T;
}

/** A float (or vector) uniform following a source each render */
export function followUniform(
  name: string,
  source: GlslUniform<number>
): Node<"float"> {
  return uniform(source.value)
    .setName(name)
    .setGroup(renderGroup)
    .onRenderUpdate(() => source.value) as unknown as Node<"float">;
}

/** A uniform holding the source's own object (mutated in place: no copy, no lag) */
export function sharedUniform<T extends object>(
  name: string,
  source: GlslUniform<T>
): Node {
  const node = uniform(source.value as never)
    .setName(name)
    .setGroup(renderGroup);
  // (the setters may still replace the object one day: followed, a reference check)
  node.onRenderUpdate(() => source.value as never);
  return node as unknown as Node;
}

/**
 * A uniform array of the source's own vectors (mutated in place, its buffer refilled
 * each render). The source's array replaced (another size): build the nodes again
 * (hubTsl() does, on the biome slots' change); the same size: followed
 */
export function sharedArray(
  name: string,
  source: GlslUniform<object[]>,
  type: "vec4" | "vec3" | "vec2" | "color" = "vec4"
): UniformArrayNode<"vec4"> {
  const length = source.value.length;
  const node = uniformArray(source.value, type) as UniformArrayNode<"vec4">;
  node.setName(name);
  node.setGroup(renderGroup);
  node.onRenderUpdate(() => {
    if (source.value.length === length) {
      node.array = source.value;
    }
  });
  return node;
}

/**
 * One vec4 array gathering several groups of vectors (each uniform array is a uniform
 * buffer of its own, 12 at most a stage: the ground's seven arrays
 * by biome in one), refilled from the source objects each render (`read`: the same
 * count each time; Color, Vector2/3/4 alike, padded with zeros)
 */
export function gatheredArray(
  name: string,
  read: () => readonly object[]
): UniformArrayNode<"vec4"> {
  const vectors = Array.from({ length: read().length }, () => new Vector4());
  const node = uniformArray(vectors, "vec4") as UniformArrayNode<"vec4">;
  node.setName(name);
  node.setGroup(renderGroup);
  const fill = () => {
    const values = read();
    // (par indice : chaque image, pour chaque tableau, sans itérateur)
    // eslint-disable-next-line unicorn/no-for-loop
    for (let k = 0; k < vectors.length; k++) {
      const vector = vectors[k];
      const v = values[k] as {
        r?: number;
        g?: number;
        b?: number;
        x?: number;
        y?: number;
        z?: number;
        w?: number;
      };
      if (v?.r === undefined) {
        vector.set(v?.x ?? 0, v?.y ?? 0, v?.z ?? 0, v?.w ?? 0);
      } else {
        vector.set(v.r, v.g ?? 0, v.b ?? 0, 0);
      }
    }
  };
  fill();
  node.onRenderUpdate(fill);
  return node;
}

/**
 * A vec4 array refilled from a packed Float32Array each render (four floats a
 * vector)
 */
export function packedArray(
  name: string,
  source: GlslUniform<Float32Array>
): UniformArrayNode<"vec4"> {
  const vectors = Array.from(
    { length: Math.ceil(source.value.length / 4) },
    () => new Vector4()
  );
  const node = uniformArray(vectors, "vec4") as UniformArrayNode<"vec4">;
  node.setName(name);
  node.setGroup(renderGroup);
  const fill = () => {
    const values = source.value;
    // (par indice : chaque image, pour chaque tableau, sans itérateur)
    // eslint-disable-next-line unicorn/no-for-loop
    for (let k = 0; k < vectors.length; k++) {
      const vector = vectors[k];
      vector.set(
        values[k * 4] ?? 0,
        values[k * 4 + 1] ?? 0,
        values[k * 4 + 2] ?? 0,
        values[k * 4 + 3] ?? 0
      );
    }
  };
  fill();
  node.onRenderUpdate(fill);
  return node;
}

/**
 * Un tampon d'entiers (hub-buffers.ts) qui suit sa source : un seul nœud, partagé par
 * tous les matériaux
 */
export function followWords(
  name: string,
  source: GlslUniform<BufferAttribute>
): { element(index: Node): Node<"uint"> } {
  const node = storage(source.value, "uint", 0).toReadOnly();
  node.setName(name);
  node.onRenderUpdate(() => source.value as never);
  return node as unknown as { element(index: Node): Node<"uint"> };
}

/**
 * How a followed texture is read: by gradients (textureGrad), in a layer (an array),
 * at a mip level (textureLevel: in the vertex stage, or out of uniform control flow)
 */
export interface TextureRead {
  grad?: readonly [Node, Node];
  layer?: Node;
  level?: Node;
  /** Read texel by texel (textureLoad: `uv` in whole texels, no filter) */
  load?: boolean;
}

/**
 * A texture sampler following the source (a fresh node per use: `sample(uv)`), its
 * name for the shaders. Its gradients and layer set on the node itself: three's
 * `.grad()` and `.depth()` read a clone, which would neither follow the source nor
 * keep the name (the clone, built first, holds the shared uniform)
 */
export function followTexture(
  name: string,
  source: GlslUniform<Texture>
): (uv: Node, read?: TextureRead) => TextureNode {
  return (uv, read) => {
    const node = texture(source.value, uv as never) as TextureNode;
    const slots = node as unknown as {
      gradNode: readonly Node[] | null;
      depthNode: Node | null;
      levelNode: Node | null;
    };
    if (read?.grad) {
      slots.gradNode = read.grad;
    }
    if (read?.layer) {
      slots.depthNode = read.layer;
    }
    if (read?.level) {
      slots.levelNode = read.level;
    }
    if (read?.load) {
      node.setSampler(false);
    }
    node.setName(name);
    node.onRenderUpdate(() => source.value);
    return node;
  };
}
