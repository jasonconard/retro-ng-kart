/**
 * Le banc des défis : l'île entière, son sol comme en jeu (HubService : tremplins des
 * défis, îlots, sentier miniature) et la vraie conduite, hors du navigateur. Pour les
 * outils qui mesurent et contrôlent les parcours (measure-times.ts, audit.ts).
 */
import "@angular/compiler";
import { Injector } from "@angular/core";
import { readFileSync } from "node:fs";
import { Driver } from "../../src/app/engine/models/driver";
import { AudioService } from "../../src/app/engine/services/audio.service";
import { CircuitService } from "../../src/app/engine/services/circuit.service";
import { ControlsService } from "../../src/app/engine/services/controls.service";
import { DriverService } from "../../src/app/engine/services/driver.service";
import { RacerService } from "../../src/app/engine/services/racer.service";
import { HubAloft } from "../../src/app/engine/hub/aloft/hub-aloft";
import { challengeRamps } from "../../src/app/engine/hub/challenges/hub-challenge-courses";
import { courseTreatStrips } from "../../src/app/engine/hub/challenges/course-treats";
import { CleanPilot } from "../../src/app/engine/hub/challenges/testing/clean-pilot";
import { CLIMB_WALLS } from "../../src/app/engine/hub/progression/climb-places";
import {
  CLIMB_SITES,
  siteCrags,
} from "../../src/app/engine/hub/progression/climb-sites";
import { CragGround } from "../../src/app/engine/hub/progression/climber";
import { wallCrags } from "../../src/app/engine/hub/progression/kart-climb";
import { TunnelTerrain } from "../../src/app/engine/hub/hub-tunnels";
import type { IslandStrip } from "../../src/app/engine/hub/island";
import { loadGround } from "./tool-ground";

/** Le pilote moyen du jeu : 4 en vitesse et en accélération, 3 ailleurs */
export const PILOT = "hat-trick";

/** Autour d'un tracé (px) */
const AROUND = 500;

export async function bench() {
  const { island, ground } = await loadGround();
  const injector = Injector.create({
    providers: [
      { provide: AudioService, useValue: { playSound() {}, stopSound() {} } },
      { provide: CircuitService, useValue: {} },
      {
        provide: ControlsService,
        useValue: { gamepad: { rumble() {} } },
      },
      { provide: DriverService },
      { provide: RacerService },
    ],
  });
  const service = injector.get(RacerService);
  const drivers = injector.get(DriverService);
  const crags = new CragGround();
  crags.set("parois", wallCrags(CLIMB_WALLS));
  crags.set("lieux", CLIMB_SITES.flatMap(siteCrags));
  const own = island.info.platforms ?? [];
  /** Le sol avec ces tremplins (un tracé qu'on essaie : les siens) */
  const withRamps = (ramps: IslandStrip[]) => {
    island.info.platforms = [...own, ...ramps, ...HubAloft.surfaces()];
    const terrain = new TunnelTerrain(island);
    // (les rochers à grimper arrêtent le kart, comme en jeu)
    terrain.crags = crags;
    service.terrain = terrain;
    return terrain;
  };
  /** Les tremplins du jeu : ceux des défis, les plaisirs de leurs parcours */
  /** (`but` : sans les plaisirs de ce défi, qu'on repose) */
  const ownRamps = (but?: string) => [
    ...challengeRamps(),
    ...courseTreatStrips((id) => id !== but),
  ];
  /** Seules les plateformes autour de ce tracé comptent : bien plus vite conduit */
  const nearTo = (path: readonly (readonly [number, number])[]) => {
    const [xs, ys] = [path.map(([x]) => x), path.map(([, y]) => y)];
    const box = [
      Math.min(...xs) - AROUND,
      Math.min(...ys) - AROUND,
      Math.max(...xs) + AROUND,
      Math.max(...ys) + AROUND,
    ];
    const set = (service.terrain as TunnelTerrain).platforms as unknown as {
      ready: { x0: number; y0: number; x1: number; y1: number }[];
    };
    set.ready = set.ready.filter(
      (d) => d.x1 > box[0] && d.y1 > box[1] && d.x0 < box[2] && d.y0 < box[3]
    );
  };
  /** Les tremplins de ce défi, là pendant qu'on le court (hub-platforms.ts `only`) */
  const play = (id: string) => {
    (service.terrain as TunnelTerrain).platforms!.playing = id;
  };
  const terrain = withRamps(ownRamps());
  const data = JSON.parse(
    readFileSync("src/assets/json/gamedata.json", "utf8")
  ) as { drivers: { id: string }[] };
  const driver = (id = PILOT) =>
    Driver.fromJson(data.drivers.find((d) => d.id === id) as never);
  const pilot = (id = PILOT) =>
    new CleanPilot(
      service,
      drivers,
      service.terrain as TunnelTerrain,
      driver(id)
    );
  return {
    island,
    ground,
    terrain,
    service,
    drivers,
    pilot,
    withRamps,
    ownRamps,
    nearTo,
    play,
  };
}
