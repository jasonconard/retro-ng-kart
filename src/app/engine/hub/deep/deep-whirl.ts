import { BufferAttribute, BufferGeometry } from "three";
import { GATE_SEA_RADIUS, deepRandom } from "./deep-layout";

/**
 * Les remous d'un passage, sur la mer de l'île : une spirale d'écume qui tourne, une
 * lumière turquoise qui monte haut (le repère, de loin), des bulles. La matière `light`
 * du fond : rien de plus à préparer. Au milieu : l'origine, la mer à z = 0.
 */
export function whirlGeometry(): BufferGeometry {
  const spots: number[] = [];
  const colors: number[] = [];
  const homes: number[] = [];
  const swims: number[] = [];
  const dice = deepRandom(600);
  const point = (
    p: readonly [number, number, number],
    color: readonly [number, number, number],
    force: number,
    home: readonly [number, number, number, number],
    swim: readonly [number, number, number, number]
  ) => {
    spots.push(...p);
    colors.push(...color.map((c) => Math.round(c * 255)));
    colors.push(Math.round(force * 255));
    homes.push(...home);
    swims.push(...swim);
  };
  const still = [0, 0, 0, 0.25] as const;
  const beam = [1, 1, 0, 0] as const;
  const quad = (
    corners: readonly (readonly [number, number, number])[],
    forces: readonly number[],
    color: readonly [number, number, number]
  ) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      point(corners[k], color, forces[k], still, beam);
    }
  };
  // Trois bras d'écume qui s'enroulent
  const foam = [0.85, 1, 1] as const;
  for (let arm = 0; arm < 3; arm++) {
    const n = 18;
    const at = (k: number, w: number): [number, number, number] => {
      const t = k / n;
      const a = (arm / 3) * 6.2832 + t * 4.6;
      const r = GATE_SEA_RADIUS * (1.45 - 1.35 * t) + w * (1 - t * 0.6);
      return [Math.cos(a) * r, Math.sin(a) * r, 1.2 - t * 1.4];
    };
    for (let k = 0; k < n; k++) {
      const force = Math.sin((k / n) * 3.1) * 0.75;
      const next = Math.sin(((k + 1) / n) * 3.1) * 0.75;
      quad(
        [at(k, -3), at(k, 3), at(k + 1, 3), at(k + 1, -3)],
        [force, force, next, next],
        foam
      );
    }
  }
  // La lumière qui monte : un cylindre large et pâle, un autre serré, plus vif
  for (const [r, high, force] of [
    [GATE_SEA_RADIUS, 150, 0.3],
    [13, 420, 0.42],
  ]) {
    const n = 14;
    const at = (k: number, z: number): [number, number, number] => {
      const a = (k / n) * 6.2832;
      const wide = r * (z > 0 ? 1.25 : 1);
      return [Math.cos(a) * wide, Math.sin(a) * wide, z];
    };
    for (let k = 0; k < n; k++) {
      quad(
        [at(k, 0), at(k + 1, 0), at(k + 1, high), at(k, high)],
        [force, force, 0, 0],
        [0.35, 0.95, 1]
      );
    }
  }
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  for (let k = 0; k < 34; k++) {
    const a = dice() * 6.28;
    const d = Math.sqrt(dice()) * GATE_SEA_RADIUS * 0.8;
    const home = [Math.cos(a) * d, Math.sin(a) * d, -2, dice()] as const;
    const swim = [0.8 + dice() * 1.7, 34, 9 + dice() * 10, 1] as const;
    for (const [x, y] of corners) {
      point([x, y, 0], [0.8, 1, 1], 0.8, home, swim);
    }
  }
  for (const [x, y] of corners) {
    point([x, y, 0], [0.3, 0.9, 1], 0.6, [0, 0, 6, 0.3], [60, 1, 0, 2]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(Float32Array.from(spots), 3)
  );
  geometry.setAttribute(
    "deepColor",
    new BufferAttribute(Uint8Array.from(colors), 4, true)
  );
  geometry.setAttribute(
    "deepHome",
    new BufferAttribute(Float32Array.from(homes), 4)
  );
  geometry.setAttribute(
    "deepSwim",
    new BufferAttribute(Float32Array.from(swims), 4)
  );
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 60;
  return geometry;
}
