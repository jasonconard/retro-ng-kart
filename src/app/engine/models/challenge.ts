/**
 * A challenge: a race with its own setup and 3 stars to win. Each star asks for one
 * criterion more, on top of the previous ones (2 stars: the 1st and 2nd criteria).
 * Finishing the laps is always asked.
 */
export type Criterion =
  /** Finish the laps */
  | { kind: "finish" }
  /** Finish in less than `max` ms */
  | { kind: "time"; max: number }
  /** Finish at most at this position */
  | { kind: "position"; max: number }
  /** Fall into the water at most `max` times */
  | { kind: "falls"; max: number }
  /** Hit a wall at most `max` times */
  | { kind: "walls"; max: number }
  /** Release at least `min` drift boosts (blue or red sparks) */
  | { kind: "miniTurbos"; min: number }
  /** Pick up at least `min` coins */
  | { kind: "coins"; min: number }
  /** Drive through at least `min` gates */
  | { kind: "gates"; min: number };

/** What the player did during the challenge */
export interface ChallengeStats {
  /** Race time (ms), at the end: the finish time */
  time: number;
  finished: boolean;
  position: number;
  falls: number;
  walls: number;
  miniTurbos: number;
  coins: number;
  gates: number;
}

/** [x, y, width, height] in map pixels */
export type Rect = [number, number, number, number];

/** A gate to drive through: its middle, the way to cross it (degrees), its half width */
export interface ChallengeGate {
  x: number;
  y: number;
  /** The karts head to (sin, cos) of it: 0 goes down the map, 90 to the right */
  direction: number;
  halfWidth: number;
}

/**
 * A part of the circuit closed off: the challenge is played there, alone, without laps.
 * It ends with the last gate, the last coin, or the time limit.
 */
export interface ChallengeZone {
  start: { x: number; y: number; direction: number };
  /** Walls added to close the paths out of the zone */
  closures: Rect[];
  /** Time limit (ms): with gates left, the challenge is failed; else it ends there */
  limit: number;
}

export interface ChallengeRules {
  id: string;
  /** Criteria of the 1st, 2nd and 3rd stars */
  stars: [Criterion, Criterion, Criterion];
  /** Coins to pick up (map pixels) */
  coins?: { x: number; y: number }[];
  /** Numbered gates, to drive through in their order */
  gates?: ChallengeGate[];
  zone?: ChallengeZone;
}

/** The two ends of a gate (map pixels), across its direction */
export function gateEnds(gate: ChallengeGate) {
  const angle = (gate.direction * Math.PI) / 180;
  // Across (sin, cos): (-cos, sin)
  const dx = -Math.cos(angle) * gate.halfWidth;
  const dy = Math.sin(angle) * gate.halfWidth;
  return {
    a: { x: gate.x - dx, y: gate.y - dy },
    b: { x: gate.x + dx, y: gate.y + dy },
  };
}

export function emptyStats(): ChallengeStats {
  return {
    time: 0,
    finished: false,
    position: 1,
    falls: 0,
    walls: 0,
    miniTurbos: 0,
    coins: 0,
    gates: 0,
  };
}

/** The criterion is met by the stats of a finished race */
export function isMet(criterion: Criterion, stats: ChallengeStats): boolean {
  switch (criterion.kind) {
    case "finish":
      return stats.finished;
    case "time":
      return stats.finished && stats.time <= criterion.max;
    case "position":
      return stats.finished && stats.position <= criterion.max;
    case "falls":
      return stats.falls <= criterion.max;
    case "walls":
      return stats.walls <= criterion.max;
    case "miniTurbos":
      return stats.miniTurbos >= criterion.min;
    case "coins":
      return stats.coins >= criterion.min;
    case "gates":
      return stats.gates >= criterion.min;
  }
}

/** Can no longer be met, whatever happens next (the race can stop at once) */
export function isLost(criterion: Criterion, stats: ChallengeStats): boolean {
  switch (criterion.kind) {
    case "time":
      return stats.time > criterion.max;
    case "falls":
      return stats.falls > criterion.max;
    case "walls":
      return stats.walls > criterion.max;
    default:
      return false;
  }
}

/** Stars won (0 to 3): the laps finished, then each criterion in turn */
export function starsWon(rules: ChallengeRules, stats: ChallengeStats): number {
  if (!stats.finished) {
    return 0;
  }
  let stars = 0;
  for (const criterion of rules.stars) {
    if (!isMet(criterion, stats)) {
      break;
    }
    stars++;
  }
  return stars;
}

/** The first star can't be won anymore: the challenge is failed */
export function isFailed(
  rules: ChallengeRules,
  stats: ChallengeStats
): boolean {
  return isLost(rules.stars[0], stats);
}

function formatTime(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** "Moins de 1:05", "Aucune chute"... */
export function criterionLabel(
  criterion: Criterion,
  rules?: Pick<ChallengeRules, "gates">
): string {
  switch (criterion.kind) {
    case "finish":
      return rules?.gates?.length
        ? `Passer les ${rules.gates.length} portes`
        : "Finir la course";
    case "time":
      return `En moins de ${formatTime(criterion.max)}`;
    case "position":
      return criterion.max === 1
        ? "Gagner"
        : `Finir ${criterion.max}ᵉ ou mieux`;
    case "falls":
      return criterion.max === 0
        ? "Sans tomber à l'eau"
        : `${criterion.max} chute${criterion.max > 1 ? "s" : ""} au plus`;
    case "walls":
      return criterion.max === 0
        ? "Sans toucher un mur"
        : `${criterion.max} mur${criterion.max > 1 ? "s" : ""} touché au plus`;
    case "miniTurbos":
      return `${criterion.min} mini-turbos`;
    case "coins":
      return `${criterion.min} pièces`;
    case "gates":
      return `${criterion.min} portes dans l'ordre`;
  }
}

/** Live progress of a criterion for the HUD: "12 / 30", "0 chute"... */
export function criterionProgress(
  criterion: Criterion,
  stats: ChallengeStats
): string {
  switch (criterion.kind) {
    case "miniTurbos":
      return `${stats.miniTurbos} / ${criterion.min}`;
    case "coins":
      return `${stats.coins} / ${criterion.min}`;
    case "gates":
      return `${stats.gates} / ${criterion.min}`;
    case "falls":
      return `${stats.falls} / ${criterion.max}`;
    case "walls":
      return `${stats.walls} / ${criterion.max}`;
    case "time":
      return formatTime(criterion.max);
    case "position":
      return `${stats.position}ᵉ`;
    default:
      return "";
  }
}
