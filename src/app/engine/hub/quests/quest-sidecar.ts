import { Matrix4, Mesh, Quaternion, Vector3 } from "three";
import type { LowPolyBuilder } from "../../world/lowpoly";

/**
 * Ce qui roule à côté du kart y est accroché, comme la roue d'un side-car (le joueur,
 * 2026-12-26 : « l'attacher au kart pour plus de naturel ») : il a la pose du kart telle
 * qu'elle est dessinée (la pente, le dévers, un dérapage, un saut), sans retard.
 *
 * Le repère du kart (HubKart3d.frame) : sa gauche en x, le haut en y, son avant en z ;
 * l'origine au milieu, entre ses roues, sur la route.
 */

/** Le milieu de la roue, à droite du kart et un peu en arrière (px) */
const RIGHT = 3.7;
const BACK = 0.5;
/** Où l'essieu tient au kart : à droite de son milieu, et sa hauteur (px) */
const HOLD = 1;
const HOLD_UP = 1.25;
const REACH = RIGHT - HOLD;
/** Une bosse la soulève d'autant au plus (px), en à peu près 1 / tant de s */
const BUMP = 2;
const SPRING = 14;

const STEEL = "#4a4e55";
const NUT = "#c8432f";

/** L'essieu et ses deux jambes de force ; l'avant du kart en +x, sa droite en -y */
export function sidecarArm(b: LowPolyBuilder) {
  const bar = (
    from: [number, number, number],
    to: [number, number, number],
    r: number,
    color = STEEL
  ) => b.prism(from, to, r, r, 6, color, undefined, true);
  bar([0, 0, 0], [0, -REACH - 1.15, 0], 0.17);
  for (const x of [-1.3, 1.3]) {
    bar([x, 0, 0], [0, -REACH + 1.05, 0], 0.13);
  }
  // (l'écrou, dehors, et la rondelle qui serre la roue)
  bar([0, -REACH - 0.85, 0], [0, -REACH - 1.02, 0], 0.55, STEEL);
  bar([0, -REACH - 1.02, 0], [0, -REACH - 1.3, 0], 0.32, NUT);
}

export class Sidecar {
  /** Ce que la bosse sous la roue la soulève (px) */
  private raised = 0;
  private readonly local = new Matrix4();
  private readonly part = new Matrix4();
  private readonly spot = new Vector3();
  /** Un modèle (l'avant en +x, la gauche en +y, le haut en +z) dans le repère du kart */
  private readonly stand = new Matrix4().makeBasis(
    new Vector3(0, 0, 1),
    new Vector3(1, 0, 0),
    new Vector3(0, 1, 0)
  );
  private readonly turn = new Quaternion();
  private readonly axle = new Vector3(0, 1, 0);
  private readonly along = new Vector3(1, 0, 0);

  /** Ce qu'il porte : son milieu et son échelle, ce qu'il a tourné (rad), le kart en l'air */
  readonly load = { centre: 1, scale: 1, rolled: 0, flies: false };

  constructor(
    private readonly arm: Mesh,
    /** Le sol tel qu'il est dessiné, en un point du monde */
    private readonly groundAt: (x: number, y: number) => number
  ) {}

  hide() {
    this.arm.visible = false;
    this.raised = 0;
  }

  /**
   * Une image : `wheel`, telle que le dit `load`, accrochée au repère `frame` du kart
   */
  place(wheel: Mesh, frame: Matrix4, dt: number) {
    const { centre, scale, rolled, flies } = this.load;
    const r = centre * scale;
    const { spot, local, part, turn } = this;
    // (posée sur la même pente que le kart ; une bosse sous elle la soulève)
    spot.set(-RIGHT, r, -BACK).applyMatrix4(frame);
    const size = frame.getMaxScaleOnAxis();
    const need = flies
      ? 0
      : (this.groundAt(spot.x, spot.y) - spot.z) / size + r;
    const target = Math.min(BUMP, Math.max(0, need));
    this.raised += (target - this.raised) * (1 - Math.exp(-dt * SPRING));
    const up = r + this.raised;

    local
      .makeTranslation(-RIGHT, up, -BACK)
      .multiply(this.stand)
      .multiply(
        part.makeRotationFromQuaternion(
          turn.setFromAxisAngle(this.axle, rolled)
        )
      )
      .multiply(part.makeScale(scale, scale, scale))
      .multiply(part.makeTranslation(0, 0, -centre))
      .premultiply(frame)
      .decompose(wheel.position, wheel.quaternion, wheel.scale);

    // (l'essieu va du flanc du kart au milieu de la roue)
    const { arm } = this;
    const lean = -Math.atan2(up - HOLD_UP, REACH);
    local
      .makeTranslation(-HOLD, HOLD_UP, -BACK)
      .multiply(this.stand)
      .multiply(
        part.makeRotationFromQuaternion(turn.setFromAxisAngle(this.along, lean))
      )
      .premultiply(frame)
      .decompose(arm.position, arm.quaternion, arm.scale);
    arm.visible = wheel.visible;
  }
}
