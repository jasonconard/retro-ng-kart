import type { Camera, Scene } from "three";
import { compileEverywhere } from "../hub/hub-compile";
import type { AnyRenderer } from "./renderer-factory";

/**
 * A race's scene compiled before its countdown (the races apart, the arenas): its
 * karts' sprites, the circuit, its decor and objects, all made by compileAsync in
 * the background (every one, seen or not: as the island's races, hub-compile.ts),
 * so that no frame of the start compiles a program at once (a phone's hitch, the
 * countdown eaten). Waited for `wait` ms at most: true when done in time; a slow
 * device starts anyway, the rest made as it comes.
 */
export function warmBeforeStart(
  renderer: AnyRenderer,
  scene: Scene,
  camera: Camera,
  wait: number
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let compiled: Promise<boolean>;
  try {
    compiled = Promise.resolve(
      compileEverywhere(renderer, scene, camera, null, { everywhere: true })
    ).then(
      () => true,
      () => false
    );
  } catch {
    compiled = Promise.resolve(false);
  }
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), wait);
  });
  return Promise.race([compiled, late]).finally(() => clearTimeout(timer));
}
