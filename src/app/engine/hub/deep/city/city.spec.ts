import { Frustum, Matrix4, type Mesh, PerspectiveCamera, Vector3 } from "three";
import type { Driver } from "../../../models/driver";
import { Difficulty } from "../../../models/rules";
import { MoveAction } from "../../../models/racer";
import { DEEP_ORIGIN } from "../deep-layout";
import { DeepView, modelGeometry } from "../deep-view";
import { benchRace, cityDrivers, deepWorld } from "./city-bench";
import {
  AQUEDUCT,
  CITY_BOOST,
  CITY_BOOSTS,
  CITY_GATES,
  CITY_HIGH,
  CITY_SHORE,
  CITY_TRACK,
  CITY_VENTS,
  FORK,
  START_ARCH,
  START_WAY,
  VENT_TOP,
  atCityStart,
  cityCourse,
  citySite,
  cityWay,
} from "./city-course";
import { CITY_MODELS } from "./city-models";
import { cityLevel, cityRoad, takesHigh } from "./city-race";
import { CityStage } from "./city-view";

const { ground } = deepWorld();
const course = cityCourse();
let drivers: Driver[] = [];

beforeAll(async () => {
  drivers = await cityDrivers();
});

/** Une course entière à cette cylindrée, le joueur conduit tout seul */
function run(cc: Difficulty, laps = 3) {
  const bench = benchRace(ground, drivers, cc, laps);
  const turns = { high: new Set<number>(), low: new Set<number>() };
  let t = 0;
  for (; t < 60 * 300; t++) {
    bench.race.tick((t * 1000) / 60);
    for (const [k, racer] of bench.racers.entries()) {
      const u = racer.x - DEEP_ORIGIN.x;
      const v = racer.y - DEEP_ORIGIN.y;
      if (Math.hypot(u - 2380, v - 842) < 40) {
        (racer.h > AQUEDUCT.floor - 4 ? turns.high : turns.low).add(k);
      }
    }
    if (bench.racers.every((racer) => racer.finishTime !== null)) {
      break;
    }
  }
  return { ...bench, turns };
}

describe("La Cité engloutie : son tracé", () => {
  it("joue vraiment avec la hauteur : 120 px entre le haut et le bas, et plusieurs montées", () => {
    const heights = CITY_TRACK.map((p) => p.h);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(120);
    let climbs = 0;
    let low = heights[0];
    let high = heights[0];
    for (const h of heights) {
      low = Math.min(low, h);
      high = Math.max(high, h);
      if (h - low > 60) {
        climbs++;
        low = high = h;
      } else if (high - h > 60) {
        low = high = h;
      }
    }
    expect(climbs).toBeGreaterThanOrEqual(2);
  });

  it("un couloir libre d'un bout à l'autre, par le bas comme par le haut", () => {
    for (const track of [CITY_TRACK, CITY_HIGH]) {
      for (const [k, p] of track.entries()) {
        const way = cityWay(track, k);
        for (const off of [-22, -11, 0, 11, 22]) {
          const u = p.u - way.y * off;
          const v = p.v + way.x * off;
          for (const dh of [-7, 0, 8]) {
            const hit = ground.hit(u, v, p.h + dh);
            expect(hit, `${k} (${Math.round(u)}, ${Math.round(v)})`).toBeNull();
          }
          expect(p.h - ground.floorAt(u, v)).toBeGreaterThan(10);
        }
      }
    }
  });

  it("deux chemins à l'aqueduc : l'un sous l'autre, séparés par le fond du canal", () => {
    const k = Math.round((FORK.from + FORK.to) / 2);
    expect(CITY_HIGH[k].h - CITY_TRACK[k].h).toBeGreaterThan(60);
    expect(CITY_HIGH.length).toBe(CITY_TRACK.length);
    expect(CITY_HIGH[0]).toEqual(CITY_TRACK[0]);
  });

  it("chaque porte à sa hauteur, dans l'ordre du tour", () => {
    expect(course.checkpoints).toHaveLength(CITY_GATES.length);
    const indexes = CITY_GATES.map(({ index }) => index);
    for (let k = 1; k < indexes.length - 1; k++) {
      expect(indexes[k]).toBeGreaterThan(indexes[k - 1]);
    }
  });

  it("ses cercles de vitesse : jamais au milieu de la route, jamais dans un mur", () => {
    for (const ring of CITY_BOOSTS) {
      const p = CITY_TRACK[ring.index];
      const off = Math.hypot(ring.u - p.u, ring.v - p.v);
      // (la moitié de la route au plus : on peut toujours passer à côté)
      expect(off).toBeGreaterThan(10);
      expect(off + CITY_BOOST.radius).toBeLessThan(34);
      const name = `${Math.round(ring.u)}, ${Math.round(ring.v)}`;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const aside = Math.cos(a) * (CITY_BOOST.radius + 3);
        const h = ring.h + Math.sin(a) * (CITY_BOOST.radius + 3);
        const u = ring.u - ring.way.y * aside;
        const v = ring.v + ring.way.x * aside;
        expect(ground.hit(u, v, h), name).toBeNull();
        expect(h, name).toBeGreaterThan(ground.floorAt(u, v));
      }
    }
  });

  it("un cercle passé pousse le kart, un cercle évité ne fait rien", () => {
    const go = (aside: number) => {
      const { race, racers } = benchRace(ground, drivers, Difficulty.cc150);
      const [player] = racers;
      const ring = CITY_BOOSTS[0];
      const { way } = ring;
      race.karts.place(player, ring.h);
      player.x = DEEP_ORIGIN.x + ring.u - way.x * 30 - way.y * aside;
      player.y = DEEP_ORIGIN.y + ring.v - way.y * 30 + way.x * aside;
      player.rotation = (Math.atan2(way.x, way.y) * 180) / Math.PI;
      player.angle = Math.atan2(way.x, way.y);
      let fastest = 0;
      for (let t = 0; t < 90; t++) {
        // (ni monter ni couler : les deux touches ensemble)
        race.karts.step(player, {
          [MoveAction.go_forward]: true,
          [MoveAction.jump]: true,
          [MoveAction.dive]: true,
        });
        fastest = Math.max(fastest, player.speed);
      }
      return { fastest, passed: race.karts.ringsPassed };
    };
    const inside = go(0);
    const beside = go(-24);
    expect(inside.passed).toBe(1);
    expect(beside.passed).toBe(0);
    expect(inside.fastest).toBeGreaterThan(beside.fastest * 1.15);
  });

  it("les objets sur la route, à la hauteur des karts", () => {
    for (const box of course.boxes) {
      expect(cityRoad(box.x, box.y)).toBe(true);
      const u = box.x - DEEP_ORIGIN.x;
      const v = box.y - DEEP_ORIGIN.y;
      expect(ground.hit(u, v, box.level!)).toBeNull();
      expect(box.level! - ground.floorAt(u, v)).toBeGreaterThan(8);
    }
  });

  it("un objet lancé garde l'étage de celui qui le lance", () => {
    const k = Math.round((FORK.from + FORK.to) / 2);
    const { u, v } = CITY_TRACK[k];
    const x = u + DEEP_ORIGIN.x;
    const y = v + DEEP_ORIGIN.y;
    const floor = ground.floorAt(u, v);
    expect(cityLevel(x, y, CITY_TRACK[k].h + 6, floor)).toBeCloseTo(
      CITY_TRACK[k].h
    );
    expect(cityLevel(x, y, CITY_HIGH[k].h - 6, floor)).toBeCloseTo(
      CITY_HIGH[k].h
    );
    expect(cityLevel(x, y, undefined, floor)).toBe(floor);
  });

  it("ses colonnes de bulles portent vers le haut, et s'arrêtent avant la surface", () => {
    for (const { u, v } of CITY_VENTS) {
      const out = { x: 0, y: 0, h: 0 };
      ground.current(u, v, -150, out);
      expect(out.h).toBeGreaterThan(0.3);
      out.h = 0;
      ground.current(u, v, VENT_TOP + 2, out);
      expect(out.h).toBeLessThan(0.05);
    }
  });

  it("se lance de la plage et du fond, chacun seul", () => {
    expect(atCityStart(START_ARCH.u, START_ARCH.v)).toBe(true);
    expect(atCityStart(START_WAY.u, START_WAY.v)).toBe(true);
    expect(ground.hit(START_WAY.u, START_WAY.v, -195)).toBeNull();
    expect(citySite(CITY_SHORE.h)).toMatchObject({
      id: course.id,
      kind: "race",
    });
    expect(course.solo).toBe(true);
  });
});

describe("La Cité engloutie : ses adversaires", () => {
  it.each([
    ["50cc", Difficulty.cc50, 40, 70],
    ["100cc", Difficulty.cc100, 35, 60],
    ["150cc", Difficulty.cc150, 30, 52],
    ["200cc", Difficulty.cc200, 20, 36],
  ])(
    "%s : tous finissent trois tours, sans choc, sans repêchage",
    (_name, cc, least, most) => {
      const { racers, events, carried, turns } = run(cc);
      for (const racer of racers) {
        expect(racer.finishTime, racer.name).not.toBeNull();
        const lap = racer.finishTime! / 3000;
        expect(lap).toBeGreaterThan(least);
        expect(lap).toBeLessThan(most);
      }
      expect(events.bump).toBe(0);
      expect(carried).toEqual([]);
      // (les deux étages de l'aqueduc servent)
      expect(turns.high.size).toBeGreaterThan(1);
      expect(turns.low.size).toBeGreaterThan(1);
    },
    30_000
  );

  it("chacun change de chemin d'un tour à l'autre", () => {
    const picks = Array.from({ length: 8 }, (_, k) =>
      [0, 1, 2].map((turn) => takesHigh(k, turn))
    );
    expect(picks.flat().filter(Boolean).length).toBeGreaterThan(6);
    expect(picks.flat().filter((high) => !high).length).toBeGreaterThan(6);
  });

  it("un joueur resté au fond, moteur coupé, est ramené sur la route par sa méduse", () => {
    const { race, racers, carried } = benchRace(
      ground,
      drivers,
      Difficulty.cc200
    );
    race.selfDriven = false;
    const player = racers[0];
    for (let t = 0; t < 60 * 4; t++) {
      race.tick((t * 1000) / 60);
    }
    // (hors de la route, loin de tout)
    player.x = DEEP_ORIGIN.x + 1990;
    player.y = DEEP_ORIGIN.y + 760;
    player.h = player.prevH = -180;
    let seen = false;
    for (let t = 60 * 4; t < 60 * 30 && carried.length === 0; t++) {
      race.tick((t * 1000) / 60);
    }
    for (let t = 60 * 30; t < 60 * 40; t++) {
      race.tick((t * 1000) / 60);
      seen ||= race.carried.includes(player);
    }
    expect(carried.length).toBeGreaterThan(0);
    expect(seen || race.carried.length === 0).toBe(true);
    expect(cityRoad(player.x, player.y)).toBe(true);
  });
});

describe("La Cité engloutie : ce qu'on en voit", () => {
  it("ses modèles et ses balises tiennent dans leur budget de triangles", () => {
    for (const kind of Object.keys(CITY_MODELS)) {
      const count = modelGeometry(kind, 5).getAttribute("position").count / 3;
      expect(count, kind).toBeLessThan(4000);
    }
    const view = new DeepView();
    while (!view.build(50)) {
      // (sculpté d'un trait)
    }
    const before = view.group.children.length;
    const stage = new CityStage(view);
    while (!stage.build()) {
      // (étape par étape, comme en jeu)
    }
    const added = view.group.children.slice(before);
    let triangles = 0;
    for (const mesh of added) {
      const { geometry } = mesh as unknown as {
        geometry: { getAttribute(name: string): { count: number } };
      };
      triangles += geometry.getAttribute("position").count / 3;
    }
    // (huit cercles de vitesse compris, cachés de loin : seuls un ou deux se voient)
    expect(added.length).toBeLessThan(34);
    expect(triangles).toBeLessThan(40_000);
    // (hors de la course : le fil, l'ombre et les méduses cachés)
    expect(added.filter((mesh) => !mesh.visible)).toHaveLength(6);
    // Ce que la caméra voit de la route, d'un bout à l'autre (les karts en plus)
    view.group.updateMatrixWorld(true);
    let most = 0;
    for (let k = 0; k < CITY_TRACK.length; k += 24) {
      const way = cityWay(CITY_TRACK, k);
      const { u, v, h } = CITY_TRACK[k];
      const camera = new PerspectiveCamera(75, 16 / 9, 1, 5000);
      camera.up.set(0, 0, 1);
      const x = DEEP_ORIGIN.x + u;
      const y = -(DEEP_ORIGIN.y + v);
      camera.position.set(x - way.x * 32, y + way.y * 32, h + 14);
      camera.lookAt(x + way.x * 40, y - way.y * 40, h);
      camera.updateMatrixWorld(true);
      view.update(0.016, camera.position, new Vector3(x, y, h), 1, 60);
      stage.update(camera.position, 0.016, 1, null);
      const seen = new Frustum().setFromProjectionMatrix(
        new Matrix4().multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse
        )
      );
      let drawn = 0;
      for (const one of view.group.children) {
        const { geometry } = one as Mesh;
        if (
          one.visible &&
          geometry &&
          (!one.frustumCulled || seen.intersectsObject(one))
        ) {
          drawn += geometry.getAttribute("position").count / 3;
        }
      }
      most = Math.max(most, drawn);
    }
    expect(most).toBeLessThan(115_000);
  });
});
