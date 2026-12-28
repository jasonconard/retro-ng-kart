import { ArenaHudState } from "../../../engine/arena/arena-hud";
import { ArenaGame } from "../../../engine/models/rules";
import { ARENA_GAMES } from "../../../menu/catalog";
import {
  HudKey,
  HudParams,
  HudSaid,
  hudFr,
  ordKey,
} from "../../../shared/i18n/areas/hud-text";

/**
 * A text of the pause: in French (`text`), and how to say it in the player's language
 * (`said`, none: the text as it is, a name). `game`: the {game} value, the arena
 * game's name in the player's language
 */
export interface PauseText {
  text: string;
  said?: HudSaid & { game?: ArenaGame };
}

/** A pill of the pause (« 2:14 restantes »), a rule of its reminder: an icon, a text */
export interface PauseChip extends PauseText {
  icon: string;
}

/**
 * What the pause shows (the Pencil mock-ups « Pause · en course » and « 9 · Pause en
 * arène »): an eyebrow (« ARÈNE EN PAUSE · BATAILLE »), the place's name, its pills,
 * an arena's reminder of its rules, the note under the buttons (their French texts;
 * `*Said`: how to say them in the player's language, race-pause.component.ts)
 */
export interface PauseInfo {
  eyebrow: string;
  eyebrowSaid?: PauseText["said"];
  title: string;
  chips: PauseChip[];
  recap: {
    title: string;
    titleSaid?: PauseText["said"];
    rules: PauseChip[];
  } | null;
  note: string | null;
  noteSaid?: PauseText["said"];
}

/** A text of the « hud » part: its French text, its key and values */
function say(
  key: HudKey,
  params?: HudParams,
  game?: ArenaGame
): Required<PauseText> {
  return {
    text: hudFr(key, game ? { ...params, game: arenaGameName(game) } : params),
    said: { key, params, ...(game ? { game } : {}) },
  };
}

const chip = (icon: string, key: HudKey, params?: HudParams): PauseChip => ({
  icon,
  ...say(key, params),
});

/** A game's three rules (« hud.recap.<game>.1..3 »), their icons */
const recap = (game: ArenaGame, icons: [string, string, string]) =>
  icons.map((icon, i) => chip(icon, `hud.recap.${game}.${i + 1}` as HudKey));

/**
 * Each arena game's three rules, as the game plays them (engine/arena/*.ts,
 * hub/race/hub-battle.ts for the battle; the catalog's texts, menu/catalog.ts)
 */
export const ARENA_RECAPS: Record<ArenaGame, PauseChip[]> = {
  battle: recap("battle", ["heart", "skull", "crown"]),
  survival: recap("survival", ["flame", "target", "crown"]),
  bomb: recap("bomb", ["bomb", "zap", "timer"]),
  virus: recap("virus", ["biohazard", "flask-conical", "carrot"]),
  zone: recap("zone", ["target", "trophy", "timer"]),
  flag: recap("flag", ["flag", "zap", "trophy"]),
  paint: recap("paint", ["paint-roller", "zap", "trophy"]),
  destruction: recap("destruction", ["zap", "flame", "trophy"]),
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

/** « 1 cœur », « 3 cœurs »: its key's « .one » or « .many » */
const counted = (n: number, key: string) =>
  `${key}.${n > 1 ? "many" : "one"}` as HudKey;

/** « 4e sur 8 » */
const placeKey = (n: number) => `hud.pause.place.${n <= 3 ? n : "n"}` as HudKey;

/** What counts in the game, as pills (its HUD's state: nothing computed apart) */
function arenaChips(state: ArenaHudState | null): PauseChip[] {
  switch (state?.game) {
    case "battle":
      return [
        chip("users", "hud.pause.inPlay", { n: state.left }),
        chip("heart", counted(state.hearts, "hud.pause.hearts"), {
          n: state.hearts,
        }),
      ];
    case "survival":
      return [
        chip("users", "hud.pause.inPlay", { n: state.left }),
        chip(
          "target",
          state.outside ? "hud.pause.outside" : "hud.pause.inside"
        ),
      ];
    case "bomb": {
      const mine = state.times.find((kart) => kart.isPlayer)?.ms ?? 0;
      const holder = state.holder;
      return [
        holder
          ? holder.isPlayer
            ? chip("bomb", "hud.pause.bombMine")
            : chip("bomb", "hud.pause.bombAt", {
                name: holder.name.split(" ")[0],
              })
          : chip("bomb", "hud.pause.bombNotYet"),
        chip("timer", "hud.pause.bombTime", {
          s: (mine / 1000).toFixed(1).replace(".", ","),
        }),
      ];
    }
    case "virus":
      return [
        chip("users", counted(state.healthy, "hud.pause.healthy"), {
          n: state.healthy,
          total: state.total,
        }),
        chip(
          "biohazard",
          state.infected ? "hud.pause.infected" : "hud.pause.healthyMe"
        ),
      ];
    case "zone": {
      const rank = state.scores.findIndex((kart) => kart.isPlayer);
      const mine = state.scores[rank]?.points ?? 0;
      return [
        chip("target", counted(mine, "hud.pause.points"), {
          n: mine,
          target: state.target,
        }),
        chip("trophy", ordKey(rank + 1), { n: rank + 1 }),
      ];
    }
    case "flag":
      return [
        chip("flag", "hud.pause.flagScore", {
          blues: state.scores[0],
          reds: state.scores[1],
        }),
        ...(state.carrying ? [chip("flag", "hud.pause.flagCarry")] : []),
      ];
    case "paint":
      return [
        chip("paint-roller", "hud.pause.paintScore", {
          blues: state.shares[0],
          reds: state.shares[1],
        }),
        chip("brush", "hud.pause.paintMine", { n: state.mine }),
      ];
    case "destruction":
      return [
        chip("flag", "hud.pause.wreckRound", {
          n: state.round,
          total: state.rounds,
        }),
        chip("trophy", "hud.pause.wreckPoints", { n: state.points }),
      ];
    default:
      return [];
  }
}

/** Giving up an arena's game: what it does (`together`: an online party's game) */
const ARENA_GIVE_UP: Record<"island" | "apart" | "host" | "guest", HudKey> = {
  island: "hud.pause.giveUp.island",
  apart: "hud.pause.giveUp.apart",
  host: "hud.pause.giveUp.host",
  guest: "hud.pause.giveUp.guest",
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
  const chips = arenaChips(state);
  const where = island ? "island" : "apart";
  if (timeLeft !== null && timeLeft > 0) {
    chips.unshift(
      chip("timer", "hud.pause.timeLeft", { time: clock(timeLeft) })
    );
  }
  const eyebrow = say("hud.pause.arenaEyebrow", {}, game);
  const recapTitle = say("hud.pause.recap", {}, game);
  const note = say(ARENA_GIVE_UP[together === "none" ? where : together]);
  return {
    eyebrow: eyebrow.text,
    eyebrowSaid: eyebrow.said,
    title: arena,
    chips,
    recap: {
      title: recapTitle.text,
      titleSaid: recapTitle.said,
      rules: ARENA_RECAPS[game],
    },
    note: note.text,
    noteSaid: note.said,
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
  /** The note in the player's language (none: the note as it is) */
  noteSaid?: HudSaid;
}): PauseInfo {
  const chips: PauseChip[] = [
    chip("flag", "hud.pause.lap", { lap: race.lap, laps: race.laps }),
  ];
  if (race.count > 1) {
    chips.push(
      chip("trophy", placeKey(race.position), {
        n: race.position,
        count: race.count,
      })
    );
  }
  if (race.time !== null) {
    chips.push({ icon: "timer", text: raceTime(race.time) });
  }
  const eyebrow = say("hud.pause.raceEyebrow");
  return {
    eyebrow: eyebrow.text,
    eyebrowSaid: eyebrow.said,
    title: race.name,
    chips,
    recap: null,
    note: race.note,
    ...(race.noteSaid ? { noteSaid: race.noteSaid } : {}),
  };
}

/** « 1:42.6 » (s) */
function raceTime(seconds: number): string {
  const tenths = Math.max(0, Math.floor(seconds * 10));
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")}.${tenths % 10}`;
}
