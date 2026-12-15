/*
 * A node material's shader budget (what hub-shader-budget.spec.ts checks for the
 * classic shaders: Adreno's 256 uniform vectors). With node materials the uniforms go
 * in uniform buffers (UBOs, std140), so the limits are others: the texture units, the
 * uniform buffers per stage and a buffer's size. The lowest of WebGPU's defaults and
 * of WebGL 2's guaranteed minimums (three's WebGL 2 backend: the same UBOs).
 */

/** Sampled textures per shader stage (WebGPU 16; WebGL 2: 16 texture units) */
export const MAX_STAGE_TEXTURES = 16;
/** Uniform buffers per shader stage (WebGPU 12; WebGL 2: 12 blocks per stage) */
export const MAX_STAGE_UBOS = 12;
/** A uniform buffer's size (bytes: WebGL 2's minimum, WebGPU's is 64 KiB) */
export const MAX_UBO_BYTES = 16_384;

/** One binding of a built node material (three's NodeBuilder.getBindings()) */
export interface BindingLike {
  name: string;
  isSampledTexture?: boolean;
  isSampler?: boolean;
  isUniformBuffer?: boolean;
  byteLength?: number;
}

export interface ShaderBudget {
  /** The textures sampled (a texture and its sampler: one) */
  textures: number;
  /** The uniform buffers, each with its size (bytes) */
  ubos: { name: string; bytes: number }[];
  /** All of them together (bytes) */
  uboBytes: number;
}

/** A built material's budget from its bindings (all its groups) */
export function shaderBudget(
  groups: readonly { bindings: readonly BindingLike[] }[]
): ShaderBudget {
  let textures = 0;
  const ubos: ShaderBudget["ubos"] = [];
  for (const group of groups) {
    for (const binding of group.bindings) {
      if (binding.isSampledTexture) {
        textures++;
      } else if (binding.isUniformBuffer) {
        ubos.push({ name: binding.name, bytes: binding.byteLength ?? 0 });
      }
    }
  }
  return {
    textures,
    ubos,
    uboBytes: ubos.reduce((sum, ubo) => sum + ubo.bytes, 0),
  };
}

/** What a budget breaks (empty: within every limit) */
export function overBudget(budget: ShaderBudget): string[] {
  const over: string[] = [];
  if (budget.textures > MAX_STAGE_TEXTURES) {
    over.push(`${budget.textures} textures > ${MAX_STAGE_TEXTURES}`);
  }
  if (budget.ubos.length > MAX_STAGE_UBOS) {
    over.push(`${budget.ubos.length} uniform buffers > ${MAX_STAGE_UBOS}`);
  }
  for (const ubo of budget.ubos) {
    if (ubo.bytes > MAX_UBO_BYTES) {
      over.push(`${ubo.name}: ${ubo.bytes} bytes > ${MAX_UBO_BYTES}`);
    }
  }
  return over;
}

/** A uniform's type, as the std140 layout sizes it */
export type Std140Type =
  "float" | "int" | "vec2" | "vec3" | "vec4" | "color" | "mat3" | "mat4";

const SIZE: Record<Std140Type, [size: number, align: number]> = {
  float: [4, 4],
  int: [4, 4],
  vec2: [8, 8],
  vec3: [12, 16],
  color: [12, 16],
  vec4: [16, 16],
  mat3: [48, 16],
  mat4: [64, 16],
};

/**
 * The std140 size (bytes) of uniforms declared together in one buffer, before
 * building anything: `count` > 0 an array (each element padded to 16 bytes)
 */
export function std140Bytes(
  uniforms: readonly { type: Std140Type; count?: number }[]
): number {
  let offset = 0;
  for (const { type, count } of uniforms) {
    const [size, align] = SIZE[type];
    if (count && count > 0) {
      const stride = Math.ceil(size / 16) * 16;
      offset = Math.ceil(offset / 16) * 16 + stride * count;
    } else {
      offset = Math.ceil(offset / align) * align + size;
    }
  }
  return Math.ceil(offset / 16) * 16;
}
