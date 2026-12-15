import { signal } from "@angular/core";

/*
 * The renderer setting (no three.js here: the settings load it with the menus).
 * The renderers themselves: renderer-factory.ts (always three's WebGPURenderer).
 */

/**
 * The renderer chosen in the settings: auto (WebGPU where the browser gives an
 * adapter, else WebGPURenderer on its WebGL 2 backend), webgl2 (that backend forced:
 * the fallback), webgpu (WebGPU forced: three still falls back to WebGL 2 by itself
 * where WebGPU is missing)
 */
export type RendererChoice = "auto" | "webgl2" | "webgpu";
export const RENDERER_CHOICES: readonly RendererChoice[] = [
  "auto",
  "webgl2",
  "webgpu",
];

/**
 * A choice stored before (the old classic WebGL, "webgl", was the default rather
 * than a player's choice, the two can't be told apart: auto) made valid
 */
export function rendererChoiceOf(stored: unknown): RendererChoice {
  return RENDERER_CHOICES.includes(stored as RendererChoice)
    ? (stored as RendererChoice)
    : "auto";
}

/** The renderer really drawing (webgl2: WebGPURenderer on its WebGL 2 backend) */
export type RendererUsed = "webgpu" | "webgl2";

export const RENDERER_USED_LABELS: Record<RendererUsed, string> = {
  webgpu: "WebGPU",
  webgl2: "WebGL 2 (secours)",
};

/** The last renderer created by the factory (shown in the settings) */
export const rendererUsed = signal<RendererUsed | null>(null);
