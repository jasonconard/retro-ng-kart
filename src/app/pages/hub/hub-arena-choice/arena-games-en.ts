import type { ArenaGame } from "../../../engine/models/rules";
import { ARENA_GAMES, ArenaGameInfo, Setting } from "../../../menu/catalog";

/** A game's texts (menu/catalog.ts ARENA_GAMES has them in French) */
type GameTexts = Pick<
  ArenaGameInfo,
  "name" | "short" | "description" | "kind" | "rules"
>;

/** The arena games' texts in English, by id (their rules' icons as the catalog's) */
const GAMES_EN: Readonly<Record<ArenaGame, GameTexts>> = {
  battle: {
    name: "Battle",
    short: "Every item that hits you costs a heart.",
    description:
      "Every item that hits you costs a heart: the last one standing wins.",
    kind: "Elimination",
    rules: [
      { icon: "heart", value: "3 or 5", label: "hearts per driver" },
      { icon: "zap", value: "1 item", label: "= 1 heart lost" },
      { icon: "timer", value: "2 to 5 min", label: "then the most hearts" },
    ],
  },
  survival: {
    name: "Survival",
    short: "Meteors fall, the arena shrinks.",
    description:
      "Meteors crash down, mostly in the middle, and the arena shrinks. Hit: you're out.",
    kind: "Elimination",
    rules: [
      { icon: "flame", value: "Meteors", label: "mostly in the middle" },
      { icon: "target", value: "The zone", label: "shrinks bit by bit" },
      { icon: "crown", value: "The last one", label: "alive wins" },
    ],
  },
  bomb: {
    name: "Bomb",
    short: "Pass it on before it explodes.",
    description:
      "Ram a kart to pass it the bomb. Held 10 s, it explodes: game over.",
    kind: "Hot potato",
    rules: [
      { icon: "bomb", value: "10 s", label: "and it explodes" },
      { icon: "zap", value: "One bump", label: "to pass it" },
      { icon: "timer", value: "The least", label: "time holding it wins" },
    ],
  },
  virus: {
    name: "Epidemic",
    short: "Avoid the green until the clock runs out.",
    description:
      "One kart is infected, it infects those it touches. Healthy: boost boxes; infected: a potion whose puddle infects. Hold on until the clock runs out.",
    kind: "Tag",
    rules: [
      { icon: "users", value: "One touch", label: "and you're one of them" },
      {
        icon: "flask-conical",
        value: "Its potion",
        label: "a puddle that infects",
      },
      { icon: "timer", value: "2 to 5 min", label: "to stay healthy" },
    ],
  },
  zone: {
    name: "Zone",
    short: "The first one in the zone scores.",
    description:
      "A zone appears at random: the first one inside scores. 5 points to win.",
    kind: "Point race",
    rules: [
      { icon: "target", value: "A zone", label: "at random" },
      { icon: "flag", value: "The first one", label: "inside scores" },
      { icon: "trophy", value: "5 points", label: "to win" },
    ],
  },
  flag: {
    name: "Flag",
    short: "Steal the flag, bring it to your base.",
    description:
      "Two teams: steal the other team's flag and bring it to your base, yours in its place. 3 captures to win.",
    kind: "Teams",
    rules: [
      { icon: "users", value: "2 teams", label: "blues against reds" },
      { icon: "flag", value: "The flag", label: "to bring home" },
      { icon: "trophy", value: "3 captures", label: "to win" },
    ],
  },
  paint: {
    name: "Paint",
    short: "Paint the arena in your team's colours.",
    description:
      "Two teams: your kart and your items paint the ground. Your colour makes you faster. The biggest area wins.",
    kind: "Teams",
    rules: [
      { icon: "users", value: "2 teams", label: "blues against reds" },
      {
        icon: "paint-roller",
        value: "Your colour",
        label: "makes you faster",
      },
      { icon: "trophy", value: "Most painted", label: "wins at the bell" },
    ],
  },
  destruction: {
    name: "Destruction",
    short: "Ram them all, stay the last one running.",
    description:
      "Three rounds, no items. Every hit scores, spinning a rival scores a lot more. A smashed front overheats the engine: reverse into them to spare it.",
    kind: "Crashes",
    rules: [
      { icon: "zap", value: "Every hit", label: "scores, spins most of all" },
      { icon: "flame", value: "The front", label: "smashed, the engine quits" },
      { icon: "trophy", value: "3 rounds", label: "won on points" },
    ],
  },
};

/** The arena settings' labels and options in English, by id */
const SETTINGS_EN: Readonly<
  Record<string, { label: string; options?: string[] }>
> = {
  hearts: { label: "Hearts" },
  duration: { label: "Duration" },
  rivals: { label: "Opponents" },
  items: { label: "Items", options: ["Normal", "Crazy"] },
  paintDuration: { label: "Duration" },
};

/** A game's texts in the player's language (French: the catalog's own) */
export function arenaGameTexts(
  game: ArenaGameInfo,
  language: "fr" | "en"
): ArenaGameInfo {
  return language === "en" ? { ...game, ...GAMES_EN[game.id] } : game;
}

/** A game's name in the player's language (« Bataille », « Battle ») */
export function arenaGameLabel(game: ArenaGame, language: "fr" | "en") {
  if (language === "en") {
    return GAMES_EN[game].name;
  }
  return ARENA_GAMES.find((info) => info.id === game)?.name ?? "Bataille";
}

/** A setting's label and options in the player's language */
export function arenaSettingTexts(
  setting: Setting,
  language: "fr" | "en"
): Setting {
  const en = language === "en" ? SETTINGS_EN[setting.id] : undefined;
  return en
    ? {
        ...setting,
        label: en.label,
        options: en.options ?? setting.options,
      }
    : setting;
}
