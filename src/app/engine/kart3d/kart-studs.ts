import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshToonMaterial,
  Texture,
} from "three";

/**
 * Les CRAMPONS des pneus (hub/progression/studs.ts) : deux rangs de clous d'acier en
 * quinconce sur la bande de roulement, à la tête bleu glacier, quel que soit le véhicule.
 * Rentrés, ils sont cachés ; ils sortent sur la glace et tournent avec la roue. La même
 * matière que le reste du kart, un seul maillage par roue (kart3d-merge.ts).
 */
const STEEL = "#dfe7ee";
const HEAD = "#4fb4ee";
const ROWS = 2;
const EACH = 9;

/** Les clous d'une roue de rayon `r`, large de `w` ; elle tourne autour de x */
export function buildStuds(r: number, w: number, cloth: Texture): Group {
  const toon = (name: string, color: string) =>
    new MeshToonMaterial({ name, color, gradientMap: cloth });
  const steel = toon("stud", STEEL);
  const head = toon("stud-head", HEAD);
  const studs = new Group();
  for (let row = 0; row < ROWS; row++) {
    for (let k = 0; k < EACH; k++) {
      const a = ((k + row * 0.5) / EACH) * Math.PI * 2;
      const x = w * (row ? 0.26 : -0.26);
      for (const [wide, tip, long, away, material] of [
        [0.095, 0.07, 0.1, 1.04, head],
        [0.05, 0.022, 0.13, 1.14, steel],
      ] as const) {
        const stud = new Mesh(
          new CylinderGeometry(r * tip, r * wide, r * long, 5),
          material
        );
        stud.position.set(x, Math.cos(a) * r * away, Math.sin(a) * r * away);
        stud.rotation.x = a;
        stud.castShadow = true;
        studs.add(stud);
      }
    }
  }
  return studs;
}

/** Les crampons sortis à `k` (0..1), d'un petit coup sec */
export function setStuds(studs: Group, k: number) {
  studs.visible = k > 0.02;
  const out = k + Math.sin(k * Math.PI) * 0.12;
  studs.scale.set(1, 0.84 + 0.16 * out, 0.84 + 0.16 * out);
}
