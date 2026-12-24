import type { FrostRun } from "./climber";
import { runAt } from "./climber";
import { FROST_RUNS } from "./frost-runs";

/**
 * LES PNEUS À CRAMPONS (la capacité « crampons », abilities.ts) : on tient sur la glace et
 * le verglas (la patinoire, les lacs gelés, les plaques) comme sur la route, et on monte
 * les langues de glace balisées (frost-runs.ts). Sans eux, une langue se descend, elle ne
 * se monte pas : le kart y ralentit, puis glisse jusqu'en bas. Pur (studs.spec.ts).
 *
 * Distances en px, caps en degrés, un pas = 1/60 s.
 */

/** Sans crampons, la glissade gagne sur l'élan du kart en tant de pas */
const SLIDE_RISE = 45;
/** … jusqu'à le redescendre à cette vitesse (px par pas) */
export const SLIDE_PACE = 1.7;
/** En descente, elle ajoute un peu d'élan */
const SLIDE_DOWN = 0.5;
/** Prévenu quand il monte depuis tant de pas */
const TOLD_AFTER = 14;
/** Les crampons sortent d'aussi loin d'une langue (px), en ce temps (ms) */
export const STUDS_REACH = 90;
const STUDS_TIME = 220;

export interface StudInput {
  x: number;
  y: number;
  /** Son cap (deg), sa vitesse (px par pas) */
  rotation: number;
  speed: number;
  airborne: boolean;
  /** La capacité : gagnée ou prêtée */
  may: boolean;
  /** Sur de la glace de l'île (island.isIce), hors des langues */
  ice: boolean;
}

/** `grip` : les crampons mordent ; `refused` : il glisse, faute de crampons */
export type StudEvent = "grip" | "refused" | null;

export interface StudStep {
  /** Il tient : la glace ne lui fait rien, une pente gelée ne le retient plus */
  holds: boolean;
  /** Emporté vers le bas d'une langue (px, ce pas) */
  dx: number;
  dy: number;
  event: StudEvent;
}

/** La langue de glace sous un point (null : aucune) */
export function runUnder(
  x: number,
  y: number,
  runs: readonly FrostRun[] = FROST_RUNS
): FrostRun | null {
  for (const run of runs) {
    if (runAt(run, x, y)) {
      return run;
    }
  }
  return null;
}

/** Le kart du joueur, ses crampons */
export class StudRider {
  /** Sortis (0..1), pour le dessin */
  shown = 0;
  private slid = 0;
  private climbing = 0;
  private told = false;
  private held = false;
  private readonly step: StudStep = { holds: false, dx: 0, dy: 0, event: null };

  constructor(private readonly runs: readonly FrostRun[] = FROST_RUNS) {}

  tick(kart: StudInput): StudStep {
    const { step } = this;
    step.dx = step.dy = 0;
    step.event = null;
    step.holds = false;
    if (kart.airborne) {
      return step;
    }
    let on: ReturnType<typeof runAt> = null;
    for (const run of this.runs) {
      on ??= runAt(run, kart.x, kart.y);
    }
    const icy = kart.ice || on !== null;
    step.holds = kart.may && icy;
    if (step.holds) {
      step.event = this.held || Math.abs(kart.speed) < 0.4 ? null : "grip";
      this.held ||= step.event === "grip";
    } else {
      this.held = false;
    }
    if (!on || kart.may) {
      this.slid = Math.max(0, this.slid - 2);
      this.climbing = 0;
      this.told &&= on !== null;
      return step;
    }
    this.slid = Math.min(SLIDE_RISE, this.slid + 1);
    const way = (kart.rotation * Math.PI) / 180;
    const up = (Math.sin(way) * on.ux + Math.cos(way) * on.uy) * kart.speed;
    const t = this.slid / SLIDE_RISE;
    const go =
      on.grade <= 0.02
        ? 0
        : up > 0
          ? up * t + SLIDE_PACE * t * t
          : SLIDE_DOWN * t + (up > -0.3 ? SLIDE_PACE * 0.7 * t : 0);
    step.dx = -on.ux * go;
    step.dy = -on.uy * go;
    this.climbing = up > 0.3 ? this.climbing + 1 : 0;
    if (!this.told && this.climbing >= TOLD_AFTER) {
      this.told = true;
      step.event = "refused";
    }
    return step;
  }

  /** Une image : ils sortent sur la glace, ou près d'une langue */
  animate(
    kart: { x: number; y: number },
    may: boolean,
    ice: boolean,
    delta: number
  ): number {
    const out = may && (ice || this.near(kart.x, kart.y));
    this.shown = Math.min(
      1,
      Math.max(0, this.shown + ((out ? 1 : -1) * delta) / STUDS_TIME)
    );
    return this.shown;
  }

  /** À portée d'une langue */
  near(x: number, y: number, reach = STUDS_REACH): boolean {
    for (const { points } of this.runs) {
      for (const [px, py] of points) {
        if (Math.abs(px - x) < reach && Math.abs(py - y) < reach) {
          return true;
        }
      }
    }
    return false;
  }

  reset() {
    this.shown = 0;
    this.slid = 0;
    this.climbing = 0;
    this.told = false;
    this.held = false;
  }
}
