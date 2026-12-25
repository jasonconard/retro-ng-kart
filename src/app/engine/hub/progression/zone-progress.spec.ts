import {
  CARNET_PLACES,
  CARNET_REGIONS,
  CARNET_SPECIES,
} from "../carnet/carnet-catalog";
import { PLACE_HINTS } from "../carnet/place-hints";
import { countedInZone, speciesZones } from "../carnet/species-zones";
import { CHALLENGES } from "../challenges/challenge-catalog";
import { BOSSES } from "../boss/boss-catalog";
import {
  ProgressSave,
  ZONE_COVERS,
  ZoneId,
  islandState,
  zoneChallenges,
  zoneState,
} from "./zone-progress";

const NOTHING: ProgressSave = {
  medals: {},
  places: {},
  species: {},
  beaten: [],
};
const ZONES = CARNET_REGIONS.map((region) => region.id);

describe("zone progress", () => {
  it("places every animal in a zone at least, once each", () => {
    for (const kind of CARNET_SPECIES) {
      const zones = speciesZones(kind);
      expect(zones.length, kind.id).toBeGreaterThan(0);
      expect(new Set(zones).size, kind.id).toBe(zones.length);
      zones.forEach((zone) => expect(ZONES, kind.id).toContain(zone));
    }
    const counted = new Set(ZONES.flatMap((z) => countedInZone(z)));
    expect(counted.size).toBe(
      CARNET_SPECIES.filter((kind) => !kind.curiosity).length
    );
  });

  it("gives every zone a picture, every place a hint that keeps its name", () => {
    for (const zone of ZONES) {
      expect(CARNET_PLACES.some((p) => p.id === ZONE_COVERS[zone])).toBe(true);
    }
    for (const place of CARNET_PLACES) {
      const hint = PLACE_HINTS[place.id];
      expect(hint, place.id).toBeTruthy();
      expect(hint.length, place.id).toBeLessThanOrEqual(40);
      expect(hint.toLowerCase()).not.toContain(place.name.toLowerCase());
    }
    for (const id of Object.keys(PLACE_HINTS)) {
      expect(
        CARNET_PLACES.some((p) => p.id === id),
        id
      ).toBe(true);
    }
  });

  it("spreads every challenge and every boss over the zones", () => {
    const all = ([...ZONES, "ecole"] as ZoneId[]).flatMap((z) =>
      zoneChallenges(z)
    );
    CHALLENGES.forEach((c) => expect(all, c.id).toContain(c));
    expect(
      ZONES.reduce((n, z) => n + zoneState(z, NOTHING).boss.total, 0)
    ).toBe(BOSSES.filter((boss) => ZONES.includes(boss.zone)).length);
  });

  it("goes from 0 to 100 %, only once all of it is done", () => {
    expect(zoneState("nord", NOTHING).percent).toBe(0);
    const full = {
      medals: Object.fromEntries(zoneChallenges("nord").map((c) => [c.id, 1])),
      places: Object.fromEntries(CARNET_PLACES.map((p) => [p.id, {}])),
      species: Object.fromEntries(CARNET_SPECIES.map((s) => [s.id, {}])),
      beaten: BOSSES.map((boss) => boss.id),
    };
    const state = zoneState("nord", full);
    expect(state.percent).toBe(100);
    expect(state.medals).toEqual({
      found: state.challenges.total,
      total: state.challenges.total * 3,
    });
    const one = countedInZone("nord")[0].id;
    const species = { ...full.species };
    delete species[one];
    expect(zoneState("nord", { ...full, species }).percent).toBeLessThan(100);
  });

  it("compte l'île entière : tout ce que ses zones ont", () => {
    const states = CARNET_REGIONS.map((region) =>
      zoneState(region.id, NOTHING)
    );
    const island = islandState(states);
    expect(island.percent).toBe(0);
    expect(island.challenges.total).toBe(
      states.reduce((sum, state) => sum + state.challenges.total, 0)
    );
    const full = {
      medals: Object.fromEntries(CHALLENGES.map((c) => [c.id, 1])),
      places: Object.fromEntries(CARNET_PLACES.map((p) => [p.id, {}])),
      species: Object.fromEntries(CARNET_SPECIES.map((s) => [s.id, {}])),
      beaten: BOSSES.map((boss) => boss.id),
    };
    expect(
      islandState(CARNET_REGIONS.map((region) => zoneState(region.id, full)))
        .percent
    ).toBe(100);
  });
});
