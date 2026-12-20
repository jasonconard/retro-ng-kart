import { ArenaHudState } from "../../../engine/arena/arena-hud";
import { ArenaGame } from "../../../engine/models/rules";
import { ARENA_GAMES } from "../../../menu/catalog";

/** A pill of the pause (« 2:14 restantes »), a rule of its reminder: an icon, a text */
export interface PauseChip {
  icon: string;
  text: string;
}

/**
 * What the pause shows (the Pencil mock-ups « Pause · en course » and « 9 · Pause en
 * arène »): an eyebrow (« ARÈNE EN PAUSE · BATAILLE »), the place's name, its pills,
 * an arena's reminder of its rules, the note under the buttons
 */
export interface PauseInfo {
  eyebrow: string;
  title: string;
  chips: PauseChip[];
  recap: { title: string; rules: PauseChip[] } | null;
  note: string | null;
}

/**
 * Each arena game's three rules, as the game plays them (engine/arena/*.ts,
 * hub/race/hub-battle.ts for the battle; the catalog's texts, menu/catalog.ts)
 */
export const ARENA_RECAPS: Record<ArenaGame, PauseChip[]> = {
  battle: [
    { icon: "heart", text: "Chaque objet reçu coûte un cœur" },
    { icon: "skull", text: "À 0 cœur, K.O. : la partie est finie pour toi" },
    {
      icon: "crown",
      text: "Le dernier en lice gagne, sinon le plus de cœurs",
    },
  ],
  survival: [
    { icon: "flame", text: "Touché par une météorite : éliminé" },
    {
      icon: "target",
      text: "La zone sûre rétrécit, dehors les météorites te visent",
    },
    {
      icon: "crown",
      text: "Le dernier en vie gagne, ou les survivants au chrono",
    },
  ],
  bomb: [
    { icon: "bomb", text: "Gardée 10 s d'affilée, elle explose : fini" },
    { icon: "zap", text: "Percute un kart pour lui passer la bombe" },
    { icon: "timer", text: "Le moins de temps avec la bombe gagne" },
  ],
  virus: [
    {
      icon: "biohazard",
      text: "Touché par un contaminé, tu deviens des leurs",
    },
    {
      icon: "flask-conical",
      text: "Sa potion laisse une flaque verte : rouler dedans contamine",
    },
    {
      icon: "carrot",
      text: "Sain, tes boîtes donnent un boost : reste sain jusqu'au chrono",
    },
  ],
  zone: [
    { icon: "target", text: "Une zone apparaît, le premier dedans marque" },
    { icon: "trophy", text: "5 points pour gagner" },
    { icon: "timer", text: "Au chrono, le plus de points gagne" },
  ],
  flag: [
    {
      icon: "flag",
      text: "Ramène le drapeau rouge à ta base, le tien à sa place",
    },
    { icon: "zap", text: "Touché ou percuté par un rouge : tu le lâches" },
    { icon: "trophy", text: "3 prises pour gagner, sinon le plus de prises" },
  ],
  paint: [
    { icon: "paint-roller", text: "Ton kart et tes objets peignent le sol" },
    {
      icon: "zap",
      text: "Plus vite sur ta couleur, ralenti sur celle des rouges",
    },
    { icon: "trophy", text: "Au chrono, la plus grande surface gagne" },
  ],
};

/** The game's name, as the catalog has it (« Bataille ») */
export function arenaGameName(game: ArenaGame): string {
  return ARENA_GAMES.find((info) => info.id === game)?.name ?? "Bataille";
}

/** « 2:14 » */
function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** What counts in the game, as pills (its HUD's state: nothing computed apart) */
function arenaChips(state: ArenaHudState | null): PauseChip[] {
  switch (state?.game) {
    case "battle":
      return [
        { icon: "users", text: `${state.left} en lice` },
        { icon: "heart", text: plural(state.hearts, "cœur") },
      ];
    case "survival":
      return [
        { icon: "users", text: `${state.left} en lice` },
        {
          icon: "target",
          text: state.outside ? "Hors de la zone !" : "Dans la zone",
        },
      ];
    case "bomb": {
      const mine = state.times.find((kart) => kart.isPlayer)?.ms ?? 0;
      const holder = state.holder;
      return [
        {
          icon: "bomb",
          text: holder
            ? holder.isPlayer
              ? "Tu as la bombe !"
              : `Bombe : ${holder.name.split(" ")[0]}`
            : "Bombe pas encore donnée",
        },
        {
          icon: "timer",
          text: `${(mine / 1000).toFixed(1).replace(".", ",")} s avec`,
        },
      ];
    }
    case "virus":
      return [
        {
          icon: "users",
          text: `${state.healthy} sain${state.healthy > 1 ? "s" : ""} sur ${state.total}`,
        },
        {
          icon: "biohazard",
          text: state.infected ? "Contaminé" : "Tu es sain",
        },
      ];
    case "zone": {
      const rank = state.scores.findIndex((kart) => kart.isPlayer);
      const mine = state.scores[rank]?.points ?? 0;
      return [
        {
          icon: "target",
          text: `${plural(mine, "point")} sur ${state.target}`,
        },
        { icon: "trophy", text: `${rank + 1 === 1 ? "1er" : `${rank + 1}e`}` },
      ];
    }
    case "flag":
      return [
        {
          icon: "flag",
          text: `Bleus ${state.scores[0]} – ${state.scores[1]} Rouges`,
        },
        ...(state.carrying
          ? [{ icon: "flag", text: "Tu portes le drapeau" }]
          : []),
      ];
    case "paint":
      return [
        {
          icon: "paint-roller",
          text: `Bleus ${state.shares[0]} % – ${state.shares[1]} % Rouges`,
        },
        { icon: "brush", text: `Tu as peint ${state.mine} % de l'arène` },
      ];
    default:
      return [];
  }
}

/** Giving up an arena's game: what it does (`together`: an online party's game) */
const ARENA_GIVE_UP = {
  island:
    "Abandonner : le dôme se retire, tu reprends l'île sur place. La partie ne compte pas.",
  apart: "Abandonner : tu reviens sur l'île. La partie ne compte pas.",
  host: "Abandonner : la partie d'arène s'arrête pour tout le monde.",
  guest:
    "Abandonner : tu reprends l'île sur place, la partie d'arène continue pour les autres.",
};

/**
 * An arena's pause: its game, its arena, the time left and what counts, the reminder
 * of its rules; `island`: played on the island (its dome goes away on giving up);
 * `together`: an online party's game, the host's or a guest's (giving up: over for
 * all, or for this player only)
 */
export function arenaPauseInfo(
  game: ArenaGame,
  arena: string,
  state: ArenaHudState | null,
  timeLeft: number | null,
  island: boolean,
  together: "none" | "host" | "guest" = "none"
): PauseInfo {
  const name = arenaGameName(game);
  const chips = arenaChips(state);
  const where = island ? "island" : "apart";
  if (timeLeft !== null && timeLeft > 0) {
    chips.unshift({ icon: "timer", text: `${clock(timeLeft)} restantes` });
  }
  return {
    eyebrow: `Arène en pause · ${name}`,
    title: arena,
    chips,
    recap: { title: `Rappel · ${name}`, rules: ARENA_RECAPS[game] },
    note: ARENA_GIVE_UP[together === "none" ? where : together],
  };
}

/** A race's pause: its circuit, its lap, the player's place, its time */
export function racePauseInfo(race: {
  name: string;
  lap: number;
  laps: number;
  position: number;
  count: number;
  /** The race's time (s), null: not shown */
  time: number | null;
  note: string | null;
}): PauseInfo {
  const chips: PauseChip[] = [
    { icon: "flag", text: `Tour ${race.lap}/${race.laps}` },
  ];
  if (race.count > 1) {
    chips.push({
      icon: "trophy",
      text: `${race.position === 1 ? "1er" : `${race.position}e`} sur ${race.count}`,
    });
  }
  if (race.time !== null) {
    chips.push({ icon: "timer", text: raceTime(race.time) });
  }
  return {
    eyebrow: "Course en pause",
    title: race.name,
    chips,
    recap: null,
    note: race.note,
  };
}

/** « 1:42.6 » (s) */
function raceTime(seconds: number): string {
  const tenths = Math.max(0, Math.floor(seconds * 10));
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")}.${tenths % 10}`;
}
