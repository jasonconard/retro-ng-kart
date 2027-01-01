import { MAX_PLAYERS, NAME_MAX } from "./multi-config";
import { CupView, readCup } from "./multi-cup";
import { ISLES_MAX, ISLE_CHUNK, ISLE_CHUNKS_MAX } from "./multi-isles";
import { EMOTE_IDS } from "./emotes";
import { POWER_IDS, PowerId } from "../models/power";
import { ArenaGame, BattleRules, Rules } from "../models/rules";
import { ArenaFacts } from "../models/raceResult";

/**
 * The online game's messages: JSON, one object per message, its type in `t`. The
 * protocol's number changes with any change of these messages; the game's version
 * must be the same on both sides anyway (refused otherwise, an update offered).
 *
 * A guest says hello; the host answers welcome (the players, its clock and weather)
 * or reject. Then each kart's state goes to the host ~15 times a second, the host
 * relays it to the others with its own; the host tells who arrives and leaves, its
 * clock and weather, and pings each guest. The quick emotes go the same way (the
 * host relays them). A guest lost comes back with its key (`rejoin`: its former id):
 * its place, its colour kept.
 *
 * The races of the island together (3): the host entering a circuit invites the
 * others (`invite`, sent again when its settings or the answers change; `uninvite`:
 * called off), each answers (`answer`); a guest at a circuit's entrance may propose
 * it (`propose`; `declined`: not now). The start: the grid to everyone coming
 * (`race`), each says it is `ready` (its karts loaded; `readies`: how many are),
 * the host gives the start (`go`: at that time of its clock, read by each guest
 * with `time`; else in that many ms, its round trip's half taken off). In the race each kart's
 * state carries its progress (`r`), the host's AIs go in one message (`ais`);
 * `race-end`: the host left the race, everyone back on the island.
 *
 * The objects (4), the host deciding: it runs the boxes, draws each kart's object
 * (by its rank, as alone) and judges what touches whom. A guest using its object
 * says so (`use`: where it is, where it heads), the host checks it has one and
 * tells the others (`used`: each plays it on its side, what it throws seen by all);
 * what befalls a guest's kart (spinning, poisoned, pushed, its shield gone, its
 * object drawn or stolen, its place swapped) goes to everyone in `fx`, applied by
 * the kart's own player (a shield gone: by all, its bubble). Nothing waits for an
 * answer: a message lost is an object lost, nothing more.
 *
 * A circuit's volcano (6): the host draws its eruptions and tells the guests racing
 * (`erupt`: when, on the race's clock, in ms after the start every side has from
 * `go`; where its bombs fall), a little before they start; each side plays them as
 * they come. A bomb landing on a kart is judged by the kart's own side (as the
 * circuit's traps: the host for itself and its AIs).
 *
 * A guest lost in a race, back (6): the host's AI drove its kart meanwhile; the
 * host lets it go and tells every guest racing where it left it (`resume`: its
 * place, its way, its speed, its progress), the guest's kart put there (its
 * object comes in an `fx`), the others' views of it waiting there for its states.
 * Back in a race, a guest sends no state until then (a while at most).
 *
 * 2: the players' colours (`color`), the emotes, the guest's key and its return.
 * 3: the races together (invite, answer, propose, race, ready, go, ais, race-end).
 * 4: the objects in the races together (use, used, fx).
 * 5: the look's vehicle (the 3D garage) in place of the livery, its effects, the
 *    boost flag.
 * 6: the volcano's eruptions in the races together (erupt); a guest back takes
 *    its kart where the host's AI left it (resume).
 * 7: an object's aim (use, used): its way relative to the kart and its reach, in
 *    place of ahead / behind.
 * 8: the objects reworked: a heavy hit (fx heavy, the flip flag), slowed (fx slow),
 *    an object held behind its kart (hold, held), the three stars (tripleStar).
 * 9: the new objects (rainbow, ufo, missile, tripleMissile, elekBall, comet): their
 *    ids in use, used, fx and carry; their effects played from the use on every
 *    side, their hits judged by the host as the others'.
 * 10: the start together: the guest reads the host's clock (`time`: its own time
 *    sent, the host's given back), the start given on that clock (`go` at, its
 *    lead kept for a guest not synced yet), the players loaded told while waited
 *    for (`readies`: so many of so many).
 * 11: the arenas' games together: an arena's game invited, started and run as a
 *    race (its settings' `arena`: the game, its hearts, its time, its objects);
 *    the host's game told ~10 times a second (`arena`: each kart's hearts and
 *    knock-out, the game's own state), the Peinture's floor apart (`paint`: the
 *    cells changed, a band of the grid now and then), its end and its scores
 *    (`arena-end`: the same for all).
 * 12: a player in an arena's game shown apart (presence `arena`: « en arène »,
 *    not « en course »); a guest proposes an arena's game too (`propose` game).
 * 13: the Épidémie's objects: its boxes on (the healthy draw a boost, the infected
 *    the potion whose puddle contaminates), the karts contaminated so and each one's
 *    contaminations so in its state (`p`, `b`) and its scores' facts (`potions`,
 *    `byPotion`).
 * 14: the host's built islands (`isle`: one island's text, in pieces, sent again when
 *     it changes: multi-isles.ts); a race on one of them (its id: hub/archipel/plot.ts).
 * 15: the Destruction together (an arena's game): its state (the rounds, each kart's
 *     wear, wreck, spin and points), its facts in the scores (`rounds`, `spins`,
 *     `wrecks`).
 * 16: the cup together (`cup`: its whole picture from the host, null: put away;
 *     `cup-do`: what a guest does in it: multi-cup.ts); its races run as the others
 *     (their settings' `cup`: a player gone, its kart kept; `sky`: its hour, weather).
 * 17: the lightning told before it falls (a mark on the road, its bolt 1.5 s later):
 *     its prey in `used` (`v`), the same mark on every side; what is thrown flies over
 *     a jump, the three stars bounce.
 */

export const PROTOCOL = 17;

/**
 * What a player looks like: the driver and the garage's parts (ids). An id this version
 * does not know (a newer vehicle): the kart's (menu-state.service.ts kart3dLookOf)
 */
export interface KartLook {
  driver: string;
  vehicle: string;
  gadget: string;
  tyres: string;
  /** Its effects (flame, neon, trails): "1#3db8ff,0#ff4fa0,1#ffc83d" (on, colour) */
  effects?: string;
  /** Son autocollant d'animal rare (absent : l'emblème de son pilote) */
  sticker?: string;
  /** Sa livrée légendaire (absente : celle de son pilote) */
  legend?: boolean;
  /** Les roues runiques */
  runes?: boolean;
  /** Sa lanterne spectrale cachée */
  noLantern?: boolean;
  /** Sa tenue (menu/outfits.ts ; absente ou inconnue : celle d'origine) */
  outfit?: string;
  /** Sa peinture (menu/paints.ts ; absente ou inconnue : les couleurs du pilote) */
  paint?: string;
}

/** Where a player is: on the island, in a race, in an arena's game, away (a long pause) */
export type Presence = "island" | "race" | "arena" | "away";

/** In a race or an arena's game (not on the island) */
export function inGame(presence: Presence): boolean {
  return presence === "race" || presence === "arena";
}

export interface PlayerInfo {
  /** Given by the host ("h" for itself) */
  id: string;
  name: string;
  look: KartLook;
  host: boolean;
  presence: Presence;
  /** Its colour's place (0..MAX_PLAYERS-1, the host's 0): kept while it plays */
  color: number;
}

/** The host's island: its clock (hours gone by) and its forced weather (or null) */
export interface WorldSync {
  hours: number;
  weather: string | null;
}

/**
 * A kart's state, compact: its time (the sender's ms), x, y (map px), z (its foot
 * over the ground's level: jumps, tunnels), rotation (deg), speed, the sprite's
 * turn (deg: leaning, spinning, a trick), flags (KART_FLAGS)
 */
export type KartState = [
  t: number,
  x: number,
  y: number,
  z: number,
  rotation: number,
  speed: number,
  turn: number,
  flags: number,
];

export const KART_FLAGS = {
  /** Drifting to the left, to the right */
  driftLeft: 1,
  driftRight: 2,
  /** Not drawn (fallen in the water, blinking) */
  hidden: 4,
  /** In a boost (its trails shown) */
  boost: 8,
  /** A heavy hit's somersault: its turn (deg) is the somersault's, not a spin's */
  flip: 16,
  /** Its glider's sail open (hub/progression/glider.ts) */
  glide: 32,
  /** Shrunk (hub/progression/shrink.ts) */
  small: 64,
  /** On a marked wall, its claw tyres out (hub/progression/climber.ts) */
  climb: 128,
  /** Its wheels of obsidian, black and aglow (hub/progression/obsidian.ts) */
  lava: 256,
  /** Its spectral lantern hung out, lit (hub/progression/spectral.ts) */
  lantern: 512,
  /** Its wheels turned into rotors (hub/progression/flight.ts) */
  fly: 1024,
  /** A barrel roll (race/figure.ts): its turn (deg) is the roll's, not a spin's */
  barrel: 2048,
  /** Wheels off the ground (a starry paint's stars: kart3d/kart-paint.ts) */
  air: 4096,
} as const;

/**
 * A race's settings, the host's for everyone: the cylinder class (Difficulty's
 * value), the laps, item boxes, AIs to fill the grid (or none)
 */
export interface RaceSettings {
  cc: number;
  laps: number;
  items: boolean;
  ai: boolean;
  /** An arena's game (its rules), in place of a circuit's race */
  arena?: BattleRules;
  /** Une course de coupe : le kart d'un joueur parti reste, à l'ordinateur */
  cup?: true;
  /** L'heure et la météo de la course (null : celles de l'île) */
  sky?: Rules["sky"];
}

/**
 * A kart in an arena's game, as the host tells it: its id, its hearts, when it was
 * knocked out (ms of the game, -1: still in), its hits given, its knock-outs given
 */
export type ArenaKart = [
  id: string,
  hearts: number,
  outAt: number,
  hits: number,
  kos: number,
];

/** A line of an arena game's scores, as the host gives them (its ranking's order) */
export interface ArenaEndRow {
  id: string;
  /** Its score's text (another game than the Bataille) */
  s?: string;
  /** Its hearts left */
  h: number;
  f: ArenaFacts;
}

/** An arena game's end, the host's: the ranking, the teams' scores, the time up */
export interface ArenaEnd {
  rows: ArenaEndRow[];
  teams?: [number, number];
  /** Over at the time limit (not by its own end) */
  timeUp: boolean;
}

/** A Peinture's cells changed sent at most in one message */
export const PAINT_CELLS_MAX = 1500;

/** An answer to an invitation */
export type RaceAnswer = "yes" | "no";

/** A race offered (`left`: ms before the start, the answers given so far) */
export interface RaceOffer {
  course: string;
  name: string;
  settings: RaceSettings;
  left: number;
  answers: Record<string, RaceAnswer>;
}

/** A place on the grid (in its order): a player (its id) or an AI ("a1"...) */
export interface GridSlot {
  id: string;
  name: string;
  look: KartLook;
  ai: boolean;
}

/** A race starting: its circuit, its settings, its grid */
export interface RaceSetup {
  course: string;
  settings: RaceSettings;
  grid: GridSlot[];
}

/** A kart's race: its progress (checkpoints crossed and the way to the next), its finish (ms, -1: not yet) */
export type RaceProgress = [progress: number, finish: number];

/** An AI's kart (the host's), its race */
export interface AiKart {
  id: string;
  s: KartState;
  r: RaceProgress;
}

/** A guest's kart where the host's AI leaves it: x, y (map px), rotation (deg), speed */
export type ResumeState = [
  x: number,
  y: number,
  rotation: number,
  speed: number,
];

/** Where a kart uses its object: x, y (map px), its height, its way (rad), its speed */
export type UseState = [
  x: number,
  y: number,
  h: number,
  angle: number,
  speed: number,
];

/**
 * Where an object is aimed (models/power.ts PowerAim): x, y its way relative to the
 * kart (x to its right, y ahead), its reach (0..1)
 */
export type UseAim = [x: number, y: number, reach: number];

/**
 * What befalls a kart (the host's judgement): spinning (ms), poisoned (ms), pushed
 * (px), its shield gone, its object now (the object or null, its uses, drawn from a
 * box: 1, its reel turning), its place after a swap (x, y, h, rotation, checkpoints
 * crossed, laps)
 */
export interface KartFx {
  spin?: number;
  /** The spin is a heavy hit's (a somersault) */
  heavy?: true;
  /** Slowed (ms: the green puddle) */
  slow?: number;
  poison?: number;
  knock?: [number, number];
  unshield?: true;
  item?: [power: PowerId | null, uses: number, roll: 0 | 1];
  place?: [
    x: number,
    y: number,
    h: number,
    rotation: number,
    checkpoints: number,
    laps: number,
  ];
}

/** A volcano's bombs at most in one eruption (as sent) */
export const ERUPT_BOMBS_MAX = 16;

export type RejectReason = "full" | "version" | "closed" | "kicked";
export type LeaveReason = "left" | "kicked" | "lost";

const CUP_ACTS = ["join", "leave", "ready", "ask", "unask"] as const;
export type CupAct = (typeof CUP_ACTS)[number];

export type MultiMessage =
  | {
      t: "hello";
      protocol: number;
      version: string;
      name: string;
      look: KartLook;
      /** The guest's key (drawn once per party): known again when it comes back */
      key: string;
      /** Coming back: its former id */
      rejoin?: string;
    }
  | {
      t: "welcome";
      you: string;
      players: PlayerInfo[];
      world: WorldSync;
    }
  | { t: "reject"; reason: RejectReason; version: string; host: string }
  | { t: "join"; player: PlayerInfo; back?: boolean }
  | { t: "leave"; id: string; reason: LeaveReason }
  | { t: "kart"; id: string; s: KartState; r?: RaceProgress }
  | { t: "presence"; id: string; presence: Presence }
  | { t: "look"; id: string; look: KartLook }
  | { t: "world"; world: WorldSync }
  | { t: "emote"; id: string; e: string }
  | { t: "ping"; at: number }
  | { t: "pong"; at: number }
  | { t: "bye" }
  | { t: "close" }
  | { t: "invite"; offer: RaceOffer }
  | { t: "uninvite" }
  | { t: "answer"; yes: boolean }
  /** A guest proposes a circuit to the host, or an arena's game (its arena, its game) */
  | { t: "propose"; course: string; game?: ArenaGame }
  | { t: "declined" }
  | { t: "race"; setup: RaceSetup }
  | { t: "ready" }
  /**
   * The start: `at` on the host's clock (ms), `in` ms after this message (a guest
   * that has not read the host's clock yet)
   */
  | { t: "go"; in: number; at: number }
  /** The players' karts loaded so far, of those racing (the host's start awaited) */
  | { t: "readies"; n: number; of: number }
  /** A guest reading the host's clock: its own time sent (at), the host's back (h) */
  | { t: "time"; at: number; h?: number }
  | { t: "ais"; k: AiKart[] }
  | { t: "race-end" }
  /** La coupe en ligne telle qu'elle est (null : rangée) */
  | { t: "cup"; c: CupView | null }
  /** Un invité, dans la coupe : `ask` propose un circuit, `unask` le retire */
  | { t: "cup-do"; a: CupAct; course?: string }
  | { t: "use"; a: UseAim; s: UseState }
  | { t: "used"; id: string; p: PowerId; a: UseAim; s: UseState; v?: string }
  | { t: "fx"; id: string; fx: KartFx }
  /** A guest holds its object behind its kart (1), or not any more (0) */
  | { t: "hold"; on: 0 | 1 }
  /**
   * What a kart is seen carrying (the host's word): its object held behind it (h 1)
   * or its stars round it (the object, so many), or nothing (null)
   */
  | { t: "carry"; id: string; p: PowerId | null; n: number; h: 0 | 1 }
  | { t: "resume"; id: string; s: ResumeState; r: RaceProgress }
  | {
      t: "erupt";
      /** Its start, on the race's clock: ms after the start */
      at: number;
      /** Where its bombs fall, one after the other (map px) */
      b: [number, number][];
    }
  /** The host's arena game now: its karts, the game's own state (its mode's) */
  | { t: "arena"; k: ArenaKart[]; g?: unknown }
  /**
   * The Peinture's floor: cells changed (`c`: 4 characters a cell, its index then
   * its value), or a band of the grid from row `r` (`c`: a character a cell)
   */
  | { t: "paint"; c: string; r?: number }
  /** The arena game over: its scores, the same for all */
  | { t: "arena-end"; e: ArenaEnd }
  /**
   * One of the host's built islands: its place (`at`) among so many (`of`), its
   * sending (`v`), its piece `i` of `n`, that piece's text (multi-isles.ts)
   */
  | {
      t: "isle";
      at: number;
      of: number;
      v: number;
      i: number;
      n: number;
      c: string;
    };

/** A piece of one of the host's islands (multi-isles.ts) */
export type IsleMessage = Extract<MultiMessage, { t: "isle" }>;

/** The races' messages (between the session and the game's race) */
export type RaceMessage = Extract<
  MultiMessage,
  {
    t:
      | "invite"
      | "uninvite"
      | "answer"
      | "propose"
      | "declined"
      | "race"
      | "ready"
      | "go"
      | "readies"
      | "ais"
      | "race-end"
      | "cup"
      | "cup-do"
      | "use"
      | "used"
      | "fx"
      | "hold"
      | "carry"
      | "erupt"
      | "resume"
      | "arena"
      | "paint"
      | "arena-end";
  }
>;

/** The arenas' games' messages (hub/race/hub-online-arena.ts) */
export type ArenaMessage = Extract<
  MultiMessage,
  { t: "arena" | "paint" | "arena-end" }
>;

/** The objects' messages (the race together's objects: hub/race/hub-online-items.ts) */
export type ItemMessage = Extract<
  MultiMessage,
  { t: "use" | "used" | "fx" | "hold" | "carry" }
>;

/** A guest's kart given back by the host's AI (hub/race/hub-online-race.ts) */
export type ResumeMessage = Extract<MultiMessage, { t: "resume" }>;

/** A volcano's eruption (the race together's volcano: hub/race/hub-online-volcano.ts) */
export type EruptMessage = Extract<MultiMessage, { t: "erupt" }>;

export type MessageType = MultiMessage["t"];

/** The message as sent */
export function encode(message: MultiMessage): string {
  return JSON.stringify(message);
}

/** A pseudo as shown: trimmed, no control characters, NAME_MAX characters at most */
export function cleanName(name: unknown): string {
  if (typeof name !== "string") {
    return "";
  }
  // (the characters, not the UTF-16 units: an emoji is one)
  return [
    ...name
      // eslint-disable-next-line no-control-regex
      .replaceAll(/[\u0000-\u001F\u007F]/g, "")
      .trim(),
  ]
    .slice(0, NAME_MAX)
    .join("")
    .trim();
}

const PRESENCES = new Set<Presence>(["island", "race", "arena", "away"]);
const REJECTS = new Set<RejectReason>(["full", "version", "closed", "kicked"]);
const LEAVES = new Set<LeaveReason>(["left", "kicked", "lost"]);

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 16;
}

function isColor(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < MAX_PLAYERS
  );
}

function shortText(value: unknown, max = 32): value is string {
  return typeof value === "string" && value.length <= max;
}

function readLook(value: unknown): KartLook | null {
  const look = value as Partial<KartLook> | null;
  if (
    !look ||
    typeof look !== "object" ||
    !shortText(look.driver) ||
    !look.driver ||
    !shortText(look.vehicle) ||
    !shortText(look.gadget) ||
    !shortText(look.tyres)
  ) {
    return null;
  }
  return {
    driver: look.driver,
    vehicle: look.vehicle,
    gadget: look.gadget,
    tyres: look.tyres,
    // (optional: the defaults when missing or too long)
    ...(look.effects && shortText(look.effects, 40)
      ? { effects: look.effects }
      : {}),
    ...(look.sticker && shortText(look.sticker, 40)
      ? { sticker: look.sticker }
      : {}),
    ...(look.legend === true ? { legend: true } : {}),
    ...(look.runes === true ? { runes: true } : {}),
    ...(look.noLantern === true ? { noLantern: true } : {}),
    ...(look.outfit && shortText(look.outfit, 40)
      ? { outfit: look.outfit }
      : {}),
    ...(look.paint && shortText(look.paint, 40) ? { paint: look.paint } : {}),
  };
}

function readPlayer(value: unknown): PlayerInfo | null {
  const player = value as Partial<PlayerInfo> | null;
  if (!player || typeof player !== "object" || !isId(player.id)) {
    return null;
  }
  const look = readLook(player.look);
  const name = cleanName(player.name);
  if (
    !look ||
    !name ||
    !PRESENCES.has(player.presence) ||
    !isColor(player.color)
  ) {
    return null;
  }
  return {
    id: player.id,
    name,
    look,
    host: player.host === true,
    presence: player.presence,
    color: player.color,
  };
}

function readWorld(value: unknown): WorldSync | null {
  const world = value as Partial<WorldSync> | null;
  if (
    !world ||
    typeof world !== "object" ||
    !isNumber(world.hours) ||
    world.hours < 0 ||
    !(world.weather === null || shortText(world.weather))
  ) {
    return null;
  }
  return { hours: world.hours, weather: world.weather };
}

function readKart(value: unknown): KartState | null {
  if (!Array.isArray(value) || value.length !== 8 || !value.every(isNumber)) {
    return null;
  }
  return value as KartState;
}

/** A whole number from `min` up to `max`, not reached */
function isRank(value: unknown, min: number, max: number): value is number {
  return (
    isNumber(value) && Number.isInteger(value) && value >= min && value < max
  );
}

function readIsle(data: Record<string, unknown>): IsleMessage | null {
  const { at, of, v, i, n, c } = data;
  return isRank(of, 1, ISLES_MAX + 1) &&
    isRank(at, 0, of) &&
    isRank(v, 0, Number.MAX_SAFE_INTEGER) &&
    isRank(n, 1, ISLE_CHUNKS_MAX + 1) &&
    isRank(i, 0, n) &&
    shortText(c, ISLE_CHUNK)
    ? { t: "isle", at, of, v, i, n, c }
    : null;
}

/** The cylinder classes (Difficulty's values: engine/models/rules.ts) */
const CLASSES = new Set([180, 150, 130, 80]);
/** The laps a race may have, the karts on a grid at most */
const LAPS_MAX = 9;
const GRID_MAX = 12;

/** The arenas' games */
const ARENA_GAMES = new Set<ArenaGame>([
  "battle",
  "survival",
  "bomb",
  "virus",
  "zone",
  "flag",
  "paint",
  "destruction",
]);
/** An arena game's time limit at most (ms) */
const ARENA_DURATION_MAX = 30 * 60_000;

function readArenaRules(value: unknown): BattleRules | null {
  const a = value as Partial<BattleRules> | null;
  if (
    !a ||
    typeof a !== "object" ||
    !ARENA_GAMES.has(a.game as ArenaGame) ||
    !Number.isInteger(a.hearts) ||
    (a.hearts as number) < 1 ||
    (a.hearts as number) > 9 ||
    !isNumber(a.duration) ||
    a.duration < 0 ||
    a.duration > ARENA_DURATION_MAX ||
    typeof a.crazy !== "boolean"
  ) {
    return null;
  }
  return {
    game: a.game as ArenaGame,
    hearts: a.hearts as number,
    duration: a.duration,
    crazy: a.crazy,
  };
}

/** Les météos qu'une course peut demander (cup/custom-cup.ts, cupSky) */
const SKIES = new Set<unknown>([null, "neutral", "rainy", "snow"]);

function readSky(value: unknown): Rules["sky"] | null {
  const sky = value as Rules["sky"] | null;
  return sky &&
    typeof sky === "object" &&
    (sky.hour === null ||
      (isNumber(sky.hour) && sky.hour >= 0 && sky.hour < 24)) &&
    SKIES.has(sky.weather)
    ? { hour: sky.hour, weather: sky.weather }
    : null;
}

function readSettings(value: unknown): RaceSettings | null {
  const s = value as Partial<RaceSettings> | null;
  const arena = s?.arena === undefined ? undefined : readArenaRules(s.arena);
  const sky = s?.sky === undefined ? undefined : readSky(s.sky);
  if (
    arena === null ||
    sky === null ||
    !s ||
    typeof s !== "object" ||
    !CLASSES.has(s.cc as number) ||
    !Number.isInteger(s.laps) ||
    (s.laps as number) < 1 ||
    (s.laps as number) > LAPS_MAX ||
    typeof s.items !== "boolean" ||
    typeof s.ai !== "boolean"
  ) {
    return null;
  }
  return {
    cc: s.cc as number,
    laps: s.laps as number,
    items: s.items,
    ai: s.ai,
    ...(arena ? { arena } : {}),
    ...(s.cup === true ? { cup: true } : {}),
    ...(sky ? { sky } : {}),
  };
}

/** A Peinture's cell's characters (its value, its index's three) */
const PAINT_CHARS = /^[\d+/A-Za-z]*$/;

/** A row of an arena game's karts */
function readArenaKart(value: unknown): ArenaKart | null {
  if (
    !Array.isArray(value) ||
    value.length !== 5 ||
    !isId(value[0]) ||
    !value.slice(1).every(isNumber)
  ) {
    return null;
  }
  return value as ArenaKart;
}

const FACT_NUMBERS = [
  "outAt",
  "kos",
  "heldMs",
  "infectedAt",
  "infections",
  "potions",
  "points",
  "team",
  "captures",
  "share",
  "painted",
  "rounds",
  "spins",
  "wrecks",
] as const;
const FACT_FLAGS = ["exploded", "patientZero", "byPotion"] as const;

/** What a kart did (the scores' facts): only the known ones, of their type */
function readFacts(value: unknown): ArenaFacts | null {
  const f = value as Record<string, unknown> | null;
  if (!f || typeof f !== "object" || Array.isArray(f)) {
    return null;
  }
  const facts: ArenaFacts = {};
  for (const key of FACT_NUMBERS) {
    if (f[key] !== undefined) {
      if (!isNumber(f[key])) {
        return null;
      }
      facts[key] = f[key];
    }
  }
  for (const key of FACT_FLAGS) {
    if (f[key] !== undefined) {
      if (typeof f[key] !== "boolean") {
        return null;
      }
      facts[key] = f[key];
    }
  }
  return facts;
}

function readArenaEnd(value: unknown): ArenaEnd | null {
  const e = value as Partial<ArenaEnd> | null;
  if (
    !e ||
    typeof e !== "object" ||
    !Array.isArray(e.rows) ||
    e.rows.length > GRID_MAX ||
    typeof e.timeUp !== "boolean" ||
    (e.teams !== undefined && !isNumbers(e.teams, 2))
  ) {
    return null;
  }
  const rows: ArenaEndRow[] = [];
  for (const item of e.rows as unknown[]) {
    const row = item as Partial<ArenaEndRow> | null;
    const facts = readFacts(row?.f);
    if (
      !row ||
      !isId(row.id) ||
      !isNumber(row.h) ||
      !facts ||
      (row.s !== undefined && !shortText(row.s, 40))
    ) {
      return null;
    }
    rows.push(
      row.s === undefined
        ? { id: row.id, h: row.h, f: facts }
        : { id: row.id, s: row.s, h: row.h, f: facts }
    );
  }
  return {
    rows,
    timeUp: e.timeUp,
    ...(e.teams ? { teams: e.teams as [number, number] } : {}),
  };
}

function readProgress(value: unknown): RaceProgress | null {
  return Array.isArray(value) && value.length === 2 && value.every(isNumber)
    ? (value as RaceProgress)
    : null;
}

function readOffer(value: unknown): RaceOffer | null {
  const o = value as Partial<RaceOffer> | null;
  const settings = readSettings(o?.settings);
  if (
    !o ||
    typeof o !== "object" ||
    !settings ||
    !isId(o.course) ||
    !shortText(o.name, 48) ||
    !isNumber(o.left) ||
    !o.answers ||
    typeof o.answers !== "object"
  ) {
    return null;
  }
  const answers: Record<string, RaceAnswer> = {};
  for (const [id, answer] of Object.entries(o.answers)) {
    if (!isId(id) || (answer !== "yes" && answer !== "no")) {
      return null;
    }
    answers[id] = answer;
  }
  return {
    course: o.course,
    name: o.name,
    settings,
    left: Math.max(0, o.left),
    answers,
  };
}

function readSetup(value: unknown): RaceSetup | null {
  const setup = value as Partial<RaceSetup> | null;
  const settings = readSettings(setup?.settings);
  if (
    !setup ||
    typeof setup !== "object" ||
    !settings ||
    !isId(setup.course) ||
    !Array.isArray(setup.grid) ||
    setup.grid.length === 0 ||
    setup.grid.length > GRID_MAX
  ) {
    return null;
  }
  const grid: GridSlot[] = [];
  for (const item of setup.grid as unknown[]) {
    const slot = item as Partial<GridSlot> | null;
    const look = readLook(slot?.look);
    const name = cleanName(slot?.name);
    if (!slot || !isId(slot.id) || !look || !name) {
      return null;
    }
    grid.push({ id: slot.id, name, look, ai: slot.ai === true });
  }
  return { course: setup.course, settings, grid };
}

function readAis(value: unknown): AiKart[] | null {
  if (!Array.isArray(value) || value.length > GRID_MAX) {
    return null;
  }
  const karts: AiKart[] = [];
  for (const item of value as unknown[]) {
    const kart = item as Partial<AiKart> | null;
    const s = readKart(kart?.s);
    const r = readProgress(kart?.r);
    if (!kart || !isId(kart.id) || !s || !r) {
      return null;
    }
    karts.push({ id: kart.id, s, r });
  }
  return karts;
}

const POWER_SET = new Set<string>(POWER_IDS);

function isPower(value: unknown): value is PowerId {
  return typeof value === "string" && POWER_SET.has(value);
}

function readUse(value: unknown): UseState | null {
  return Array.isArray(value) && value.length === 5 && value.every(isNumber)
    ? (value as UseState)
    : null;
}

function readAim(value: unknown): UseAim | null {
  return isNumbers(value, 3) &&
    (value as number[]).every((n) => Math.abs(n) <= 1.01)
    ? (value as UseAim)
    : null;
}

function isNumbers(value: unknown, length: number): boolean {
  return (
    Array.isArray(value) && value.length === length && value.every(isNumber)
  );
}

function readFx(value: unknown): KartFx | null {
  const fx = value as Record<string, unknown> | null;
  if (!fx || typeof fx !== "object") {
    return null;
  }
  const out: KartFx = {};
  if (fx["spin"] !== undefined) {
    if (!isNumber(fx["spin"]) || fx["spin"] < 0 || fx["spin"] > 10_000) {
      return null;
    }
    out.spin = fx["spin"];
  }
  if (fx["poison"] !== undefined) {
    if (!isNumber(fx["poison"]) || fx["poison"] < 0 || fx["poison"] > 10_000) {
      return null;
    }
    out.poison = fx["poison"];
  }
  if (fx["knock"] !== undefined) {
    if (!isNumbers(fx["knock"], 2)) {
      return null;
    }
    out.knock = fx["knock"] as [number, number];
  }
  if (fx["unshield"] === true) {
    out.unshield = true;
  }
  if (fx["heavy"] === true) {
    out.heavy = true;
  }
  if (fx["slow"] !== undefined) {
    if (!isNumber(fx["slow"]) || fx["slow"] < 0 || fx["slow"] > 10_000) {
      return null;
    }
    out.slow = fx["slow"];
  }
  if (fx["item"] !== undefined) {
    const item = fx["item"] as unknown[];
    if (
      !Array.isArray(item) ||
      item.length !== 3 ||
      !(item[0] === null || isPower(item[0])) ||
      !Number.isInteger(item[1]) ||
      (item[1] as number) < 0 ||
      (item[1] as number) > 9 ||
      (item[2] !== 0 && item[2] !== 1)
    ) {
      return null;
    }
    out.item = item as KartFx["item"];
  }
  if (fx["place"] !== undefined) {
    if (!isNumbers(fx["place"], 6)) {
      return null;
    }
    out.place = fx["place"] as KartFx["place"];
  }
  return out;
}

function readBombs(value: unknown): [number, number][] | null {
  if (!Array.isArray(value) || value.length > ERUPT_BOMBS_MAX) {
    return null;
  }
  return value.every((bomb) => isNumbers(bomb, 2))
    ? (value as [number, number][])
    : null;
}

/** A message received, checked (its fields, their types): null when not one of ours */
export function decode(text: unknown): MultiMessage | null {
  if (typeof text !== "string" || text.length > 8192) {
    return null;
  }
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") {
    return null;
  }
  switch (data["t"]) {
    case "hello": {
      const look = readLook(data["look"]);
      const name = cleanName(data["name"]);
      if (!isNumber(data["protocol"]) || !shortText(data["version"])) {
        return null;
      }
      // (another protocol: only its version read, to refuse it with its reason)
      if (data["protocol"] !== PROTOCOL) {
        return {
          t: "hello",
          protocol: data["protocol"],
          version: data["version"],
          name: name || "?",
          look: look ?? { driver: "?", vehicle: "", gadget: "", tyres: "" },
          key: "",
        };
      }
      const key = data["key"];
      const rejoin = data["rejoin"];
      if (!look || !name || !isId(key)) {
        return null;
      }
      const hello: MultiMessage = {
        t: "hello",
        protocol: data["protocol"],
        version: data["version"],
        name,
        look,
        key,
      };
      if (isId(rejoin)) {
        hello.rejoin = rejoin;
      }
      return hello;
    }
    case "welcome": {
      const world = readWorld(data["world"]);
      const list = data["players"];
      if (!isId(data["you"]) || !world || !Array.isArray(list)) {
        return null;
      }
      const players = list.map(readPlayer);
      if (players.includes(null)) {
        return null;
      }
      return { t: "welcome", you: data["you"], players, world };
    }
    case "reject": {
      const reason = data["reason"] as RejectReason;
      if (
        !REJECTS.has(reason) ||
        !shortText(data["version"]) ||
        typeof data["host"] !== "string"
      ) {
        return null;
      }
      return {
        t: "reject",
        reason,
        version: data["version"],
        host: cleanName(data["host"]),
      };
    }
    case "join": {
      const player = readPlayer(data["player"]);
      if (!player) {
        return null;
      }
      return data["back"] === true
        ? { t: "join", player, back: true }
        : { t: "join", player };
    }
    case "leave": {
      const reason = data["reason"] as LeaveReason;
      return isId(data["id"]) && LEAVES.has(reason)
        ? { t: "leave", id: data["id"], reason }
        : null;
    }
    case "kart": {
      const s = readKart(data["s"]);
      if (!isId(data["id"]) || !s) {
        return null;
      }
      const r = readProgress(data["r"]);
      return r
        ? { t: "kart", id: data["id"], s, r }
        : { t: "kart", id: data["id"], s };
    }
    case "isle": {
      return readIsle(data);
    }
    case "invite": {
      const offer = readOffer(data["offer"]);
      return offer ? { t: "invite", offer } : null;
    }
    case "answer": {
      return typeof data["yes"] === "boolean"
        ? { t: "answer", yes: data["yes"] }
        : null;
    }
    case "propose": {
      const game = data["game"];
      if (!isId(data["course"])) {
        return null;
      }
      if (game === undefined) {
        return { t: "propose", course: data["course"] };
      }
      return ARENA_GAMES.has(game as ArenaGame)
        ? { t: "propose", course: data["course"], game: game as ArenaGame }
        : null;
    }
    case "cup": {
      if (data["c"] === null) {
        return { t: "cup", c: null };
      }
      const c = readCup(data["c"]);
      return c ? { t: "cup", c } : null;
    }
    case "cup-do": {
      const a = data["a"] as CupAct;
      const course = data["course"];
      if (!CUP_ACTS.includes(a) || (a === "ask") !== isId(course)) {
        return null;
      }
      return isId(course) ? { t: "cup-do", a, course } : { t: "cup-do", a };
    }
    case "race": {
      const setup = readSetup(data["setup"]);
      return setup ? { t: "race", setup } : null;
    }
    case "go": {
      return isNumber(data["in"]) && isNumber(data["at"])
        ? { t: "go", in: data["in"], at: data["at"] }
        : null;
    }
    case "readies": {
      const n = data["n"];
      const of = data["of"];
      return Number.isInteger(n) &&
        Number.isInteger(of) &&
        (n as number) >= 0 &&
        (of as number) >= (n as number) &&
        (of as number) <= MAX_PLAYERS
        ? { t: "readies", n: n as number, of: of as number }
        : null;
    }
    case "time": {
      if (!isNumber(data["at"])) {
        return null;
      }
      return isNumber(data["h"])
        ? { t: "time", at: data["at"], h: data["h"] }
        : { t: "time", at: data["at"] };
    }
    case "ais": {
      const k = readAis(data["k"]);
      return k ? { t: "ais", k } : null;
    }
    case "use": {
      const s = readUse(data["s"]);
      const a = readAim(data["a"]);
      return s && a !== null ? { t: "use", a, s } : null;
    }
    case "used": {
      const s = readUse(data["s"]);
      const a = readAim(data["a"]);
      return isId(data["id"]) && isPower(data["p"]) && s && a !== null
        ? {
            t: "used",
            id: data["id"],
            p: data["p"],
            a,
            s,
            ...(isId(data["v"]) ? { v: data["v"] } : {}),
          }
        : null;
    }
    case "fx": {
      const fx = readFx(data["fx"]);
      return isId(data["id"]) && fx ? { t: "fx", id: data["id"], fx } : null;
    }
    case "hold": {
      return data["on"] === 0 || data["on"] === 1
        ? { t: "hold", on: data["on"] }
        : null;
    }
    case "carry": {
      const p = data["p"];
      const n = data["n"];
      const h = data["h"];
      return isId(data["id"]) &&
        (p === null || isPower(p)) &&
        Number.isInteger(n) &&
        (n as number) >= 0 &&
        (n as number) <= 9 &&
        (h === 0 || h === 1)
        ? {
            t: "carry",
            id: data["id"],
            p: p as PowerId | null,
            n: n as number,
            h,
          }
        : null;
    }
    case "erupt": {
      const b = readBombs(data["b"]);
      return isNumber(data["at"]) && data["at"] >= 0 && b
        ? { t: "erupt", at: data["at"], b }
        : null;
    }
    case "resume": {
      const s = data["s"];
      const r = readProgress(data["r"]);
      return isId(data["id"]) && isNumbers(s, 4) && r
        ? { t: "resume", id: data["id"], s: s as ResumeState, r }
        : null;
    }
    case "arena": {
      const k = data["k"];
      if (!Array.isArray(k) || k.length > GRID_MAX) {
        return null;
      }
      const karts = k.map(readArenaKart);
      if (karts.includes(null)) {
        return null;
      }
      const g = data["g"];
      return g === undefined || g === null || typeof g !== "object"
        ? { t: "arena", k: karts as ArenaKart[] }
        : { t: "arena", k: karts as ArenaKart[], g };
    }
    case "paint": {
      const c = data["c"];
      const r = data["r"];
      if (typeof c !== "string" || !PAINT_CHARS.test(c)) {
        return null;
      }
      if (r === undefined) {
        return c.length % 4 === 0 && c.length <= PAINT_CELLS_MAX * 4
          ? { t: "paint", c }
          : null;
      }
      return Number.isInteger(r) && (r as number) >= 0
        ? { t: "paint", c, r: r as number }
        : null;
    }
    case "arena-end": {
      const e = readArenaEnd(data["e"]);
      return e ? { t: "arena-end", e } : null;
    }
    case "uninvite":
    case "declined":
    case "ready":
    case "race-end": {
      return { t: data["t"] };
    }
    case "presence": {
      const presence = data["presence"] as Presence;
      return isId(data["id"]) && PRESENCES.has(presence)
        ? { t: "presence", id: data["id"], presence }
        : null;
    }
    case "look": {
      const look = readLook(data["look"]);
      return isId(data["id"]) && look
        ? { t: "look", id: data["id"], look }
        : null;
    }
    case "world": {
      const world = readWorld(data["world"]);
      return world ? { t: "world", world } : null;
    }
    case "emote": {
      const e = data["e"];
      return isId(data["id"]) && typeof e === "string" && EMOTE_IDS.has(e)
        ? { t: "emote", id: data["id"], e }
        : null;
    }
    case "ping":
    case "pong": {
      return isNumber(data["at"]) ? { t: data["t"], at: data["at"] } : null;
    }
    case "bye":
    case "close": {
      return { t: data["t"] };
    }
    default: {
      return null;
    }
  }
}

/** Rounds to some decimals (the states sent: short) */
function round(value: number, decimals: number): number {
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
}

/** A kart's state, rounded to what is worth sending */
export function packKart(
  t: number,
  x: number,
  y: number,
  z: number,
  rotation: number,
  speed: number,
  turn: number,
  flags: number
): KartState {
  return [
    Math.round(t),
    round(x, 1),
    round(y, 1),
    round(z, 1),
    round(((rotation % 360) + 360) % 360, 1),
    round(speed, 2),
    round(turn, 0),
    flags,
  ];
}
