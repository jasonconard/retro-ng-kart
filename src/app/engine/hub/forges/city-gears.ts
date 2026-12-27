import { Group, Mesh, type MeshBasicMaterial } from "three";
import { type Frame, model } from "../riviera/riviera-shapes";
import { SHOPS } from "./city.data";
import { CITY } from "./city-ground";
import { EAVE, WALL } from "./city-layout";
import { bakeFire } from "./foundry-light";
import { disc, gear, ORE } from "./foundry-shapes";

/**
 * Les engrenages de l'atelier des roues, tous en mouvement : l'enseigne du toit (deux roues
 * qui s'entraînent), la grande roue dans son bâti, trois roues au mur. Repère de l'atelier.
 */

interface Wheel {
  /** Le milieu de son axe (u, v, hauteur) */
  u: number;
  v: number;
  z: number;
  r: number;
  teeth: number;
  deep: number;
  color: string;
  /** Tours par seconde (positif : de v vers le haut), son départ (rad) */
  speed: number;
  start: number;
  /** Son axe le long de v, et non de u */
  across?: boolean;
}

const TURN = Math.PI * 2;
/** Deux roues au même pas de dents : 14 dents pour 24 px, 7 pour 12 */
const [BIG, SMALL] = [24, 12];
const SIGN_TURN = 0.05;
/** De la grande vers la petite : vers la droite, un peu plus bas */
const LEAN = -0.32;
const APART = (BIG + SMALL) * 0.945;
export const SIGN_GEARS: readonly Wheel[] = [
  {
    u: -8.5,
    v: -10,
    z: EAVE + 26,
    r: BIG,
    teeth: 14,
    deep: 4,
    color: ORE.copper,
    speed: SIGN_TURN,
    // (une dent vers la petite…)
    start: LEAN,
  },
  {
    u: -8.5,
    v: -10 + Math.cos(LEAN) * APART,
    z: EAVE + 26 + Math.sin(LEAN) * APART,
    r: SMALL,
    teeth: 7,
    deep: 4,
    color: ORE.brass,
    speed: -SIGN_TURN * 2,
    // (…qui lui présente un creux)
    start: LEAN + Math.PI + Math.PI / 7,
  },
];
const back = SHOPS.roues.deep - WALL - 1.8;
export const WALL_GEARS: readonly Wheel[] = [
  [-6, 18, 8, ORE.brass, 0.07],
  [-30, 21, 5, ORE.copper, -0.11],
  [-18, 9, 4.6, ORE.copper, 0.12],
].map(([v, z, r, color, speed]) => ({
  u: back,
  v: v as number,
  z: z as number,
  r: r as number,
  teeth: 10,
  deep: 1.2,
  color: color as string,
  speed: speed as number,
  start: 0,
}));
/** L'établi (city-layout.ts PLANS.roues.clutter) */
const FLOOR_GEAR: Wheel = {
  u: 48,
  v: -28,
  z: 12.5,
  r: 11.5,
  teeth: 12,
  deep: 3,
  color: ORE.copperLight,
  speed: 0.09,
  start: 0,
  across: true,
};

/** L'angle d'une roue à l'instant `time` */
export const wheelAngle = ({ speed, start }: Wheel, time: number) =>
  start + speed * TURN * time;

export class ShopGears {
  readonly group = new Group();
  private readonly wheels: { mesh: Mesh; wheel: Wheel }[] = [];

  constructor(stone: MeshBasicMaterial, room: MeshBasicMaterial) {
    const { group } = this;
    const { x, y, z, way } = SHOPS.roues;
    group.position.set(x - CITY[0], CITY[1] - y, z);
    group.rotation.z = -way;
    const add = (wheel: Wheel, inside: boolean) => {
      const { u, v, z: high, r, teeth, deep, color, across } = wheel;
      const geometry = model([0, 0], false, (kit) => {
        // (debout, son axe le long de x ; la mise au repos se fait en tournant autour)
        const f = kit.frame(0, 0);
        const g: Frame = (s, o, h) => f(deep / 2 - o, s, h);
        gear(kit, g, r, teeth, color, deep);
        // (son dos)
        const behind: Frame = (s, o, h) => g(s, deep - o, h);
        gear(kit, behind, r, teeth, color, deep);
        disc(kit, g, [0, 0], r * 0.14, deep + 0.9, ORE.iron, false, 8);
      });
      const mesh = new Mesh(
        inside ? bakeFire(geometry, null) : geometry,
        inside ? room : stone
      );
      mesh.name = "forges-engrenage";
      const hold = new Group();
      hold.position.set(u, -v, high);
      hold.rotation.z = across ? Math.PI / 2 : 0;
      hold.add(mesh);
      group.add(hold);
      this.wheels.push({ mesh, wheel });
    };
    for (const wheel of SIGN_GEARS) {
      add(wheel, false);
    }
    for (const wheel of [...WALL_GEARS, FLOOR_GEAR]) {
      add(wheel, true);
    }
    this.render(0);
  }

  render(time: number) {
    for (const { mesh, wheel } of this.wheels) {
      mesh.rotation.x = -wheelAngle(wheel, time);
    }
  }

  dispose() {
    for (const { mesh } of this.wheels) {
      mesh.geometry.dispose();
    }
  }
}
