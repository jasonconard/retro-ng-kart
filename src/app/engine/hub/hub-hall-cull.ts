import type { PropHider } from "./hub-landmarks";

/**
 * La grande halle de l'usine de robots vue de l'intérieur : ses murs, son toit et sa
 * verrière sont pleins, rien du dehors ne se voit que par sa porte. La caméra dedans,
 * les objets du dehors ne sont pas placés (HubProps.hideWhere), sauf ceux que la porte
 * laisse voir : plusieurs dizaines de dessins de moins à la course la plus chargée.
 */

/** px de carte (tools/hub/robot_factory.py HALL, DOOR_SECTIONS, FLOOR_H) */
export const FACTORY_HALL = {
  x0: 6160,
  y0: 15_020,
  x1: 7720,
  y1: 15_920,
  /** Sa porte : dans le mur ouest, d'un y à l'autre */
  door: { x: 6160, from: 15_740, to: 15_860 },
  /** Le haut de ses murs (son sol 76, ses murs 86 unités à l'échelle 1,5) */
  top: 200,
} as const;
/** px : la caméra est dedans à partir de cette distance des murs */
const INSIDE = 6;
/** px : plus près de la porte que ça, tout est dessiné (le kart va sortir) */
const NEAR_DOOR = 420;
/**
 * De plus loin, la porte ne laisse voir que ce côté de l'ouest : devant elle, élargi
 * d'autant (px) et de cette pente (px par px au-delà). Pas l'œil exact : les objets ne
 * sont placés de nouveau que tous les quelques centaines de px (REPLACE_DISTANCE)
 */
const SIGHT = { margin: 40, slope: 1.6 };

export class HallCull {
  private inside = false;

  /** `there` : l'île a cette halle (island1) */
  constructor(private readonly there: boolean) {}

  private readonly outdoors: PropHider = {
    within: (x, y, reach) =>
      x + reach < FACTORY_HALL.x0 ||
      x - reach > FACTORY_HALL.x1 ||
      y + reach < FACTORY_HALL.y0 ||
      y - reach > FACTORY_HALL.y1,
    holds: (x, y, reach) => !HallCull.throughDoor(x, y, reach),
  };

  /** Ce qui n'est pas vu (null : la caméra dehors, tout est dessiné) */
  get hider(): PropHider | null {
    return this.inside ? this.outdoors : null;
  }

  /** À chaque image : la caméra en (x, y) (px de carte), sa hauteur z (px) */
  update(x: number, y: number, z: number) {
    const { door } = FACTORY_HALL;
    this.inside =
      this.there &&
      x > FACTORY_HALL.x0 + INSIDE &&
      x < FACTORY_HALL.x1 - INSIDE &&
      y > FACTORY_HALL.y0 + INSIDE &&
      y < FACTORY_HALL.y1 - INSIDE &&
      z < FACTORY_HALL.top &&
      Math.hypot(x - door.x, y - (door.from + door.to) / 2) > NEAR_DOOR;
  }

  /** Une chose (son milieu, son rayon) que la porte peut laisser voir, à l'ouest */
  private static throughDoor(x: number, y: number, reach: number): boolean {
    const { door } = FACTORY_HALL;
    if (x - reach > door.x) {
      return false;
    }
    const spread =
      SIGHT.margin + reach + Math.max(0, door.x - x + reach) * SIGHT.slope;
    return y > door.from - spread && y < door.to + spread;
  }
}
