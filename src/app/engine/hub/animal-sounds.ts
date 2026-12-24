/**
 * The island's animals heard (recorded with ElevenLabs, tools/sfx): now and then one
 * of those around the kart calls (a gull, a cow, the monkeys...), as loud as it is
 * near; the mushroom forest's treant's root-feet thud and creak at each of its steps;
 * a waterfall roars as the kart comes near it. No audio here: what to play and how
 * loud, AudioService plays it.
 */
import type { Island, IslandProp, IslandRegion } from "./island";

const ANIMALS = "assets/sfx/animals/";

/** A call: its file, its volume (0 to 1, the animal next to the kart) */
export interface AnimalCall {
  url: string;
  volume: number;
}

const call = (file: string, volume = 0.6): AnimalCall => ({
  url: ANIMALS + file + ".mp3",
  volume,
});

/** Une vraie prise choisie par le joueur (tools/sfx/game-sounds-3.json) */
const real = (file: string, volume = 0.5): AnimalCall => ({
  url: `assets/sfx/jeu/ani-${file}.mp3`,
  volume,
});

/**
 * Each species' call (carnet-catalog.ts' species): the nearest one recorded. A species
 * missing here does not call (yet)
 */
export const ANIMAL_CALLS: Record<string, AnimalCall> = {
  mouette: call("gull"),
  passereau: call("songbird", 0.45),
  pigeon: call("songbird", 0.45),
  cincle: call("songbird", 0.4),
  crabe: call("crab", 0.5),
  poisson: call("fish", 0.5),
  renard: call("fox"),
  bouquetin: call("goat"),
  goral: call("goat"),
  perroquet: call("parrot"),
  singe: call("monkey"),
  macaque: call("monkey"),
  // (quieter: heard loud on the bench)
  manchot: call("penguin", 0.35),
  grenouille: call("frog", 0.5),
  "vache-brune": call("cow"),
  "vache-noire": call("cow"),
  mouton: call("sheep"),
  canard: call("duck"),
  cochon: call("pig"),
  "chauve-souris": call("bats", 0.5),
  corbeau: real("corbeau", 0.4),
  ecureuil: real("ecureuil", 0.4),
  hibou: real("hibou"),
  crocodile: real("crocodile"),
  flamant: real("flamant", 0.4),
  renne: real("renne"),
  yack: real("yack"),
  "boeuf-musque": real("boeuf-musque"),
  loup: real("loup"),
  aigle: real("aigle", 0.45),
  "faucon-cuivre": real("faucon", 0.4),
  marmotte: real("marmotte", 0.35),
  "panda-roux": real("panda-roux", 0.4),
  grue: real("grue", 0.45),
  lagopede: real("lagopede", 0.4),
  macareux: real("macareux", 0.45),
  phoque: real("phoque"),
  rhinopitheque: real("rhinopitheque", 0.45),
  "robot-explorateur": real("robot", 0.35),
};

/** Heard this far (world px, the carnet's own radius), louder the nearer */
export const CALL_RADIUS = 220;
/** A call every this many seconds or so (min, max) */
const CALL_EVERY: readonly [number, number] = [20, 40];
/** None in reach when one is due: tried again this soon (s) */
const CALL_RETRY = 3;

/** How loud something `d` px away is heard, out to `radius` (1 next to it, 0 out of it) */
export function heardAt(d: number, radius: number): number {
  const near = Math.max(0, 1 - d / radius);
  return near * near;
}

/** An animal around the kart (carnet-detect.ts FaunaSighting): its species, where */
export interface AnimalNear {
  species: string;
  at?: { x: number; y: number };
}

/**
 * The animals' calls: one now and then (every 20 to 40 s), a species picked at
 * random among those around that call (a flock no likelier than a lone fox), its
 * nearest one heard, a little higher or lower each time
 */
export class AnimalCalls {
  private due = -1;

  constructor(private readonly random: () => number = Math.random) {}

  /** The call to play at `now` (s) with these animals around (x, y), if one is due */
  update(
    now: number,
    animals: readonly AnimalNear[],
    x: number,
    y: number
  ): { url: string; volume: number; rate: number } | null {
    if (this.due < 0) {
      this.due = now + this.wait();
    }
    if (now < this.due) {
      return null;
    }
    const nearest = new Map<string, number>();
    for (const animal of animals) {
      if (!ANIMAL_CALLS[animal.species] || !animal.at) {
        continue;
      }
      const d = Math.hypot(animal.at.x - x, animal.at.y - y);
      if (d < CALL_RADIUS && d < (nearest.get(animal.species) ?? Infinity)) {
        nearest.set(animal.species, d);
      }
    }
    if (nearest.size === 0) {
      this.due = now + CALL_RETRY;
      return null;
    }
    this.due = now + this.wait();
    const species = [...nearest.keys()];
    const picked =
      species[
        Math.min(species.length - 1, Math.floor(this.random() * species.length))
      ];
    const sound = ANIMAL_CALLS[picked];
    const volume = sound.volume * heardAt(nearest.get(picked)!, CALL_RADIUS);
    return volume > 0.01
      ? { url: sound.url, volume, rate: 0.94 + 0.12 * this.random() }
      : null;
  }

  private wait() {
    return CALL_EVERY[0] + (CALL_EVERY[1] - CALL_EVERY[0]) * this.random();
  }
}

export const TREANT_STEP = ANIMALS + "treant-step.mp3";
export const WOOD_CRACK = ANIMALS + "wood-crack.mp3";
/** A treant's steps heard this far (world px: it is big) */
export const TREANT_RADIUS = 260;

/**
 * A treant's steps: a foot down each time its legs' phase passes π/2 + kπ
 * (hub-wildlife.ts treantStride, as its shader moves them) while it walks. Gives
 * true once per step
 */
export class TreantSteps {
  private last = new Map<string, number>();

  step(key: string, phase: number, moving: number): boolean {
    const n = Math.floor((phase - Math.PI / 2) / Math.PI);
    const before = this.last.get(key);
    this.last.set(key, n);
    return before !== undefined && n !== before && moving > 0.3;
  }

  forget(key: string) {
    this.last.delete(key);
  }
}

/** A step's sounds: the thud, and the wood creaking lower, pitched anew each time */
export function treantStepSounds(
  d: number,
  random: () => number = Math.random
): { url: string; volume: number; rate: number }[] {
  const near = heardAt(d, TREANT_RADIUS);
  if (near < 0.01) {
    return [];
  }
  return [
    { url: TREANT_STEP, volume: 0.8 * near, rate: 0.92 + 0.16 * random() },
    { url: WOOD_CRACK, volume: 0.3 * near, rate: 0.75 + 0.45 * random() },
  ];
}

export const WATERFALL_TYPES = ["waterfall", "plungefall"];
/**
 * A waterfall heard this far (world px): the farther the higher its drop (its model
 * is 20 high at scale 1: a great plunging fall heard from across its gorge)
 */
export const WATERFALL_RADIUS = 200;
const WATERFALL_DROP_REACH = 2.5;
/** The farthest one looked for (the largest fall's reach) */
const WATERFALL_SEARCH = 500;

export function waterfallReach(scale: number): number {
  return Math.min(
    WATERFALL_SEARCH,
    WATERFALL_RADIUS + 20 * scale * WATERFALL_DROP_REACH
  );
}

/** Per region loaded: its props of each list of types asked */
const regionProps = new WeakMap<IslandRegion, Map<string, IslandProp[]>>();

/**
 * The props of these types around (x, y) within `radius`: only the regions loaded
 * there, their own list of those props kept with them
 */
export function propsAround(
  island: Island,
  types: readonly string[],
  x: number,
  y: number,
  radius: number
): IslandProp[] {
  const names = island.info.propTypes;
  const key = types.join(",");
  const size = island.info.region * island.info.cell;
  const found: IslandProp[] = [];
  for (
    let ry = Math.floor((y - radius) / size);
    ry <= Math.floor((y + radius) / size);
    ry++
  ) {
    for (
      let rx = Math.floor((x - radius) / size);
      rx <= Math.floor((x + radius) / size);
      rx++
    ) {
      const region = island.region(rx, ry);
      if (!region) {
        continue;
      }
      let lists = regionProps.get(region);
      if (!lists) {
        lists = new Map();
        regionProps.set(region, lists);
      }
      let props = lists.get(key);
      if (!props) {
        props = region.props.filter((p) => types.includes(names[p.type]));
        lists.set(key, props);
      }
      for (const prop of props) {
        if (Math.hypot(prop.x - x, prop.y - y) < radius) {
          found.push(prop);
        }
      }
    }
  }
  return found;
}

/** How loud the nearest waterfall around (x, y) is (0 to 1) */
export function waterfallNear(island: Island, x: number, y: number): number {
  let best = 0;
  for (const prop of propsAround(
    island,
    WATERFALL_TYPES,
    x,
    y,
    WATERFALL_SEARCH
  )) {
    const reach = waterfallReach(prop.scale);
    best = Math.max(
      best,
      Math.max(0, 1 - Math.hypot(prop.x - x, prop.y - y) / reach)
    );
  }
  return best;
}
