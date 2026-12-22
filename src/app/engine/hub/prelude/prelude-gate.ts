import { DoubleSide, Mesh, MeshBasicMaterial, Scene } from "three";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { litByHub } from "../hub-light";

/**
 * La grille de la porte du tunnel dans la cuvette, tant que le Gardien n'est pas
 * battu (la galerie fermée : hub-tunnels.ts `lock`) : des barreaux de bois et deux
 * traverses cloutées en travers de la bouche du portail. Un maillage, un appel de
 * dessin ; le matériau des parcours des défis (couleurs par sommet, la lumière de
 * l'île : hub-challenge-courses.ts), son pipeline déjà fait. Cachée, jamais retirée.
 */

/** La bouche : sa demi-largeur, sa hauteur (px : tunnels.py DRIVE_HALF, la voûte) */
const HALF = 32;
const HEIGHT = 40;
/** Les barreaux : leur nombre, leur demi-épaisseur (px) ; devant la bouche (px) */
const BARS = 7;
const BAR = 2.2;
const AHEAD = 10;
const WOOD = "#7a5232";
const WOOD_DARK = "#4e331f";
const IRON = "#3b3f47";

const v = (x: number, y: number, h: number): Vec => [x, -y, h];

export class PreludeGate {
  readonly mesh: Mesh | null;

  /** La porte à (x, y), son sol à `floor` px, sa bouche vers +y de la carte */
  constructor(scene: Scene, x: number, y: number, floor: number) {
    const b = new LowPolyBuilder(() => 0, 11);
    b.albedo = true;
    const front = y + AHEAD;
    const box = (
      x0: number,
      x1: number,
      z0: number,
      z1: number,
      color: string
    ) => {
      const y0 = front - BAR;
      const y1 = front + BAR;
      const p = (px: number, py: number, pz: number) => v(px, py, pz);
      // (devant, derrière, les côtés : une boîte sans dessous)
      const faces: [Vec, Vec, Vec, Vec][] = [
        [p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)],
        [p(x1, y0, z0), p(x0, y0, z0), p(x0, y0, z1), p(x1, y0, z1)],
        [p(x0, y0, z0), p(x0, y1, z0), p(x0, y1, z1), p(x0, y0, z1)],
        [p(x1, y1, z0), p(x1, y0, z0), p(x1, y0, z1), p(x1, y1, z1)],
        [p(x0, y1, z1), p(x1, y1, z1), p(x1, y0, z1), p(x0, y0, z1)],
      ];
      for (const [a, c, d, e] of faces) {
        b.tri(a, c, d, color, true);
        b.tri(a, d, e, color, true);
      }
    };
    for (let k = 0; k < BARS; k++) {
      const bx = x - HALF + ((k + 0.5) / BARS) * HALF * 2;
      box(
        bx - BAR,
        bx + BAR,
        floor - 2,
        floor + HEIGHT,
        k % 2 ? WOOD : WOOD_DARK
      );
    }
    for (const h of [0.3, 0.72]) {
      box(
        x - HALF,
        x + HALF,
        floor + HEIGHT * h - 2.5,
        floor + HEIGHT * h + 2.5,
        IRON
      );
    }
    const mesh = b.mesh();
    if (mesh) {
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.material = litByHub(
        new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
      );
      mesh.frustumCulled = true;
      scene.add(mesh);
    }
    this.mesh = mesh;
  }

  /** Fermée (montrée) ou ouverte (cachée) */
  set shut(shut: boolean) {
    if (this.mesh) {
      this.mesh.visible = shut;
    }
  }

  dispose() {
    if (this.mesh) {
      this.mesh.removeFromParent();
      this.mesh.geometry.dispose();
      (this.mesh.material as MeshBasicMaterial).dispose();
    }
  }
}
