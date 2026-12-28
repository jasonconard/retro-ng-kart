import { type JumpRing, RING_KART, throughRing } from "../hub-rings";
import type { AbilityId } from "../progression/abilities";
import { SKY_STEPS, type SkyIsleId, skySpot, skyStepAt } from "./sky-isles";

/**
 * Les trois défis des Jardins suspendus : le vol (des portes dans l'ordre), les figures
 * (autant qu'on peut en un temps), le super saut (les six marches, sans tomber). On se
 * pose sur la rosace de son île et l'on s'y arrête : il s'arme ; le chrono part quand on
 * la quitte. Chacun demande une capacité ; pendant qu'il court, il ne permet que celles
 * de `powers`. Ils ne comptent ni dans les défis des zones, ni dans ceux qui ouvrent les
 * boss. Pur : le temps est celui de la physique.
 */

export type SkyTrialId = "vol" | "figures" | "sauts";
export type SkyMedal = "or" | "argent" | "bronze";

export interface SkyTrialDef {
  id: SkyTrialId;
  name: string;
  nameEn: string;
  /** Sa rosace de départ, sur cette île */
  isle: SkyIsleId;
  u: number;
  v: number;
  /** Il faut l'avoir gagnée pour s'y mesurer */
  needs: "vol" | "super-saut";
  /** Les seules capacités permises tant qu'il court */
  powers: readonly AbilityId[];
  /** Un temps à battre (s), ou un nombre de figures à atteindre */
  counts: "time" | "figures";
  medals: Readonly<Record<SkyMedal, number>>;
  /** Au-delà (s) : terminé */
  limit: number;
}

export const SKY_TRIALS: readonly SkyTrialDef[] = [
  {
    id: "vol",
    name: "Le Grand Tour des Nuées",
    nameEn: "The Grand Cloud Tour",
    isle: "seuil",
    u: -58,
    v: 24,
    needs: "vol",
    powers: ["vol"],
    counts: "time",
    medals: { or: 40, argent: 50, bronze: 70 },
    limit: 150,
  },
  {
    id: "figures",
    name: "Le Ballet des Figures",
    nameEn: "The Trick Ballet",
    isle: "jardins",
    u: 0,
    v: 178,
    needs: "super-saut",
    powers: ["super-saut"],
    counts: "figures",
    medals: { or: 15, argent: 10, bronze: 5 },
    limit: 45,
  },
  {
    id: "sauts",
    name: "L'Escalier des Géants",
    nameEn: "The Giants' Stairway",
    isle: "source",
    u: -62,
    v: 11,
    needs: "super-saut",
    powers: ["super-saut"],
    counts: "time",
    medals: { or: 26, argent: 36, bronze: 60 },
    limit: 120,
  },
];

const TRIALS = new Map(SKY_TRIALS.map((one) => [one.id, one]));
export const skyTrial = (id: SkyTrialId) => TRIALS.get(id)!;

/** Les seuls pouvoirs permis pendant un défi des jardins (HubService les lit) */
export function skyTrialPowers(id: SkyTrialId): readonly AbilityId[] {
  return skyTrial(id).powers;
}

export const SKY_MEDALS: readonly { id: SkyMedal; coins: number }[] = [
  { id: "or", coins: 300 },
  { id: "argent", coins: 150 },
  { id: "bronze", coins: 80 },
];

/** Un résultat vaut-il cette médaille ? */
const reaches = (def: SkyTrialDef, medal: SkyMedal, score: number) =>
  def.counts === "time"
    ? score <= def.medals[medal]
    : score >= def.medals[medal];

export function skyMedal(
  id: SkyTrialId,
  score: number | null
): SkyMedal | null {
  const def = skyTrial(id);
  return score === null
    ? null
    : (SKY_MEDALS.find((one) => reaches(def, one.id, score))?.id ?? null);
}

/** Un résultat meilleur que l'ancien (null : le premier) */
export function skyBetter(
  id: SkyTrialId,
  score: number,
  best: number | null
): boolean {
  return (
    best === null ||
    (skyTrial(id).counts === "time" ? score < best : score > best)
  );
}

/** Les pièces d'un résultat : celles des médailles qu'on n'avait pas encore */
export function skyTrialCoins(
  id: SkyTrialId,
  score: number,
  best: number | null
): number {
  const def = skyTrial(id);
  let coins = 0;
  for (const medal of SKY_MEDALS) {
    if (
      reaches(def, medal.id, score) &&
      (best === null || !reaches(def, medal.id, best))
    ) {
      coins += medal.coins;
    }
  }
  return coins;
}

// ---- Les portes du vol ----

const GATE = "#ffd873";
const FINISH = "#ff9fc0";
export const SKY_RING_RADIUS = 30;
const SPOTS: readonly [x: number, y: number, h: number][] = [
  [14_520, 11_830, 520],
  [14_700, 11_880, 590],
  // (derrière le Belvédère, puis on plonge entre lui et les Grands Jardins)
  [14_930, 11_850, 650],
  [15_020, 12_000, 610],
  [14_900, 12_150, 530],
  [14_790, 12_400, 460],
  [14_900, 12_600, 420],
  [14_890, 12_780, 330],
  // (le tour du Théâtre par-dessous, sous la grande cascade, et l'on remonte par le Verger)
  [14_710, 12_860, 250],
  [14_430, 12_730, 215],
  [14_150, 12_590, 270],
  [13_990, 12_530, 380],
  [13_760, 12_500, 500],
  [13_660, 12_200, 580],
  // (le tour de l'Arbre-Couronne)
  [13_640, 11_890, 650],
  [13_800, 11_750, 660],
  [14_010, 11_860, 600],
  [14_170, 11_860, 530],
];

/** Les portes : x, y, hauteur, rayon, sens (degrés, atan2(dy, dx)), couleur */
export const SKY_TRIAL_RINGS: readonly JumpRing[] = SPOTS.map(
  ([x, y, h], k) => {
    const [x0, y0] = SPOTS[Math.max(0, k - 1)];
    const [x1, y1] = SPOTS[Math.min(SPOTS.length - 1, k + 1)];
    const way = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
    return [
      x,
      y,
      h,
      SKY_RING_RADIUS,
      way,
      k === SPOTS.length - 1 ? FINISH : GATE,
    ];
  }
);

/** Combien de portes ou de marches un défi compte (0 : aucune) */
export function skyTrialTotal(id: SkyTrialId): number {
  return id === "vol"
    ? SKY_TRIAL_RINGS.length
    : id === "sauts"
      ? SKY_STEPS.length
      : 0;
}

// ---- Un essai ----

export interface SkyTrialKart {
  x: number;
  y: number;
  h: number;
  prevX: number;
  prevY: number;
  prevH: number;
  airborne: boolean;
  speed: number;
  /** Les figures réussies depuis toujours (race/figure.ts) : ce compteur ne fait que monter */
  figures: number;
}

/** Sur la rosace, à l'arrêt, autant de pas : le défi s'arme */
export const PAD_RADIUS = 13;
const ARM_STEPS = 45;
const ARM_SPEED = 0.25;
const PAD_HIGH = 6;
/** Tombé des îles : perdu sous cette hauteur (px), au-dessus de la mer */
const LOST_BELOW = { vol: 130, figures: 380, sauts: 420 } as const;

export type SkyTrialEvent =
  "locked" | "armed" | "start" | "step" | "end" | "lost" | null;

const PADS = SKY_TRIALS.map((def) => ({
  def,
  at: skySpot(def.isle, def.u, def.v),
}));

export class SkyTrialRun {
  /** Le défi sur la rosace duquel on est arrêté, ou qui court (null : aucun) */
  def: SkyTrialDef | null = null;
  state: "idle" | "armed" | "running" = "idle";
  time = 0;
  /** Les portes passées, les marches montées, les figures réussies */
  done = 0;
  private still = 0;
  private from = 0;

  get running(): boolean {
    return this.state === "running";
  }

  /** Ce qu'il vaut, fini : son temps, ou ses figures */
  get score(): number {
    return this.def?.counts === "figures" ? this.done : this.time;
  }

  /** Un pas de physique, la hauteur du kart faite */
  step(
    kart: SkyTrialKart,
    dt: number,
    has: (id: AbilityId) => boolean
  ): SkyTrialEvent {
    if (this.state !== "running") {
      return this.wait(kart, has);
    }
    const def = this.def!;
    this.time += dt;
    if (kart.h < LOST_BELOW[def.id]) {
      this.stop();
      return "lost";
    }
    let event: SkyTrialEvent = null;
    if (def.id === "figures") {
      const done = kart.figures - this.from;
      event = done > this.done ? "step" : null;
      this.done = done;
      // (la dernière compte, commencée avant la fin : on attend qu'il se pose)
      if (
        this.time >= def.limit &&
        (!kart.airborne || this.time > def.limit + 3)
      ) {
        this.state = "idle";
        this.still = -Infinity;
        return "end";
      }
      return event;
    }
    if (def.id === "vol" ? this.through(kart) : this.upon(kart)) {
      this.done++;
      event = "step";
      if (this.done === skyTrialTotal(def.id)) {
        this.state = "idle";
        this.still = -Infinity;
        return "end";
      }
    }
    if (this.time > def.limit) {
      this.stop();
      return "lost";
    }
    return event;
  }

  stop() {
    this.state = "idle";
    this.def = null;
    this.done = 0;
    this.time = 0;
    this.still = 0;
  }

  private wait(
    kart: SkyTrialKart,
    has: (id: AbilityId) => boolean
  ): SkyTrialEvent {
    const pad = PADS.find(
      ({ at }) =>
        Math.abs(kart.h - at.h) < PAD_HIGH &&
        Math.hypot(kart.x - at.x, kart.y - at.y) < PAD_RADIUS
    );
    if (this.state === "armed") {
      if (pad?.def === this.def && !kart.airborne) {
        return null;
      }
      this.state = "running";
      this.time = 0;
      this.done = 0;
      this.from = kart.figures;
      return "start";
    }
    if (!pad) {
      this.still = 0;
      return null;
    }
    const idle = !kart.airborne && Math.abs(kart.speed) < ARM_SPEED;
    // (fini sur sa propre rosace : on en sort avant de recommencer)
    this.still = idle ? this.still + 1 : Math.min(0, this.still);
    if (this.still !== ARM_STEPS) {
      return null;
    }
    this.def = pad.def;
    this.time = 0;
    this.done = 0;
    if (!has(pad.def.needs)) {
      return "locked";
    }
    this.state = "armed";
    return "armed";
  }

  private through(kart: SkyTrialKart): boolean {
    return throughRing(
      SKY_TRIAL_RINGS[this.done],
      kart.prevX,
      kart.prevY,
      kart.prevH + RING_KART,
      kart.x,
      kart.y,
      kart.h + RING_KART
    );
  }

  private upon(kart: SkyTrialKart): boolean {
    return !kart.airborne && skyStepAt(kart.x, kart.y, kart.h) === this.done;
  }
}
