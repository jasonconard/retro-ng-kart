import type { CarnetRegionId } from "../carnet/carnet-catalog";
import { CARNET_PLACES, inRegion } from "../carnet/carnet-catalog";
import { countedInZone } from "../carnet/species-zones";
import { BOSSES } from "../boss/boss-catalog";
import { CHALLENGES, Challenge } from "../challenges/challenge-catalog";
import { LESSON_CHALLENGES } from "../prelude/prelude-catalog";
import { EXAM_CHALLENGES } from "../school/exam-specs";

/**
 * L'avancement de l'île zone par zone (le menu Progression) : ce qu'il y a à faire dans
 * une zone, ce qui est fait. Des règles pures, sans écran.
 */

/** Les cartes du menu : les zones du carnet, et le prélude et l'école, sans carnet */
export type ZoneId = CarnetRegionId | "prelude" | "ecole";

export interface Tally {
  found: number;
  total: number;
}

export interface ZoneState {
  /** Les défis avec une médaille (bronze au moins) */
  challenges: Tally;
  /** Les médailles gagnées, trois par défi */
  medals: Tally;
  places: Tally;
  fauna: Tally;
  boss: Tally;
  /** 0..100 : la part de tout ce qui précède (les défis, pas chaque médaille) */
  percent: number;
}

/** Ce que l'avancement lit de la partie */
export interface ProgressSave {
  medals: Readonly<Record<string, number>>;
  places: Readonly<Record<string, unknown>>;
  species: Readonly<Record<string, unknown>>;
  beaten: readonly string[];
}

/** Le lieu dont l'image habille la carte d'une zone */
export const ZONE_COVERS: Record<CarnetRegionId, string> = {
  ville: "retro-city",
  campagne: "moulins",
  sakura: "temple-sakura",
  bambou: "bambouseraie",
  nord: "champignons",
  toundra: "toundra-camp",
  montagne: "frost-peak",
  volcan: "lava-works",
  basalte: "basalte-marches",
  gres: "gres-belvedere",
  desert: "oasis",
  sud: "marais",
  cote: "phares",
};

export function zoneChallenges(zone: ZoneId): readonly Challenge[] {
  return zone === "prelude"
    ? LESSON_CHALLENGES
    : zone === "ecole"
      ? EXAM_CHALLENGES
      : CHALLENGES.filter((challenge) => challenge.region === zone);
}

const count = (ids: readonly string[], done: (id: string) => boolean) => ({
  found: ids.filter(done).length,
  total: ids.length,
});

/** Le pourcentage : 100 seulement quand tout y est */
export function percentOf(tallies: readonly Tally[]): number {
  const total = tallies.reduce((sum, tally) => sum + tally.total, 0);
  const found = tallies.reduce((sum, tally) => sum + tally.found, 0);
  return total > 0 ? Math.floor((found / total) * 100 + 1e-9) : 0;
}

/**
 * L'île entière, l'école comprise, sans le prélude : LE pourcentage de l'île, le même au
 * menu Progression, à côté de la carte et en jeu
 */
export function islandState(states: readonly ZoneState[]) {
  const sum = (key: "challenges" | "places" | "fauna" | "boss") =>
    states.reduce<Tally>(
      (all, state) => ({
        found: all.found + state[key].found,
        total: all.total + state[key].total,
      }),
      { found: 0, total: 0 }
    );
  const challenges = sum("challenges");
  return {
    challenges,
    percent: percentOf([challenges, sum("places"), sum("fauna"), sum("boss")]),
  };
}

export function zoneState(zone: ZoneId, save: ProgressSave): ZoneState {
  const ids = zoneChallenges(zone).map((challenge) => challenge.id);
  const region = zone === "prelude" || zone === "ecole" ? null : zone;
  const challenges = count(ids, (id) => save.medals[id] > 0);
  const places = count(
    region
      ? CARNET_PLACES.filter((place) => inRegion(place, region)).map(
          (place) => place.id
        )
      : [],
    (id) => !!save.places[id]
  );
  const fauna = count(
    region ? countedInZone(region).map((kind) => kind.id) : [],
    (id) => !!save.species[id]
  );
  const boss = count(
    BOSSES.filter((one) => one.zone === region).map((one) => one.id),
    (id) => save.beaten.includes(id)
  );
  return {
    challenges,
    medals: {
      found: ids.reduce((sum, id) => sum + (save.medals[id] ?? 0), 0),
      total: ids.length * 3,
    },
    places,
    fauna,
    boss,
    percent: percentOf([challenges, places, fauna, boss]),
  };
}
