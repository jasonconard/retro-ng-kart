import {
  DriftCourse,
  JumpCourse,
  TrialCourse,
  crossedGate,
  landingOn,
} from "./challenge-courses";

/**
 * Les règles des défis du socle, sans le jeu autour (challenge.service.ts les nourrit
 * du kart à chaque image) : le score du drift en portes, les essais du saut sur
 * cibles, les portes obligatoires du contre-la-montre.
 */

/** Ce que les règles lisent du kart à une image */
export interface KartSample {
  x: number;
  y: number;
  /** En dérapage */
  drifting: boolean;
  /** Ses mini-turbos lancés depuis le départ du kart (Racer.miniTurbos) */
  miniTurbos: number;
  /** Son boost (Racer.bonus) : 1,55 un mini-turbo bleu, 1,8 un rouge */
  bonus: number;
  airborne: boolean;
  /** Une figure faite au décollage (Racer.trick) */
  trick: boolean;
  /** ms (performance.now) */
  now: number;
}

/**
 * Le drift en portes :
 * - une porte passée dans l'ordre, dans son sens, en dérapage : +100 ;
 * - les mini-turbos lancés depuis la porte d'avant (2 au plus) comptent à la porte
 *   suivante passée en dérapage : bleu +50, rouge +100, fois la chaîne ;
 * - la chaîne : les portes passées d'affilée avec un mini-turbo (×1 à ×4) ; une porte
 *   passée sans dérapage ne rapporte rien et casse la chaîne ;
 * - au bout du parcours : +200 et +10 par seconde restante.
 * Une porte passée hors de l'ordre, à l'envers, ou une boucle sur place : rien.
 */
export const DRIFT_POINTS = {
  gate: 100,
  blue: 50,
  red: 100,
  chainMax: 4,
  bankMax: 2,
  finish: 200,
  perSecond: 10,
  /** Un dérapage fini depuis si peu (ms : le mini-turbo lâché juste avant) compte */
  grace: 350,
} as const;

/** Un boost d'au moins ça : un mini-turbo rouge (DRIFT_TURBOS) */
const RED_BOOST = 1.7;

export interface DriftGain {
  gate: number;
  points: number;
  drifted: boolean;
  turbos: number;
  chain: number;
}

export class DriftScorer {
  /** La porte à passer (son indice ; = le nombre de portes : fini) */
  next = 0;
  score = 0;
  chain = 0;
  /** Les portes passées en dérapage, la plus longue chaîne */
  drifted = 0;
  bestChain = 0;
  /** Les mini-turbos lancés depuis la dernière porte : « blue » ou « red » */
  bank: ("blue" | "red")[] = [];
  private prev: { x: number; y: number } | null = null;
  private turbos: number | null = null;
  private lastDrift = -Infinity;

  constructor(readonly course: DriftCourse) {}

  get done(): boolean {
    return this.next >= this.course.gates.length;
  }

  /** Une image : la porte passée, ses points ; null : rien */
  step(s: KartSample): DriftGain | null {
    if (s.drifting) {
      this.lastDrift = s.now;
    }
    if (this.turbos === null) {
      this.turbos = s.miniTurbos;
    } else if (s.miniTurbos > this.turbos) {
      for (let k = this.turbos; k < s.miniTurbos; k++) {
        if (this.bank.length < DRIFT_POINTS.bankMax) {
          this.bank.push(s.bonus >= RED_BOOST ? "red" : "blue");
        }
      }
      this.turbos = s.miniTurbos;
    }
    const prev = this.prev;
    this.prev = { x: s.x, y: s.y };
    if (!prev || this.done) {
      return null;
    }
    const gate = this.course.gates[this.next];
    if (!crossedGate(gate, prev.x, prev.y, s.x, s.y)) {
      return null;
    }
    const drifted = s.drifting || s.now - this.lastDrift <= DRIFT_POINTS.grace;
    let points = 0;
    const turbos = drifted ? this.bank.length : 0;
    if (drifted) {
      points = DRIFT_POINTS.gate;
      if (turbos > 0) {
        this.chain = Math.min(DRIFT_POINTS.chainMax, this.chain + 1);
        for (const turbo of this.bank) {
          points += DRIFT_POINTS[turbo] * this.chain;
        }
      } else {
        this.chain = 0;
      }
    } else {
      this.chain = 0;
    }
    this.bank = [];
    this.score += points;
    this.drifted += drifted ? 1 : 0;
    this.bestChain = Math.max(this.bestChain, this.chain);
    const gain = {
      gate: this.next,
      points,
      drifted,
      turbos,
      chain: this.chain,
    };
    this.next++;
    return gain;
  }

  /** Le score final : le parcours fini, son bonus et le temps qui reste */
  total(secondsLeft: number): number {
    return this.done
      ? this.score +
          DRIFT_POINTS.finish +
          DRIFT_POINTS.perSecond * Math.max(0, Math.floor(secondsLeft))
      : this.score;
  }
}

/**
 * Le saut sur cibles : des essais (JUMP_TRIES), chacun depuis l'élan : décoller du
 * bord du tremplin, atterrir sur une cible (centre 100, milieu 50, bord 25, fois la
 * cible : ×1 la plus proche, ×1,5, ×2 la plus loin) ; une figure au décollage : ×1,5.
 * Un vol qui ne part pas du tremplin ne compte pas.
 */
export const JUMP_POINTS = {
  trick: 1.5,
  /** Le décollage compte à moins de ça du bord du tremplin (px) */
  lip: 40,
} as const;

export interface JumpLanding {
  points: number;
  target: number;
  trick: boolean;
  x: number;
  y: number;
}

export class JumpScorer {
  /** En vol depuis le tremplin, sa figure */
  flying = false;
  trick = false;
  private wasAirborne = false;

  constructor(readonly course: JumpCourse) {}

  /** Une image : l'atterrissage d'un vol parti du tremplin ; null : rien */
  step(s: KartSample): JumpLanding | null {
    const [bx, by] = this.course.ramp.b;
    let landing: JumpLanding | null = null;
    if (s.airborne && !this.wasAirborne) {
      this.flying = Math.hypot(s.x - bx, s.y - by) <= JUMP_POINTS.lip;
      this.trick = false;
    }
    if (s.airborne && this.flying && s.trick) {
      this.trick = true;
    }
    if (!s.airborne && this.wasAirborne && this.flying) {
      const on = landingOn(this.course, s.x, s.y);
      landing = {
        points: Math.round(on.points * (this.trick ? JUMP_POINTS.trick : 1)),
        target: on.target,
        trick: this.trick,
        x: s.x,
        y: s.y,
      };
      this.flying = false;
    }
    this.wasAirborne = s.airborne;
    return landing;
  }

  /** Un nouvel essai : rien en vol */
  reset() {
    this.flying = false;
    this.trick = false;
    this.wasAirborne = false;
  }
}

/**
 * Le contre-la-montre : ses portes passées dans l'ordre (une porte sautée par un
 * raccourci ne compte pas : il faut revenir la passer), puis l'arrivée (sa porte
 * franchie, ou son milieu atteint)
 */
export class TrialProgress {
  next = 0;
  private prev: { x: number; y: number } | null = null;

  constructor(
    readonly course: TrialCourse,
    readonly finishRadius: number
  ) {}

  get gatesLeft(): number {
    return this.course.gates.length - this.next;
  }

  /** Le point vers lequel aller : la porte suivante, ou l'arrivée */
  get aim(): { x: number; y: number } {
    return this.course.gates[this.next] ?? this.course.finish;
  }

  /** Une image : « gate » une porte passée, « finish » l'arrivée, null rien */
  step(x: number, y: number): "gate" | "finish" | null {
    const prev = this.prev;
    this.prev = { x, y };
    if (!prev) {
      return null;
    }
    const gate = this.course.gates[this.next];
    if (gate) {
      // (une porte : un peu de marge sur ses poteaux, ils sont larges)
      if (crossedGate(gate, prev.x, prev.y, x, y, 6)) {
        this.next++;
        return "gate";
      }
      return null;
    }
    const finish = this.course.finish;
    if (
      crossedGate(finish, prev.x, prev.y, x, y, 6) ||
      Math.hypot(x - finish.x, y - finish.y) <= this.finishRadius
    ) {
      return "finish";
    }
    return null;
  }
}
