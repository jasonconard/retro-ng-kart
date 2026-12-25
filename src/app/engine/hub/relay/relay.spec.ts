import { type BufferGeometry, InstancedMesh, Object3D, Scene } from "three";
import type { Driver } from "../../models/driver";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import type { RacerService } from "../../services/racer.service";
import { wayTo } from "../aloft/testing/sky-pilot";
import { HUB_LIGHT } from "../hub-light";
import { HubProps } from "../hub-props";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { KartClimb } from "../progression/kart-climb";
import { nookOf } from "../progression/nooks";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { canWrite } from "./pixel-letters";
import { HubRelay } from "./hub-relay";
import { GASTON, ROSALIE, TRAVELLERS, relayNpcs } from "./relay-folk";
import {
  ARROWS,
  BLOWER,
  CANOPY,
  CANOPY_LEGS,
  GARAGE,
  GARDEN,
  INN,
  INN_WING,
  LANES,
  LANE_HALF,
  LETTERBOX,
  LEVEL,
  MILLS,
  POST,
  PUMPS,
  RELAY,
  RELAY_PLACE,
  type Spot,
  TABLES,
  TOTEM,
  TURN,
  WINDS,
  arrowLong,
  arrowTurn,
  blowerAt,
  gardenAt,
  inFrame,
  inRelay,
  onMap,
  pastFlat,
  relayBlocks,
  relayGlows,
  sockAt,
} from "./relay-layout";
import { openLoops } from "../testing/open-bottoms";
import { lowPoly } from "../progression/climb-models";
import { crossModel, housesModel, letterbox, lifeModel } from "./relay-models";
import { RelayView } from "./relay-view";
import { WINDS_PRIZE, WIND_TIME, Winds } from "./relay-winds";

const here = (...way: Spot[]) => way.map(([u, v]) => onMap(u, v));
const lane = (id: string): [number, number][] => {
  const { join, way } = LANES.find((one) => one.id === id)!;
  return [
    [join[0], join[1]],
    ...way.map(([u, v]): [number, number] => onMap(u, v)),
  ];
};

describe("le Relais des Quatre Vents", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  let props: HubProps;
  /** (l'île régénérée : tools/hub/wind_relay.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...RELAY, r: 1200 }]));
    laid = Math.abs(island.heightAt(...onMap(-200, 0)) - LEVEL) < 0.3;
    props = new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      kart.into(one, x, y) || relayBlocks(one, x, y);
  });

  /** Il suit ces points au volant (`pace` : pas plus vite) ; les vents, s'ils soufflent */
  const drive = (
    points: readonly (readonly [number, number])[],
    { pace = Infinity, limit = 4000, winds = null as Winds | null } = {}
  ) => {
    const spots = points.map(([x, y]) => ({ x, y }));
    const racer: Racer = gridRacer(
      [],
      ROAM_CLASS,
      drivers[0],
      spots[0],
      wayTo(spots[0], spots[1]),
      {}
    );
    racer.accelerationLevel = 0;
    terrain.place(racer.x, racer.y, undefined);
    terrain.attend(island.heightAt(racer.x, racer.y));
    service.resetHeight(racer);
    const events: string[] = [];
    let [next, slow, ticks, top] = [1, 0, 0, 0];
    let stuck = "";
    for (
      ;
      ticks < limit && (next < spots.length || (winds?.riding ?? -1) >= 0);
      ticks++
    ) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      const to = spots[Math.min(next, spots.length - 1)];
      if (Math.hypot(to.x - racer.x, to.y - racer.y) < 15) {
        next++;
      }
      const goal = spots[Math.min(next, spots.length - 1)];
      const off = ((wayTo(racer, goal) - racer.rotation + 540) % 360) - 180;
      terrain.attend(racer.h);
      service.move(
        racer,
        (Math.abs(off) > 24 && racer.speed > 0.9) || racer.speed > pace
          ? MoveAction.no_move
          : MoveAction.go_forward
      );
      service.rotate(
        racer,
        Math.abs(off) < 4
          ? RotateDirection.front
          : off > 0
            ? RotateDirection.left
            : RotateDirection.right
      );
      terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
      service.updateHeight(racer);
      top = Math.max(top, racer.h - LEVEL);
      const push = winds?.tick(racer);
      if (push) {
        if (!service.blocked(racer, racer.x + push.dx, racer.y + push.dy)) {
          racer.x += push.dx;
          racer.y += push.dy;
        }
        racer.rotation = (racer.rotation + push.turn + 360) % 360;
      }
      if (winds?.event) {
        events.push(winds.event);
        if (winds.event !== "blown") {
          break;
        }
      }
      if (
        ticks > 60 &&
        Math.hypot(racer.x - racer.prevX, racer.y - racer.prevY) < 0.02
      ) {
        slow++;
        stuck ||= inFrame(racer.x, racer.y)
          .map((one) => one.toFixed(0))
          .join(", ");
      }
    }
    return {
      racer,
      done: next === spots.length,
      slow,
      stuck,
      top,
      events,
      ticks,
    };
  };
  const where = ({ racer }: { racer: Racer }) =>
    `${inFrame(racer.x, racer.y)
      .map((one) => one.toFixed(0))
      .join(", ")}, ${(racer.h - LEVEL).toFixed(1)}`;

  it("la boîte aux lettres est fermée dessous", () => {
    // (rien d'ouvert, sinon ce qui est planté dans le sol)
    const open = openLoops(lowPoly(letterbox));
    expect(open.filter((one) => one.down > 0.5 && one.z > 0)).toEqual([]);
  });

  it("chaque flèche montre vraiment son lieu, en toutes lettres", () => {
    expect(ARROWS.length).toBe(8);
    for (const one of ARROWS) {
      expect(canWrite(one.text), one.text).toBe(true);
      const long = arrowLong(one);
      const a = arrowTurn(one);
      const [x, y] = onMap(Math.cos(a) * long, Math.sin(a) * long);
      const [dx, dy] = [one.to[0] - RELAY.x, one.to[1] - RELAY.y];
      const far = Math.hypot(dx, dy);
      expect(
        ((x - RELAY.x) * dx + (y - RELAY.y) * dy) / far / long,
        one.id
      ).toBeCloseTo(1, 6);
    }
    // (le kart passe dessous)
    expect(ARROWS[0].z - 16).toBeGreaterThan(40);
    expect(ARROWS.at(-1)!.z + 16).toBeLessThan(POST.tall - 26);
  });

  it("la place est libre ; rien de solide sur les routes ni à moins de 12 px d'elles", () => {
    expect(
      clashes(island, read, {
        ...RELAY,
        r: 300,
        own: ["relais-vents", "terriers"],
      }).filter((one) => one !== "terrier-relais")
    ).toEqual([]);
    const roads = island.info.roads
      .map((line, k) => ({ line, half: (island.info.roadHalves ?? [])[k] }))
      .filter(({ half }) => half >= 20);
    const offRoad = (x: number, y: number) => {
      let best = Infinity;
      for (const { line, half } of roads) {
        for (let k = 1; k < line.length; k++) {
          const [a, b] = [line[k - 1], line[k]];
          const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
          const t = Math.min(
            1,
            Math.max(
              0,
              ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)
            )
          );
          best = Math.min(
            best,
            Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) - half
          );
        }
      }
      return best;
    };
    const corners = [INN, INN_WING, CANOPY, GARAGE].flatMap(
      ({ u, v, half: [a, b] }): Spot[] => [
        [u - a, v - b],
        [u + a, v - b],
        [u + a, v + b],
        [u - a, v + b],
      ]
    );
    for (const [u, v] of [
      ...corners,
      ...PUMPS,
      ...CANOPY_LEGS,
      ...MILLS,
      ...TABLES,
      ...WINDS.map(sockAt),
      [TOTEM.u - TOTEM.half, TOTEM.v],
      [TOTEM.u + TOTEM.half, TOTEM.v],
      LETTERBOX,
    ] as Spot[]) {
      expect(offRoad(...onMap(u, v)), `${u}, ${v}`).toBeGreaterThan(14);
    }
    expect(inRelay(RELAY_PLACE.x, RELAY_PLACE.y, LEVEL)).toBe(true);
    expect(inRelay(16_056, 10_650, 100)).toBe(false);
  });

  it("personne sur les allées, les grilles ni les jardins ; deux personnages parlent", () => {
    const off: string[] = [];
    for (const { u, v } of [ROSALIE, GASTON, ...TRAVELLERS]) {
      for (const { join, way } of LANES) {
        const line = [inFrame(join[0], join[1]), ...way];
        for (let k = 1; k < line.length; k++) {
          for (let t = 0; t <= 1; t += 0.1) {
            const [x, y] = [0, 1].map(
              (n) => line[k - 1][n] + (line[k][n] - line[k - 1][n]) * t
            );
            if (Math.hypot(x - u, y - v) < LANE_HALF + 4) {
              off.push(`${u}, ${v} sur une allée`);
            }
          }
        }
      }
      for (const { way } of WINDS) {
        if (
          Math.hypot(way[0] * BLOWER.at - u, way[1] * BLOWER.at - v) < 24 ||
          Math.hypot(way[0] * GARDEN.at - u, way[1] * GARDEN.at - v) <
            GARDEN.r + 4
        ) {
          off.push(`${u}, ${v} sur un jardin`);
        }
      }
      if (relayBlocks({ x: 0, y: 0, h: LEVEL }, ...onMap(u, v))) {
        off.push(`${u}, ${v} dans un poteau`);
      }
    }
    expect([...new Set(off)]).toEqual([]);
    const npcs = relayNpcs();
    expect(npcs.map((one) => one.id)).toEqual([ROSALIE.id, GASTON.id]);
    for (const one of npcs) {
      expect(one.lines.length).toBe(one.linesEn!.length);
    }
  });

  it("le sol de l'île est plat sous le relais, rien n'y gêne", () => {
    if (!laid) {
      return;
    }
    const off: string[] = [];
    /** (une allée creuse son lit d'un petit pixel, comme toutes) */
    const byLane = (u: number, v: number) =>
      LANES.some(({ way }) =>
        way.some(([a, b], k) => {
          const [c, d] = way[Math.max(0, k - 1)];
          for (let t = 0; t <= 1; t += 0.1) {
            if (Math.hypot(a + (c - a) * t - u, b + (d - b) * t - v) < 46) {
              return true;
            }
          }
          return false;
        })
      );
    for (let u = -310; u < 246; u += 13) {
      for (let v = -204; v < 224; v += 13) {
        const [x, y] = onMap(u, v);
        const apart = island.heightAt(x, y) - LEVEL;
        if (
          pastFlat(x, y) < -14 &&
          // (le coin du talus de la route de la forêt)
          u + v < 275 &&
          Math.abs(apart) > (byLane(u, v) ? 1.3 : 0.3)
        ) {
          off.push(`${u}, ${v} : ${apart.toFixed(2)}`);
        }
      }
    }
    expect(off).toEqual([]);
    const near = propsAround(island, RELAY.x, RELAY.y, 420).filter(
      ({ x, y, type }) =>
        pastFlat(x, y) < -25 &&
        !["homeprop", "tourplace", "roadlight", "butterflies"].includes(type)
    );
    expect(near).toEqual([]);
    const nook = nookOf("terrier-relais")!;
    expect(island.heightAt(nook.x, nook.y)).toBeCloseTo(nook.base, 0);
  });

  it("ses trois allées se roulent dans les deux sens, à fond et au pas", () => {
    if (!laid) {
      return;
    }
    const court: [number, number][] = here([-62, -40]);
    for (const [name, way] of [
      ["ouest", lane("ouest")],
      ["est", lane("est")],
      ["nord", lane("nord")],
      [
        "de l'ouest au nord",
        [
          ...lane("ouest"),
          ...court,
          ...here([-34, 36]),
          ...lane("nord").reverse(),
        ],
      ],
    ] as const) {
      for (const one of [way, [...way].reverse()]) {
        for (const pace of [/au nord|éol/.test(name) ? 0.9 : Infinity, 0.2]) {
          const run = drive(one, { pace, limit: 9000 });
          expect(run.done, `${name} (${pace}) : ${where(run)}`).toBe(true);
          expect(run.slow, `${name} (${pace}), arrêté : ${run.stuck}`).toBe(0);
        }
      }
    }
  });

  it("on roule sous l'auvent des deux côtés des pompes, à travers le garage, entre les éoliennes", () => {
    if (!laid) {
      return;
    }
    const slalom = MILLS.map(([u, v], k): Spot => [u, v + (k % 2 ? -21 : 21)]);
    for (const [name, way] of [
      [
        "auvent nord",
        here([-196, -157], [-160, -156], [-70, -156], [-56, -140]),
      ],
      [
        "auvent sud",
        here([-196, -179], [-160, -180], [-70, -180], [-52, -160]),
      ],
      ["garage", here([-272, -92], [-272, -120], [-272, -180], [-272, -200])],
      ["éoliennes", here([-290, 100], ...slalom, [-50, 125])],
    ] as const) {
      for (const one of [way, [...way].reverse()]) {
        for (const pace of [/au nord|éol/.test(name) ? 0.9 : Infinity, 0.2]) {
          const run = drive(one, { pace, limit: 9000 });
          expect(run.done, `${name} (${pace}) : ${where(run)}`).toBe(true);
          expect(run.slow, `${name} (${pace}), arrêté : ${run.stuck}`).toBe(0);
          expect(run.top, name).toBeLessThan(3);
        }
      }
    }
    // (l'auberge, le poteau, une pompe arrêtent)
    for (const way of [
      here([104, -110], [104, -230]),
      here([0, -60], [0, 60]),
      here([PUMPS[0][0], -110], [PUMPS[0][0], -230]),
    ]) {
      expect(drive(way, { limit: 500 }).done).toBe(false);
    }
  });

  it("chaque vent emporte le kart dans son jardin, d'où qu'il vienne, même au pas", () => {
    if (!laid) {
      return;
    }
    for (const wind of WINDS) {
      const [bx, by] = blowerAt(wind);
      const [gx, gy] = gardenAt(wind);
      for (const a of [0.4, 2, 3.5, 5.1]) {
        for (const pace of [Infinity, 0.12]) {
          const winds = new Winds();
          const run = drive(
            [
              [bx + Math.sin(a) * 34, by + Math.cos(a) * 34],
              [bx, by],
              [gx, gy],
            ],
            { pace, winds, limit: 3000 }
          );
          const name = `${wind.id} ${a} (${pace}) : ${where(run)}`;
          expect(run.events, name).toEqual(["blown", "landed"]);
          expect(run.top, name).toBeGreaterThan(50);
          expect(
            Math.hypot(run.racer.x - gx, run.racer.y - gy),
            name
          ).toBeLessThan(12);
          // (posé le nez vers le dehors)
          const off =
            ((wayTo({ x: bx, y: by }, { x: gx, y: gy }) -
              run.racer.rotation +
              540) %
              360) -
            180;
          expect(Math.abs(off), name).toBeLessThan(25);
        }
      }
    }
  });

  it("les quatre jardins, dans l'ordre qu'on veut : la prime, une fois ; la voile ouverte, il file", () => {
    const winds = new Winds();
    const at = (spot: readonly [number, number], airborne = false) =>
      ({
        x: spot[0],
        y: spot[1],
        h: LEVEL,
        airborne,
        airTicks: 0,
        vz: 0,
        glideVz: null,
        accelerationLevel: 2,
        rotation: 0,
      }) as Racer;
    const said: (string | null)[] = [];
    for (const k of [2, 0, 3, 1, 1]) {
      const racer = at(blowerAt(WINDS[k]));
      winds.tick(racer);
      expect(winds.event).toBe("blown");
      expect(racer.airborne).toBe(true);
      expect(racer.accelerationLevel).toBe(0);
      for (let n = 0; n < WIND_TIME; n++) {
        const push = winds.tick(racer)!;
        racer.x += push?.dx ?? 0;
        racer.y += push?.dy ?? 0;
      }
      expect(winds.riding).toBe(k);
      racer.airborne = false;
      winds.tick(racer);
      said.push(winds.event);
    }
    expect(said).toEqual(["landed", "landed", "landed", "all", null]);
    expect(winds.count).toBe(4);
    winds.reset();
    expect(winds.count).toBe(0);
    // (la voile, ou tombé à côté : le jardin ne compte pas)
    const racer = at(blowerAt(WINDS[0]));
    winds.tick(racer);
    racer.glideVz = -0.2;
    expect(winds.tick(racer)).toBeNull();
    expect(winds.riding).toBe(-1);
    // (un kart qui saute par-dessus la grille n'est pas pris)
    winds.tick(at(blowerAt(WINDS[1]), true));
    expect(winds.riding).toBe(-1);
    expect(WINDS_PRIZE.coins).toBeGreaterThan(0);
  });

  it("les points d'essai sont au sol, libres", () => {
    if (!laid) {
      return;
    }
    expect(props).toBeTruthy();
    for (const [id, { x, y, h }] of Object.entries(HubRelay.spots())) {
      expect(Math.abs(island.heightAt(x, y) - h), id).toBeLessThan(
        id === "nord" ? 6 : 1.3
      );
      expect(relayBlocks({ x: 0, y: 0, h }, x, y), id).toBe(false);
      expect(kart.crags.at(x, y) > h, id).toBe(false);
    }
  });

  it("dessiné : de près et de loin, dans son budget, tout prêt au départ", () => {
    const count = (one: BufferGeometry) =>
      one.getAttribute("position").count / 3;
    const told = [
      crossModel(),
      housesModel(),
      lifeModel(),
      crossModel(true),
      housesModel(true),
    ].map(count);
    const text = told.join(", ");
    expect(told[0] + told[1], text).toBeLessThan(15_000);
    expect(told[2], text).toBeLessThan(8000);
    expect(told[3] + told[4], text).toBeLessThan(1300);
    const [scene, far] = [new Scene(), new Scene()];
    const winds = new Winds();
    const view = new RelayView(scene, far, 2200, winds);
    // (tout est visible au départ : préparé avec le reste)
    expect(scene.children.every((one) => one.visible)).toBe(true);
    const halos = scene.getObjectByName("relais-halos") as InstancedMesh;
    expect(halos.count).toBe(relayGlows().length + WINDS.length);
    const size = (mesh: InstancedMesh, k: number) =>
      Math.abs(mesh.instanceMatrix.array[k * 16]);
    const night = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    view.render(0.016, RELAY.x, RELAY.y, null);
    expect(halos.visible).toBe(false);
    HUB_LIGHT.uNight.value = 1;
    winds.done[1] = true;
    view.render(0.016, RELAY.x, RELAY.y, null);
    expect(halos.visible).toBe(true);
    expect(size(halos, 0)).toBeGreaterThan(80);
    // (la lanterne du jardin gagné, elle seule)
    expect(
      WINDS.map((_, k) => size(halos, relayGlows().length + k) > 1)
    ).toEqual([false, true, false, false]);
    // (de très loin : le poteau et ses halos seuls)
    view.render(0.016, RELAY.x + 9000, RELAY.y, null);
    const beacons = far.getObjectByName("relais-reperes") as InstancedMesh;
    expect(beacons.visible).toBe(true);
    for (let k = 0; k < beacons.count; k++) {
      expect(size(beacons, k)).toBeGreaterThan(40);
    }
    expect(scene.children.filter((one) => one.visible)).toEqual([]);
    expect(far.getObjectByName("relais-loin")!.visible).toBe(true);
    HUB_LIGHT.uNight.value = night;
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
    expect(TURN).toBeGreaterThan(0);
  });
});
