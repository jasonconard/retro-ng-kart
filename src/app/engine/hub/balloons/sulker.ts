import type { Rolling } from "../airport/suitcase";
import { CHILI, LEVEL, MID, PODIUM, SULKER, TEAPOT } from "./balloons-layout";

/**
 * LE BALLON QUI BOUDE, la petite quête de Célestine Nacelle : Boudu est tout plat. Il lui
 * faut trois sources d'air chaud : la marmite de piments, la théière, et le discours du
 * maire. Rendues, il se regonfle d'un coup et s'envole… avec le maire accroché dessous, qui
 * n'a pas fini sa phrase. Pur, rien d'alloué par pas.
 */
export const SOURCES = [CHILI, TEAPOT, PODIUM] as const;
/** On prend une source d'aussi loin (px) : devant elle, elle est derrière un étal */
export const TAKE = 30;
/** Il se gonfle, décolle, fait son tour, puis reste là-haut (s) */
export const SWELL = 2.6;
export const CLIMB = 5;
export const TOUR = 26;
export const SHOW = SWELL + CLIMB + TOUR;
/** Là-haut, chez lui (px au-dessus du camp) */
export const PERCH = 96;

const ease = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

export class Sulker {
  open = false;
  /** Rendu un jour : il flotte au-dessus du camp, le maire dessous */
  home = false;
  touched = 0;
  /** Depuis quand il se regonfle (s) ; -1 : rien ne se passe */
  show = -1;
  /** Le ballon : 0 tout plat … 1 bien rond ; où il est */
  full = 0;
  readonly at: Rolling = { ...SULKER, turn: 0 };
  /** Le kart, pour ce qu'il porte */
  readonly kart = { x: 0, y: 0, h: LEVEL, rotation: 0 };
  private time = 0;

  get left(): number {
    return SOURCES.length - this.touched;
  }

  /** Le maire est là-haut, accroché */
  get hanging(): boolean {
    return this.show >= 0 ? this.show > SWELL * 0.6 : this.home && !this.open;
  }

  sync(open: boolean, all: boolean, home: boolean) {
    this.home = home;
    if (open !== this.open) {
      this.open = open;
      this.touched = 0;
      if (open) {
        this.show = -1;
      }
    }
    if (open && all) {
      this.touched = SOURCES.length;
    }
  }

  give() {
    this.open = false;
    this.home = true;
    this.touched = 0;
    this.show = 0;
  }

  /** La source suivante est prise ? Son rang (0..2) ; -1 : non */
  grab(x: number, y: number, h: number): number {
    const next = this.nearest();
    if (
      !this.open ||
      !next ||
      Math.abs(h - next.h) > 14 ||
      Math.hypot(next.x - x, next.y - y) > TAKE
    ) {
      return -1;
    }
    return this.touched++;
  }

  /** La source à aller chercher ; null : tout est à bord */
  nearest(): { x: number; y: number; h: number } | null {
    return SOURCES[this.touched] ?? null;
  }

  /** Une image (s) */
  move(dt: number, x: number, y: number, h: number, rotation: number) {
    const { kart, at } = this;
    kart.x = x;
    kart.y = y;
    kart.h = h;
    kart.rotation = rotation;
    this.time += dt;
    if (this.show >= 0) {
      this.show += dt;
      if (this.show >= SHOW) {
        this.show = -1;
      }
    }
    if (this.show < 0 && (!this.home || this.open)) {
      // (il soupire)
      this.full = 0.06 + 0.05 * Math.max(0, Math.sin(this.time * 1.4));
      at.x = SULKER.x;
      at.y = SULKER.y;
      at.h = LEVEL;
      at.turn = 0;
      return;
    }
    const t = this.show < 0 ? SHOW : this.show;
    this.full = ease(t / SWELL);
    const up = ease((t - SWELL * 0.8) / CLIMB);
    // (un tour du camp, puis il revient au-dessus de chez lui)
    const turn = ease((t - SWELL - CLIMB * 0.5) / TOUR) * Math.PI * 2;
    const [dx, dy] = [SULKER.x - MID.x, SULKER.y - MID.y];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    at.x = MID.x + dx * c - dy * s;
    at.y = MID.y + dx * s + dy * c;
    at.h = LEVEL + up * (PERCH + 5 * Math.sin(this.time * 0.8));
    at.turn = -turn;
  }
}
