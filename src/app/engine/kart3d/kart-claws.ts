import {
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshToonMaterial,
  Texture,
} from "three";

/**
 * Les GRIFFES des pneus (hub/progression/climber.ts) : un cerclage d'acier et une couronne
 * de crocs sur chaque roue, à la mesure de la roue, quel que soit le véhicule. Rentrées,
 * elles sont cachées ; elles sortent près d'une paroi marquée et tournent avec la roue. La
 * même matière que le reste du kart, un seul maillage par roue (kart3d-merge.ts).
 */
const STEEL = "#cfd6df";
const TIP = "#ff9a2e";
const CLAWS = 9;

/** La couronne d'une roue de rayon `r`, large de `w` ; elle tourne autour de x */
export function buildClaws(r: number, w: number, cloth: Texture): Group {
  const toon = (name: string, color: string) =>
    new MeshToonMaterial({ name, color, gradientMap: cloth });
  const steel = toon("claw", STEEL);
  const tip = toon("claw-tip", TIP);
  const claws = new Group();
  const hoop = new Mesh(
    new CylinderGeometry(r * 1.03, r * 1.03, w * 0.3, 14, 1, true),
    steel
  );
  hoop.rotation.z = Math.PI / 2;
  claws.add(hoop);
  for (let k = 0; k < CLAWS; k++) {
    const a = (k / CLAWS) * Math.PI * 2;
    const side = k % 2 ? 0.24 : -0.24;
    for (const [long, wide, away, material] of [
      [0.3, 0.13, 1.08, steel],
      [0.15, 0.07, 1.22, tip],
    ] as const) {
      const claw = new Mesh(new ConeGeometry(r * wide, r * long, 5), material);
      claw.position.set(
        w * side,
        Math.cos(a) * r * away,
        Math.sin(a) * r * away
      );
      // (crochus : penchés dans le sens de la marche)
      claw.rotation.x = a + 0.35;
      claw.castShadow = true;
      claws.add(claw);
    }
  }
  return claws;
}

/** Les griffes sorties à `k` (0..1), d'un petit coup sec */
export function setClaws(claws: Group, k: number) {
  claws.visible = k > 0.02;
  const out = k + Math.sin(k * Math.PI) * 0.12;
  claws.scale.set(1, 0.82 + 0.18 * out, 0.82 + 0.18 * out);
}
