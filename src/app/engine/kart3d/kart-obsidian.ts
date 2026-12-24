import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshToonMaterial,
  Texture,
} from "three";

/**
 * Les ROUES D'OBSIDIENNE (hub/progression/obsidian.ts) : sur chaque roue, un bandage de
 * verre noir à facettes, des veines orange en zigzag sur sa bande et en étoile sur ses
 * flancs. Cachées loin de la lave ; elles tournent avec la roue. La même matière que le
 * reste du kart, un seul maillage par roue (kart3d-merge.ts).
 */
const GLASS = "#17131c";
const EDGE = "#3a3046";
const VEIN = "#ff8a1f";
const HOT = "#ffd35a";
const FACETS = 11;

/** Le bandage d'une roue de rayon `r`, large de `w` ; elle tourne autour de x */
export function buildObsidian(r: number, w: number, cloth: Texture): Group {
  const toon = (name: string, color: string) =>
    new MeshToonMaterial({ name, color, gradientMap: cloth });
  const glass = toon("obsidian", GLASS);
  const edge = toon("obsidian-edge", EDGE);
  const vein = toon("obsidian-vein", VEIN);
  const hot = toon("obsidian-hot", HOT);
  const tyre = new Group();
  const add = (
    geometry: BoxGeometry | CylinderGeometry,
    material: MeshToonMaterial
  ) => {
    const mesh = new Mesh(geometry, material);
    tyre.add(mesh);
    return mesh;
  };
  const wide = w * 1.05;
  const band = add(
    new CylinderGeometry(r * 1.07, r * 1.07, wide, FACETS),
    glass
  );
  band.rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const cap = add(
      new CylinderGeometry(r * 0.52, r * 0.6, w * 0.08, FACETS),
      edge
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.x = (side * wide) / 2;
    // (l'étoile du flanc : une branche sur deux plus longue)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + side * 0.2;
      const long = r * (k % 2 ? 0.34 : 0.46);
      const ray = add(new BoxGeometry(w * 0.05, long, r * 0.07), vein);
      const away = r * 0.98 - long / 2;
      ray.position.set(
        side * wide * 0.505,
        Math.cos(a) * away,
        Math.sin(a) * away
      );
      ray.rotation.x = a + (k % 2 ? 0.18 : -0.12);
    }
  }
  // (le zigzag de la bande)
  for (let k = 0; k < FACETS; k++) {
    const a = ((k + 0.5) / FACETS) * Math.PI * 2;
    const crack = add(
      new BoxGeometry(wide * 0.86, r * 0.05, r * 0.085),
      k % 3 ? vein : hot
    );
    crack.position.set(0, Math.cos(a) * r * 1.04, Math.sin(a) * r * 1.04);
    crack.rotation.set(a, k % 2 ? 0.42 : -0.42, 0, "XYZ");
  }
  return tyre;
}

/** Le bandage à `k` (0 : caché … 1), il gonfle en se formant */
export function setObsidian(tyre: Group, k: number) {
  tyre.visible = k > 0.02;
  const out = 0.86 + 0.14 * k + Math.sin(k * Math.PI) * 0.06;
  tyre.scale.set(0.7 + 0.3 * k, out, out);
}
