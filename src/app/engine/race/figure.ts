import { GRAVITY, Racer } from "../models/racer";

/**
 * LES FIGURES : un rond avec le stick gauche (l'écran : avec le doigt qui dirige ; le
 * clavier : une touche), en l'air. Après un tremplin ou un super saut, le kart vrille à
 * plat ; en planant ou en volant, il fait un tonneau. Finie avant le sol : un petit turbo
 * à la réception (tout de suite, en planant) ; touché le sol au milieu : il ralentit un
 * peu. Les adversaires en font aussi, quand leur saut leur en laisse le temps.
 *
 * Pur, compté en pas de physique (60 par seconde) : une pause ne les change pas. Rien
 * d'alloué par pas.
 */

/** La durée d'une figure (pas) */
export const FIGURE_STEPS = 34;
/** En l'air depuis ce temps au moins (pas) : jamais sur une simple bosse */
export const FIGURE_FROM = 5;
/** Presque finie en touchant le sol : elle compte */
export const FIGURE_NEARLY = 0.88;
/** Son turbo : bien moins qu'une orange de dérapage ; chaque figure de plus l'allonge */
export const FIGURE_BOOST = { boost: 1.35, time: 650, more: 250, most: 1400 };
/** Ratée : l'élan gardé */
export const FIGURE_MISSED = 0.74;
/** En planant, en volant : pas deux turbos en moins de ce temps (pas) */
export const FIGURE_REST = 150;

/** Le stick fait le rond au-delà de cette part de sa course */
const RING_PUSH = 0.55;
/** Il faut presque tout un tour (rad)… */
const RING_TURN = Math.PI * 1.7;
/** … en moins de ce temps (pas) */
const RING_STEPS = 48;
/** Un tour jamais plus vite que ça d'un pas à l'autre (rad) : un aller-retour, non */
const RING_STEP = 2.2;

/** Reconnaît un rond du stick, dans un sens ou dans l'autre */
export class StickRing {
  private angle = Number.NaN;
  private turned = 0;
  private steps = 0;

  /** Le stick à ce pas (x à droite, y vers le bas) : 1 un rond à droite, -1 à gauche */
  tick(x: number, y: number): -1 | 0 | 1 {
    if (Math.hypot(x, y) < RING_PUSH) {
      this.reset();
      return 0;
    }
    const angle = Math.atan2(y, x);
    const by = Number.isNaN(this.angle)
      ? 0
      : Math.atan2(Math.sin(angle - this.angle), Math.cos(angle - this.angle));
    this.angle = angle;
    // (reparti dans l'autre sens, ou sauté d'un bord à l'autre : un autre rond)
    if (by * this.turned < 0 || Math.abs(by) > RING_STEP) {
      this.turned = 0;
      this.steps = 0;
    }
    this.turned += by;
    this.steps = this.turned === 0 ? 0 : this.steps + 1;
    if (this.steps > RING_STEPS) {
      // (trop lent : le début est oublié)
      this.turned *= 1 - 1 / RING_STEPS;
    }
    if (Math.abs(this.turned) < RING_TURN) {
      return 0;
    }
    const side = this.turned > 0 ? 1 : -1;
    this.turned = 0;
    this.steps = 0;
    return side;
  }

  reset() {
    this.angle = Number.NaN;
    this.turned = 0;
    this.steps = 0;
  }
}

/** Une figure commence (faux : au sol, trop tôt, ou une autre est en cours) */
export function startFigure(racer: Racer, side: number): boolean {
  if (
    !racer.airborne ||
    racer.airTicks < FIGURE_FROM ||
    racer.figure > 0 ||
    racer.fallStart >= 0
  ) {
    return false;
  }
  racer.figure = 1 / FIGURE_STEPS;
  racer.figureSide = side < 0 ? -1 : 1;
  racer.figureRoll = racer.glideVz !== null;
  return true;
}

/** Un pas en l'air ; vrai : elle vient de finir */
export function stepFigure(racer: Racer): boolean {
  if (racer.figureRest > 0) {
    racer.figureRest--;
  }
  if (racer.figure <= 0) {
    return false;
  }
  racer.figure += 1 / FIGURE_STEPS;
  if (racer.figure < 1) {
    return false;
  }
  racer.figure = 0;
  racer.figures++;
  racer.figureRow++;
  return true;
}

/** Il se pose : `won` figures réussies dans ce saut (0 : aucune), ou une ratée */
export function landFigure(racer: Racer): { won: number; missed: boolean } {
  let missed = false;
  if (racer.figure > 0) {
    if (racer.figure >= FIGURE_NEARLY) {
      racer.figures++;
      racer.figureRow++;
    } else {
      missed = true;
    }
  }
  const won = missed ? 0 : racer.figureRow;
  racer.figure = 0;
  racer.figureRow = 0;
  return { won, missed };
}

/** Le temps du turbo de tant de figures (ms) */
export function figureTime(won: number): number {
  const { time, more, most } = FIGURE_BOOST;
  return Math.min(most, time + more * Math.max(0, won - 1));
}

/** Son tour à cette image (degrés, 0..360, du côté choisi) : vif, puis il se pose */
export function figureTurn(racer: Racer): number {
  const k = Math.min(1, Math.max(0, racer.figure));
  return racer.figureSide * 360 * k * k * (3 - 2 * k);
}

/** Les pas qu'il lui reste en l'air, le sol `gap` px plus bas (sans voile) */
export function airLeft(vz: number, gap: number): number {
  return gap <= 0 && vz <= 0
    ? 0
    : (vz + Math.sqrt(vz * vz + 2 * GRAVITY * Math.max(0, gap))) / GRAVITY;
}

/** Un adversaire a-t-il le temps d'une figure (avec de la marge) ? */
export function roomForFigure(racer: Racer, ground: number): boolean {
  return airLeft(racer.vz, racer.h - ground) > FIGURE_STEPS * 1.3;
}
