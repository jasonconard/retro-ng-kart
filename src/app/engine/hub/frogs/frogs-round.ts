import type { Racer } from "../../models/racer";
import { flightTicks, launchTo } from "../boss/cap-ring";
import { DRUMS, DRUM_R, type Drum } from "./frogs-layout";

/**
 * LES CINQ TAMBOURS : rebondir sur les cinq tambours-nénuphars sans toucher l'eau ni la vase.
 * Le même rebond que les chapeaux de la ronde du Roi champignon (boss/cap-ring.ts : son élan,
 * son vol) ; un tambour voisin devant le kart ? Son vol y est guidé, à toutes les allures. On
 * les prend dans un sens ou dans l'autre. Pur (frogs.spec.ts).
 */

/** La prime (climb.service.ts la garde, comme les autres trésors) */
export const DRUM_PRIZE = {
  id: "grenouilles-tambours",
  name: "La baguette de rechange du chef",
  nameEn: "The conductor's spare baton",
  coins: 150,
} as const;

/** Il monte d'autant (px) : guidé vers un tambour, ou lancé vers la rive */
export const APEX = 26;
export const LAST_APEX = 15;
/** Le tambour visé est à moins de cet angle devant le kart (rad) */
const CONE = 1.2;
/** Le joueur se détourne de plus que ça : son vol n'est plus guidé */
const QUIT = 1.9;
const GUIDE_MAX = 5;
const GUIDE_TURN = 0.04;
/** Hors des tambours, au sol depuis tant de pas : la série est finie */
const LOST = 3;

type Kart = Pick<Racer, "x" | "y" | "h" | "airborne" | "rotation">;

/** « rate » : la série s'arrête là (dite à partir de deux tambours) */
export type DrumEvent = "touche" | "gagne" | "rate" | null;

export interface DrumStep {
  event: DrumEvent;
  /** L'élan vers le haut (px par pas), 0 : aucun ; vers un autre tambour ? */
  launch: number;
  aimed: boolean;
  /** L'aide du vol (px), le cap (degrés) */
  dx: number;
  dy: number;
  turn: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** De combien (x, y) est à côté du cap du kart (rad) */
const aside = (kart: Kart, to: Drum) =>
  wrap(
    Math.atan2(to.x - kart.x, to.y - kart.y) - (kart.rotation * Math.PI) / 180
  );

export class DrumRound {
  /** Les tambours de la série en cours */
  readonly hit = DRUMS.map(() => false);
  /** Le dernier touché, depuis tant de pas (la vue l'écrase) */
  last = -1;
  since = 1e6;
  /** Réussi il y a tant de pas (la vue les garde allumés) */
  shine = 0;
  private to: Drum | null = null;
  private left = 0;
  private grounded = 0;
  private px = NaN;
  private py = NaN;
  /** Une seule réponse, réécrite à chaque pas */
  private readonly step: DrumStep = {
    event: null,
    launch: 0,
    aimed: false,
    dx: 0,
    dy: 0,
    turn: 0,
  };

  get count(): number {
    return this.hit.reduce((sum, one) => sum + (one ? 1 : 0), 0);
  }

  tick(kart: Kart): DrumStep {
    const { step } = this;
    step.event = null;
    step.launch = step.dx = step.dy = step.turn = 0;
    step.aimed = false;
    this.since++;
    this.shine = Math.max(0, this.shine - 1);
    if (kart.airborne) {
      this.grounded = 0;
      this.guide(kart);
    } else {
      this.to = null;
      const k = DRUMS.findIndex(
        ({ x, y }) => Math.hypot(kart.x - x, kart.y - y) < DRUM_R
      );
      if (k >= 0) {
        this.bounce(kart, k);
      } else if (this.last >= 0 && ++this.grounded > LOST) {
        step.event = this.count > 1 && this.shine === 0 ? "rate" : null;
        this.last = -1;
        this.hit.fill(false);
      }
    }
    // (son propre mouvement au pas suivant : l'aide n'en est pas)
    this.px = kart.x + step.dx;
    this.py = kart.y + step.dy;
    return step;
  }

  private bounce(kart: Kart, k: number) {
    const { step } = this;
    this.grounded = 0;
    let least = CONE;
    for (const n of [k - 1, k + 1]) {
      const next = DRUMS[n];
      const off = next ? Math.abs(aside(kart, next)) : Infinity;
      if (off < least) {
        least = off;
        this.to = next;
      }
    }
    step.aimed = this.to !== null;
    step.launch = launchTo(step.aimed ? APEX : LAST_APEX);
    this.left = flightTicks(step.launch, 0);
    const before = this.count;
    this.hit[k] = true;
    this.last = k;
    this.since = 0;
    step.event = "touche";
    if (before === DRUMS.length - 1 && this.count === DRUMS.length) {
      step.event = "gagne";
      this.shine = 8 * 60;
    }
  }

  private guide(kart: Kart) {
    const { to, step } = this;
    this.left--;
    if (!to || this.left <= 0) {
      return;
    }
    const [dx, dy] = [to.x - kart.x, to.y - kart.y];
    if (Math.hypot(dx, dy) > 22) {
      const off = aside(kart, to);
      if (Math.abs(off) > QUIT) {
        this.to = null;
        return;
      }
      step.turn =
        (Math.max(-GUIDE_TURN, Math.min(GUIDE_TURN, off)) * 180) / Math.PI;
    }
    const x = dx / this.left - (kart.x - this.px || 0);
    const y = dy / this.left - (kart.y - this.py || 0);
    const k = Math.min(1, GUIDE_MAX / (Math.hypot(x, y) || 1));
    step.dx = x * k;
    step.dy = y * k;
  }
}
