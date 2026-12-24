import {
  AdditiveBlending,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  SphereGeometry,
  Texture,
} from "three";

/**
 * La LANTERNE SPECTRALE (hub/progression/spectral.ts) : une lampe de navire au verre vert,
 * pendue à une crosse de fer derrière le siège, du côté gauche, sur n'importe quel véhicule
 * (à la mesure de son empreinte) : elle ne cache ni le pilote ni la route. Le jour, elle est
 * rangée. La même matière que le reste du kart ; son halo, celle des flammes.
 */
const IRON = "#2d3336";
const BRASS = "#b98b3c";
const GLASS = "#62f0ab";
const FLAME = "#eafff4";
const HALO = "#38d98c";
const TALL = 0.95;

export interface Lantern {
  /** Le bras et la lampe : à poser sur la caisse */
  group: Group;
  /** Ce qui se balance au bout (son fer et son verre se fondent en un maillage) */
  lamp: Group;
  halo: Mesh;
}

export function buildLantern(
  foot: { w: number; l: number },
  cloth: Texture
): Lantern {
  const toon = (name: string, color: string) =>
    new MeshToonMaterial({ name, color, gradientMap: cloth });
  const iron = toon("lantern-iron", IRON);
  const brass = toon("lantern-brass", BRASS);
  const glass = toon("lantern-glass", GLASS);
  const flame = toon("lantern-flame", FLAME);
  const group = new Group();
  group.position.set(foot.w * 0.29, 0.22, -foot.l * 0.4);
  const bar = (x: number, y: number, long: number, lean: number, r = 0.017) => {
    const one = new Mesh(new CylinderGeometry(r, r, long, 5), iron);
    one.position.set(x, y, 0);
    one.rotation.z = lean;
    group.add(one);
  };
  // (la crosse : un montant, deux coudes)
  bar(0, TALL * 0.46, TALL * 0.92, 0, 0.022);
  bar(0.045, TALL * 0.965, 0.14, -0.75);
  bar(0.14, TALL * 1.01, 0.13, -Math.PI / 2);
  const lamp = new Group();
  lamp.position.set(0.19, TALL * 1.005, 0);
  const add = (
    geometry: CylinderGeometry | ConeGeometry | BoxGeometry,
    material: MeshToonMaterial,
    y: number
  ) => {
    const one = new Mesh(geometry, material);
    one.position.y = y;
    one.castShadow = true;
    lamp.add(one);
    return one;
  };
  add(new CylinderGeometry(0.008, 0.008, 0.08, 4), iron, -0.04);
  add(new ConeGeometry(0.095, 0.07, 6), brass, -0.11);
  add(new CylinderGeometry(0.066, 0.066, 0.15, 6), glass, -0.215);
  add(new CylinderGeometry(0.085, 0.075, 0.03, 6), brass, -0.305);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const rib = add(new BoxGeometry(0.014, 0.16, 0.014), iron, -0.215);
    rib.position.x = Math.cos(a) * 0.07;
    rib.position.z = Math.sin(a) * 0.07;
  }
  // (sa flamme : un éclat clair qui dépasse du verre)
  const heart = add(new ConeGeometry(0.072, 0.07, 6), flame, -0.225);
  heart.rotation.y = 0.5;
  group.add(lamp);
  const halo = new Mesh(
    new SphereGeometry(0.15, 10, 7),
    new MeshBasicMaterial({
      color: HALO,
      transparent: true,
      opacity: 0.4,
      blending: AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.position.set(0.19, TALL * 1.005 - 0.215, 0);
  group.add(halo);
  return { group, lamp, halo };
}

/** La lanterne sortie et allumée à `k` (0 : rangée … 1), qui se balance (`t`, s) */
export function setLantern(one: Lantern, k: number, t: number, steer = 0) {
  one.group.visible = k > 0.02;
  if (!one.group.visible) {
    return;
  }
  const up = 0.35 + 0.65 * Math.min(1, k * 1.6);
  one.group.scale.setScalar(up);
  one.lamp.rotation.z = Math.sin(t * 2.7) * 0.1 - steer * 0.35;
  one.lamp.rotation.x = Math.sin(t * 3.4 + 1) * 0.07;
  const beat = 1 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.03;
  one.halo.scale.setScalar(Math.max(0.01, k * beat));
}
