import { Mesh, MeshBasicMaterial, Scene } from "three";
import { LowPolyBuilder, LowPolyModel } from "./lowpoly";
import { ALIEN_BLINKERS, Blinker, gem } from "./props/alien";

/**
 * The lights of the alien ship that blink: the props' bulbs and panels listed by
 * ALIEN_BLINKERS (red lights chasing along the corridors, failing ceiling panels,
 * warning lights round the shaft, on the reactor and the pylons, `blink-light`s).
 * They are merged by pattern and time (8 steps): a mesh each, its material's color
 * dimmed or not every frame.
 */

const STEPS = 8;
/** A light off: so much of its color (its glass still shows) */
const OFF = 0.12;
const PERIODS: Record<Blinker["pattern"], number> = {
  blink: 1400,
  chase: 1800,
  strobe: 1100,
  flicker: 2400,
};

interface Group {
  mesh: Mesh;
  material: MeshBasicMaterial;
  pattern: Blinker["pattern"];
  phase: number;
}

export class ShipLights {
  private constructor(
    private readonly scene: Scene,
    private readonly groups: Group[]
  ) {}

  /** The circuit's blinking lights (none: null) */
  static build(
    scene: Scene,
    models: LowPolyModel[],
    heightAt: (x: number, y: number) => number
  ): ShipLights | null {
    const reader = new LowPolyBuilder(heightAt);
    const builders = new Map<string, LowPolyBuilder>();
    for (const model of models) {
      for (const light of ALIEN_BLINKERS[model.type]?.(reader, model) ?? []) {
        const step = Math.floor(light.phase * STEPS) % STEPS;
        const key = `${light.pattern}:${step}`;
        let builder = builders.get(key);
        if (!builder) {
          builder = new LowPolyBuilder(heightAt, 3);
          builders.set(key, builder);
        }
        if (light.quad) {
          const [a, b, c, d] = light.quad;
          builder.tri(a, b, c, light.color, true, true);
          builder.tri(a, c, d, light.color, true, true);
        } else {
          gem(builder, light.at, light.size, light.color);
        }
      }
    }
    const groups: Group[] = [];
    for (const [key, builder] of builders) {
      const mesh = builder.mesh();
      if (!mesh) {
        continue;
      }
      const [pattern, step] = key.split(":");
      scene.add(mesh);
      groups.push({
        mesh,
        material: mesh.material as MeshBasicMaterial,
        pattern: pattern as Blinker["pattern"],
        phase: Number(step) / STEPS,
      });
    }
    return groups.length > 0 ? new ShipLights(scene, groups) : null;
  }

  /** Every frame: each group on or off */
  render(now: number) {
    for (const group of this.groups) {
      const t = (now / PERIODS[group.pattern] + group.phase) % 1;
      group.material.color.setScalar(
        ShipLights.level(group.pattern, t, now, group.phase)
      );
    }
  }

  dispose() {
    for (const group of this.groups) {
      this.scene.remove(group.mesh);
      group.mesh.geometry.dispose();
      group.material.dispose();
    }
  }

  /** A pattern's brightness at t (0..1 in its period) */
  private static level(
    pattern: Blinker["pattern"],
    t: number,
    now: number,
    phase: number
  ): number {
    switch (pattern) {
      case "blink": {
        return t < 0.5 ? 1 : OFF;
      }
      case "chase": {
        return t < 0.16 ? 1 : OFF;
      }
      case "strobe": {
        return t < 0.07 || (t > 0.16 && t < 0.23) ? 1 : OFF;
      }
      case "flicker": {
        // On, but now and then a burst of quick dropouts (a failing tube)
        if (t < 0.7) {
          return 1;
        }
        const tick = Math.floor(now / 60) + Math.floor(phase * 97);
        const noise = Math.abs(Math.sin(tick * 12.9898) * 43_758.5453) % 1;
        return noise < 0.5 ? 0.25 : 1;
      }
    }
  }
}
