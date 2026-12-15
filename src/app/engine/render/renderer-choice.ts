import { signal } from "@angular/core";

/*
 * The renderer setting (no three.js here: the settings load it with the menus).
 * The renderers themselves: renderer-factory.ts.
 */

/** The renderer chosen in the settings (auto: WebGPU where the browser has it) */
export type RendererChoice = "webgl" | "webgpu" | "auto";
export const RENDERER_CHOICES: readonly RendererChoice[] = [
  "webgl",
  "webgpu",
  "auto",
];

/** The renderer really drawing (webgpu-gl: WebGPURenderer on its WebGL 2 backend) */
export type RendererUsed = "webgl" | "webgpu" | "webgpu-gl";

export const RENDERER_USED_LABELS: Record<RendererUsed, string> = {
  webgl: "WebGL",
  webgpu: "WebGPU",
  "webgpu-gl": "WebGPU (repli WebGL 2)",
};

/** The last renderer created by the factory (shown in the settings) */
export const rendererUsed = signal<RendererUsed | null>(null);
