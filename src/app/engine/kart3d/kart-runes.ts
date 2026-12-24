import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  PlaneGeometry,
  Texture,
} from "three";

/**
 * Les ROUES RUNIQUES, gagnées au cœur du sanctuaire des Quatre Sceaux
 * (hub/sanctuary/) : un anneau d'or, un cabochon à la couleur de chaque sceau, et une
 * lueur discrète sur le flanc qui passe lentement de l'une à l'autre. Pour l'œil
 * seulement. Bâties pour les seuls karts qui les portent.
 */
const GOLD = "#e0b64c";
const STONE = "#4a4f5c";
export const RUNE_TINTS = ["#4fc8ff", "#ff9a2e", "#e9f6ff", "#8df07a"] as const;
const TINTS = RUNE_TINTS.map((tint) => new Color(tint));
/** La lueur : sa force, le temps d'une couleur (s) */
const GLOW = 0.42;
const EACH = 2.6;

/** L'ornement d'une roue de rayon `r`, large de `w` ; il tourne avec elle, autour de x */
export function buildRunes(r: number, w: number, cloth: Texture): Group {
  const toon = (name: string, color: string) =>
    new MeshToonMaterial({ name, color, gradientMap: cloth });
  const gold = toon("rune-gold", GOLD);
  const stone = toon("rune-stone", STONE);
  const gems = RUNE_TINTS.map((tint, k) => toon(`rune-gem-${k}`, tint));
  const wheel = new Group();
  for (const side of [-1, 1]) {
    const plate = new Mesh(
      new CylinderGeometry(r * 0.66, r * 0.7, w * 0.07, 16),
      gold
    );
    const hub = new Mesh(
      new CylinderGeometry(r * 0.54, r * 0.58, w * 0.09, 16),
      stone
    );
    for (const disc of [plate, hub]) {
      disc.rotation.z = Math.PI / 2;
      wheel.add(disc);
    }
    plate.position.x = side * w * 0.5;
    hub.position.x = side * w * 0.515;
    for (const [k, gem] of gems.entries()) {
      const a = (k / 4) * Math.PI * 2;
      const jewel = new Mesh(new BoxGeometry(w * 0.09, r * 0.2, r * 0.2), gem);
      jewel.position.set(
        side * w * 0.56,
        Math.cos(a) * r * 0.36,
        Math.sin(a) * r * 0.36
      );
      jewel.rotation.x = a + Math.PI / 4;
      // (un trait gravé entre deux cabochons)
      const line = new Mesh(new BoxGeometry(w * 0.05, r * 0.3, r * 0.05), gold);
      const b = a + Math.PI / 4;
      line.position.set(
        side * w * 0.55,
        Math.cos(b) * r * 0.3,
        Math.sin(b) * r * 0.3
      );
      line.rotation.x = b;
      wheel.add(jewel, line);
    }
  }
  return wheel;
}

/** La lueur au flanc d'une roue (elle ne tourne pas) ; `x` : de quel côté du kart */
export function buildRuneGlow(
  r: number,
  w: number,
  x: number,
  glow: Texture
): Mesh {
  const mesh = new Mesh(
    new PlaneGeometry(r * 2.9, r * 2.9),
    new MeshBasicMaterial({
      color: RUNE_TINTS[0],
      map: glow,
      transparent: true,
      opacity: GLOW,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
    })
  );
  mesh.rotation.y = Math.PI / 2;
  mesh.position.x = (Math.sign(x) || 1) * w * 0.66;
  return mesh;
}

/** Une image : la couleur qui passe d'un sceau au suivant, la lueur qui respire */
export function setRuneGlow(mesh: Mesh, time: number, k: number, far: boolean) {
  mesh.visible = !far;
  if (far) {
    return;
  }
  const at = time / EACH + k * 0.5;
  const from = Math.floor(at) % 4;
  const share = Math.min(1, Math.max(0, (at % 1) * 2 - 1));
  const material = mesh.material as MeshBasicMaterial;
  material.color.lerpColors(TINTS[from], TINTS[(from + 1) % 4], share);
  material.opacity = GLOW * (0.8 + Math.sin(time * 1.7 + k) * 0.2);
}
