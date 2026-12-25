import type { AnyRenderer } from "./renderer-factory";

/** What is used of three's texture node, of its shader builder: its insides */
interface NodeLike {
  isTextureNode?: boolean;
  value?: unknown;
}
export interface BuilderLike {
  nodes: Iterable<NodeLike>;
  buildAsync(pause?: () => Promise<unknown>): Promise<unknown>;
}

/** Three's own pause (its utils' yieldToMain, not exported) */
const nextTask = (): Promise<unknown> => {
  const { scheduler } = globalThis as {
    scheduler?: { yield?: () => Promise<unknown> };
  };
  return (
    scheduler?.yield?.() ??
    new Promise((resolve) => requestAnimationFrame(resolve))
  );
};

/**
 * Three writes a material's shader in steps: each texture it reads is bound when its
 * node is met (with a sampler, or without one for a pixel texture: nearest filters),
 * and the bindings are declared in the code at the very end, the textures looked at
 * again. But the node of `material.map` is one for all the materials, and a compile in
 * the background (compileAsync) lets the frames run between its steps: a material
 * first drawn meanwhile leaves its own texture in that node, and a pixel texture's
 * shader then declares a sampler nobody bound (« Binding doesn't exist in
 * BindGroupLayout »), its objects never drawn.
 *
 * Here each build finds its own textures back after each of its pauses.
 */
export function steadyTextures(builder: BuilderLike) {
  const { buildAsync } = builder;
  builder.buildAsync = function (pause = nextTask) {
    return buildAsync.call(this, async () => {
      const own = [...this.nodes]
        .filter((node) => node.isTextureNode)
        .map((node) => [node, node.value] as const);
      await pause();
      for (const [node, value] of own) {
        node.value = value;
      }
    });
  };
}

/** Every shader this renderer builds: its textures steady */
export function keepTexturesSteady(renderer: AnyRenderer) {
  const debug = renderer.debug as unknown as
    | { onNodeBuilderCreated?: ((builder: BuilderLike) => void) | null }
    | undefined;
  if (debug) {
    debug.onNodeBuilderCreated = steadyTextures;
  }
}
