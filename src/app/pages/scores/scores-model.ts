import { RaceResult, Standing } from "../../engine/models/raceResult";
import { ArenaGame } from "../../engine/models/rules";
import { pilotLook, portraitUrl } from "../../engine/kart3d/kart3d-looks";
import { RaceRecords } from "../../engine/hub/race/race-rewards";

/**
 * The scores' screen (design « 10 · Scores », planche « apparition »): its data and
 * its appearance in four steps.
 * 1. The camera alone (0-1.2 s): the HUD gone, the cinema bars in.
 * 2. The title (1.2-1.8 s): « VICTOIRE ! » drops with a bounce (a place: « 5e / 8 »
 *    faded in), then the summary.
 * 3. The standings (1.8-2.6 s): the panel slides in, its lines one by one (60 ms),
 *    the player's lit last, then the best lap.
 * 4. The rewards (2.6-4 s): the coins counted up, the record's stamp; the buttons on
 *    at the end. A / Enter / a touch during it: straight to the end (all shown);
 *    « Continuer » takes A only CONTINUE_GUARD after step 4 began (A hammered at the
 *    finish line does not leave the scores by mistake).
 */
export const TITLE_AT = 1200;
export const ROWS_AT = 1800;
export const REWARDS_AT = 2600;
export const SHOW_END = 4000;
/** Each line of the standings after the one before (ms) */
export const ROW_STEP = 60;
/** « Continuer » taken this long after step 4 began (ms) */
export const CONTINUE_GUARD = 400;

/** The step at `ms`: 1 the camera alone … 4 the rewards, 5 all shown */
export function scoresStep(ms: number): 1 | 2 | 3 | 4 | 5 {
  if (ms >= SHOW_END) {
    return 5;
  }
  if (ms >= REWARDS_AT) {
    return 4;
  }
  if (ms >= ROWS_AT) {
    return 3;
  }
  return ms >= TITLE_AT ? 2 : 1;
}

/**
 * The show's clock: `ms` since it began, a skip taking it to the end at once; the
 * time from which « Continuer » is taken
 */
export class ScoresClock {
  private skippedAt = -1;
  private readonly start: number;

  constructor(now: number) {
    this.start = now;
  }

  elapsed(now: number): number {
    return this.skippedAt >= 0 ? SHOW_END : now - this.start;
  }

  get skipped(): boolean {
    return this.skippedAt >= 0;
  }

  /** Straight to the end (all shown); false: already there */
  skip(now: number): boolean {
    if (this.skipped || now - this.start >= SHOW_END) {
      return false;
    }
    this.skippedAt = now;
    return true;
  }

  /** « Continuer » taken now */
  canContinue(now: number): boolean {
    if (this.skippedAt >= 0) {
      return now - this.skippedAt >= CONTINUE_GUARD;
    }
    return now - this.start >= REWARDS_AT + CONTINUE_GUARD;
  }
}

/** The coins shown `ms` into the show: counted from 0 during step 4 */
export function coinsShown(ms: number, coins: number): number {
  if (ms >= SHOW_END) {
    return coins;
  }
  if (ms < REWARDS_AT) {
    return 0;
  }
  // (counted in the step's first 1.1 s, the stamp after)
  return Math.min(
    coins,
    Math.floor((coins * (ms - REWARDS_AT)) / (SHOW_END - REWARDS_AT - 300))
  );
}

export type Podium = "gold" | "silver" | "bronze" | null;

/** A line of the standings */
export interface ScoresRow {
  position: number;
  name: string;
  isPlayer: boolean;
  /** The pilot's colour (its stroke, its portrait's ring) */
  color: string;
  portrait: string;
  /** « 2:31.84 », « en course » */
  time: string;
  /** « +1.92 » from the first, « — » the first, "" still racing */
  gap: string;
  podium: Podium;
  /** Its entrance's delay in step 3 (ms; the player's last) */
  delay: number;
}

/** A time in ms as m:ss.cc */
export function formatTime(ms: number): string {
  const cs = Math.floor(ms / 10);
  return (
    Math.floor(cs / 6000) +
    ":" +
    String(Math.floor(cs / 100) % 60).padStart(2, "0") +
    "." +
    String(cs % 100).padStart(2, "0")
  );
}

/** A gap in ms as « 1.92 » (s, two decimals) */
function seconds(ms: number): string {
  return (Math.floor(ms / 10) / 100).toFixed(2);
}

/** The same in French (« 1,92 ») */
function secondsFr(ms: number): string {
  return seconds(ms).replace(".", ",");
}

const PODIUM: Podium[] = ["gold", "silver", "bronze"];

/** The standings' lines (the player's « (toi) ») */
export function scoresRows(result: RaceResult): ScoresRow[] {
  const first = result.standings[0]?.time ?? null;
  const count = result.standings.length;
  let order = 0;
  return result.standings.map((standing, i) => {
    const look = pilotLook(standing.driverId);
    const time = standing.time;
    let gap = "";
    if (time !== null) {
      gap = i === 0 || first === null ? "—" : "+" + seconds(time - first);
    }
    return {
      position: standing.position,
      name: standing.isPlayer ? `${standing.name} (toi)` : standing.name,
      isPlayer: standing.isPlayer,
      color: look.color,
      portrait: portraitUrl(standing.driverId),
      time: time === null ? "en course" : formatTime(time),
      gap,
      podium: PODIUM[i] ?? null,
      delay: standing.isPlayer ? (count - 1) * ROW_STEP : ROW_STEP * order++,
    };
  });
}

/** The screen's heading: its eyebrow, its title (a win) or its place, its summary */
export interface ScoresHeading {
  victory: boolean;
  /** « 1ER · CIRCUIT DU PHARE · 3 TOURS » */
  eyebrow: string;
  /** « 5e », « 2e » */
  rank: string;
  /** « / 8 » */
  total: string;
  /** « 2:31.84 · 1,92 s d'avance », « Bien joué · à 3,38 s du podium » */
  summary: string;
  /**
   * A team game (Drapeau, Peinture): its score as the title, won or lost (a kart's
   * place in the standings says nothing of who won)
   */
  teamScore?: boolean;
  /** The title in portrait, its figure big, its word small (Peinture: « 54 % » « Bleus ») */
  compact?: [string, string];
}

export function scoresHeading(
  result: RaceResult,
  course: string,
  laps: number
): ScoresHeading {
  const position = result.position;
  const victory = position === 1;
  const where = `${course} · ${laps} tour${laps > 1 ? "s" : ""}`.toUpperCase();
  const standings = result.standings;
  let summary: string;
  if (victory) {
    const second = standings[1]?.time ?? null;
    summary =
      second === null
        ? formatTime(result.raceTime)
        : `${formatTime(result.raceTime)} · ${secondsFr(second - result.raceTime)} s d'avance`;
  } else if (position <= 3) {
    const first = standings[0]?.time ?? null;
    summary =
      first === null
        ? "Sur le podium !"
        : `Sur le podium · à ${secondsFr(result.raceTime - first)} s de la victoire`;
  } else {
    const third = standings[2]?.time ?? null;
    summary =
      third === null
        ? "Bien joué !"
        : `Bien joué · à ${secondsFr(result.raceTime - third)} s du podium`;
  }
  return {
    victory,
    eyebrow: victory ? `1ER · ${where}` : where,
    rank: `${position}e`,
    total: `/ ${standings.length}`,
    summary,
  };
}

/** The best lap's line: its time, its record (a new one: the badge, the gain) */
export interface ScoresLap {
  time: string;
  newRecord: boolean;
  /** « −0.69 » (a new record), « record 0:49.62 · +1.46 », "" (none to compare) */
  note: string;
}

export function scoresLap(
  bestLap: number | null,
  records: RaceRecords | null
): ScoresLap | null {
  if (bestLap === null) {
    return null;
  }
  const previous = records?.lapPrevious;
  if (records?.newLap) {
    return {
      time: formatTime(bestLap),
      newRecord: true,
      note: previous === undefined ? "" : "−" + seconds(previous - bestLap),
    };
  }
  return {
    time: formatTime(bestLap),
    newRecord: false,
    note:
      previous === undefined
        ? ""
        : `record ${formatTime(previous)} · +${seconds(bestLap - previous)}`,
  };
}

/** A reward's card: coins, a record, the next tier */
export interface ScoresReward {
  kind: "coins" | "record" | "tier";
  label: string;
  value: string;
  icon: string;
}

/** What the race gave: the coins (counted up), the race's record, the next tier */
export function scoresRewards(
  coins: number,
  records: RaceRecords | null,
  next: { place: number; coins: number } | null
): ScoresReward[] {
  // (aucune pièce à gagner sur sa propre piste, ni aux courses hors de l'île)
  const rewards: ScoresReward[] =
    coins > 0
      ? [{ kind: "coins", label: "Pièces", value: `+${coins}`, icon: "coins" }]
      : [];
  if (records?.newRace) {
    rewards.push({
      kind: "record",
      label: "Record",
      value: formatTime(records.race),
      icon: "medal",
    });
  }
  if (next) {
    rewards.push({
      kind: "tier",
      label: "Prochain palier",
      value:
        next.place === 1
          ? `1er · +${next.coins}`
          : `Top ${next.place} · +${next.coins}`,
      icon: "target",
    });
  }
  return rewards;
}

// ---- An arena's game (« 13 · Arènes », section 10: the scores of the six games) ----

/** A time of the game (ms) as m:ss */
function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Seconds with a decimal comma: « 4,1 » */
function tenths(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(1).replace(".", ",");
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** The arena games' names (menu/catalog.ts) */
const GAME_NAMES: Record<ArenaGame, string> = {
  battle: "Bataille",
  survival: "Survie",
  bomb: "Bombe",
  virus: "Épidémie",
  zone: "Zone",
  flag: "Drapeau",
  paint: "Peinture",
  destruction: "Destruction",
};
const TEAMS = ["Bleus", "Rouges"];

/** The stat put forward under the standings: its icon, what it counts */
const STATS: Record<ArenaGame, { icon: string; label: string }> = {
  battle: { icon: "swords", label: "Coups donnés" },
  survival: { icon: "flame", label: "Météorites esquivées" },
  bomb: { icon: "zap", label: "Bombes passées" },
  virus: { icon: "shield", label: "Contacts esquivés" },
  zone: { icon: "target", label: "Zones prises" },
  flag: { icon: "flag", label: "Drapeaux rendus" },
  paint: { icon: "paint-roller", label: "Peinture posée" },
  destruction: { icon: "rotate-ccw", label: "Tête-à-queue provoqués" },
};
/** A stat's unit after its value (the Peinture's m²) */
const STAT_UNITS: Partial<Record<ArenaGame, string>> = { paint: " m²" };

/** An arena's line: its second cell coloured by a team (the flag) */
export interface ArenaScoresRow extends ScoresRow {
  team: "blue" | "red" | null;
}

/** An arena's scores: its heading, its standings, its panel's info, its stat */
export interface ArenaScores {
  heading: ScoresHeading & { title: string };
  rows: ArenaScoresRow[];
  info: string;
  /** `stamp`: a badge beside it (the Peinture: « Meilleur peintre ») */
  stat: { icon: string; label: string; value: string; stamp?: string } | null;
}

/** The game's two cells for a kart (its standing; `first`: the winner's) */
function arenaCells(
  game: ArenaGame,
  standing: Standing,
  first: Standing,
  duration: number,
  end: number
): { main: string; side: string; team: "blue" | "red" | null } {
  const facts = standing.facts ?? {};
  const top = first.facts ?? {};
  const isFirst = standing === first;
  switch (game) {
    case "survival": {
      const held = facts.outAt ?? (duration || end);
      const best = top.outAt ?? (duration || end);
      return {
        main: clock(held),
        side: isFirst || held >= best ? "—" : `−${clock(best - held)}`,
        team: null,
      };
    }
    case "bomb": {
      const held = facts.heldMs ?? 0;
      if (facts.exploded) {
        return {
          main: "BOUM !",
          side: `${Math.round(held / 1000)} s`,
          team: null,
        };
      }
      return {
        main: `${tenths(held)} s`,
        side: isFirst ? "—" : `+${tenths(held - (top.heldMs ?? 0))}`,
        team: null,
      };
    }
    case "virus": {
      const healthy = facts.infectedAt === undefined;
      let main = "Sain";
      if (facts.patientZero) {
        main = "Patient zéro";
      } else if (!healthy) {
        main = `${facts.byPotion ? "Potion" : "Contaminé"} ${clock(facts.infectedAt ?? 0)}`;
      }
      return {
        main,
        side: healthy ? "—" : String(facts.infections ?? 0),
        team: null,
      };
    }
    case "zone": {
      const points = facts.points ?? 0;
      const best = top.points ?? 0;
      return {
        main: String(points),
        side: isFirst || points >= best ? "—" : `−${best - points}`,
        team: null,
      };
    }
    case "flag": {
      const captures = facts.captures ?? 0;
      const team = facts.team === 1 ? 1 : 0;
      return {
        main: captures > 0 ? plural(captures, "prise") : "0",
        side: TEAMS[team],
        team: team === 1 ? "red" : "blue",
      };
    }
    case "destruction": {
      return {
        main: plural(facts.points ?? 0, "point"),
        side: plural(facts.rounds ?? 0, "manche"),
        team: null,
      };
    }
    case "paint": {
      const team = facts.team === 1 ? 1 : 0;
      return {
        main: `${facts.share ?? 0} % de son équipe`,
        side: TEAMS[team],
        team: team === 1 ? "red" : "blue",
      };
    }
    default: {
      return {
        main:
          facts.outAt === undefined
            ? plural(standing.hearts ?? 0, "cœur")
            : `K.O. ${clock(facts.outAt)}`,
        side: `${facts.kos ?? 0} K.O.`,
        team: null,
      };
    }
  }
}

/** The heading of an arena's game: won or not, its title, its summary */
function arenaHeading(
  result: RaceResult,
  game: ArenaGame,
  arena: string
): ScoresHeading & { title: string } {
  const standings = result.standings;
  const me = standings.find((standing) => standing.isPlayer) ?? standings[0];
  const facts = me?.facts ?? {};
  const battle = result.battle;
  const duration = battle?.duration ?? 0;
  const position = result.position;
  const name = GAME_NAMES[game];
  let victory = position === 1;
  let title = "VICTOIRE !";
  let lead = victory ? "1ER" : `${position}E`;
  let summary = "";
  let compact: [string, string] | undefined;
  switch (game) {
    case "survival": {
      victory = facts.outAt === undefined;
      lead = victory ? "SURVIVANT" : `${position}E`;
      title = "SURVIVANT !";
      summary = victory
        ? battle?.timeUp
          ? "Tenu jusqu'au bout du chrono"
          : "Dernier en vie"
        : duration > 0
          ? `Touché à ${clock(duration - (facts.outAt ?? 0))} de la fin`
          : `Touché à ${clock(facts.outAt ?? 0)}`;
      break;
    }
    case "bomb": {
      const held = `${tenths(facts.heldMs ?? 0)} s avec la bombe`;
      summary = facts.exploded
        ? "Elle a sauté sur toi"
        : victory
          ? `${held}, le moins de tous`
          : held;
      break;
    }
    case "virus": {
      victory = facts.infectedAt === undefined;
      const healthy = standings.filter(
        (standing) => standing.facts?.infectedAt === undefined
      ).length;
      lead = victory ? "SAIN" : "CONTAMINÉ";
      title = "SAIN JUSQU'AU BOUT !";
      summary =
        healthy === 0
          ? "Tout le monde est contaminé"
          : victory
            ? `${plural(healthy, "sain")} sur ${standings.length} au bout du chrono`
            : `${facts.byPotion ? "Contaminé par une potion" : "Contaminé"} à ${clock(facts.infectedAt ?? 0)} · ${plural(healthy, "sain")} au bout`;
      // (the potions' work: the karts contaminated by a puddle)
      const potions = standings.filter(
        (standing) => standing.facts?.byPotion
      ).length;
      if (potions > 0) {
        summary += ` · ${potions} à la potion`;
      }
      break;
    }
    case "zone": {
      const points = plural(facts.points ?? 0, "point");
      const leader = standings[0];
      const target = 5;
      summary =
        victory || !leader
          ? points
          : (leader.facts?.points ?? 0) >= target
            ? `${points} · ${leader.name} a marqué le ${target}e`
            : `${points} · ${leader.name} en tête`;
      break;
    }
    case "flag": {
      const [blues, reds] = battle?.teams ?? [0, 0];
      const mine = facts.team === 1 ? 1 : 0;
      const winner = blues === reds ? -1 : blues > reds ? 0 : 1;
      victory = winner === mine;
      if (winner < 0) {
        lead = "ÉGALITÉ";
        title = `ÉGALITÉ ${blues} – ${reds}`;
      } else {
        lead = `VICTOIRE DES ${TEAMS[winner].toUpperCase()}`;
        title = `${TEAMS[winner].toUpperCase()} ${Math.max(blues, reds)} – ${Math.min(blues, reds)}`;
      }
      const captures = facts.captures ?? 0;
      summary =
        captures > 0
          ? `Tu as ramené ${captures} drapeau${captures > 1 ? "x" : ""}`
          : "Aucun drapeau ramené";
      break;
    }
    case "destruction": {
      const wrecks = facts.wrecks ?? 0;
      summary = `${plural(facts.points ?? 0, "point")} · ${plural(facts.rounds ?? 0, "manche")} · ${plural(wrecks, "épave")}`;
      break;
    }
    case "paint": {
      const [blues, reds] = battle?.teams ?? [0, 0];
      const mine = facts.team === 1 ? 1 : 0;
      const winner = blues === reds ? -1 : blues > reds ? 0 : 1;
      victory = winner === mine;
      if (winner < 0) {
        lead = "ÉGALITÉ";
        title = `ÉGALITÉ ${blues} % – ${reds} %`;
      } else {
        lead = `VICTOIRE DES ${TEAMS[winner].toUpperCase()}`;
        title = `${TEAMS[winner].toUpperCase()} ${Math.max(blues, reds)} % – ${Math.min(blues, reds)} %`;
      }
      compact =
        winner < 0
          ? [`${blues} %`, "Égalité"]
          : [`${Math.max(blues, reds)} %`, TEAMS[winner]];
      summary = `Tu as peint ${facts.share ?? 0} % de la surface de ton équipe`;
      break;
    }
    default: {
      const kos = `${plural(facts.kos ?? 0, "K.O.").replace("K.O.s", "K.O.")} donné${(facts.kos ?? 0) > 1 ? "s" : ""}`;
      if (facts.outAt !== undefined) {
        summary = `K.O. à ${clock(facts.outAt)} · ${kos}`;
      } else if (victory && !battle?.timeUp) {
        summary = `Dernier en lice · ${kos}`;
      } else {
        summary = `${plural(me?.hearts ?? 0, "cœur")} au chrono · ${kos}`;
      }
    }
  }
  return {
    victory,
    title,
    eyebrow: `${lead} · ${arena} · ${name}`.toUpperCase(),
    rank: `${position}e`,
    total: `/ ${standings.length}`,
    summary,
    teamScore: game === "flag" || game === "paint" ? true : undefined,
    compact,
  };
}

/** The scores of an arena's game (result.battle): null for a race */
export function arenaScores(
  result: RaceResult,
  arena: string
): ArenaScores | null {
  const battle = result.battle;
  if (!battle) {
    return null;
  }
  const game = battle.game ?? "battle";
  const standings = result.standings;
  const first = standings[0];
  const count = standings.length;
  const duration = battle.duration ?? 0;
  let order = 0;
  const rows = standings.map((standing, i) => {
    const look = pilotLook(standing.driverId);
    const cells = arenaCells(game, standing, first, duration, result.raceTime);
    return {
      position: standing.position,
      name: standing.isPlayer ? `${standing.name} (toi)` : standing.name,
      isPlayer: standing.isPlayer,
      color: look.color,
      portrait: portraitUrl(standing.driverId),
      time: cells.main,
      gap: cells.side,
      podium: PODIUM[i] ?? null,
      delay: standing.isPlayer ? (count - 1) * ROW_STEP : ROW_STEP * order++,
      team: cells.team,
    };
  });
  const minutes = Math.round(duration / 60_000);
  let info = `${GAME_NAMES[game]} · ${count} pilotes`;
  if ((game === "survival" || game === "virus") && minutes > 0) {
    info = `${GAME_NAMES[game]} · ${minutes} min`;
  } else
    switch (game) {
      case "destruction": {
        info = "Destruction · 3 manches";

        break;
      }
      case "zone": {
        info = "Zone · premier à 5";

        break;
      }
      case "flag":
      case "paint": {
        const blues = standings.filter((s) => s.facts?.team !== 1).length;
        info = `${GAME_NAMES[game]} · ${blues} contre ${count - blues}`;

        break;
      }
      // No default
    }
  // (the Peinture: the player laid the most paint of all, a badge)
  const mine = standings.find((s) => s.isPlayer)?.facts?.painted ?? 0;
  const bestPainter =
    game === "paint" &&
    mine > 0 &&
    standings.every((s) => s.isPlayer || (s.facts?.painted ?? 0) < mine);
  return {
    heading: arenaHeading(result, game, arena),
    rows,
    info,
    stat:
      battle.stat === undefined
        ? null
        : {
            ...STATS[game],
            value: `${battle.stat}${STAT_UNITS[game] ?? ""}`,
            ...(bestPainter ? { stamp: "MEILLEUR PEINTRE" } : {}),
          },
  };
}
