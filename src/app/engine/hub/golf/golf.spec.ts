import {
  type BufferGeometry,
  InstancedMesh,
  Mesh,
  Object3D,
  Scene,
} from "three";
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
import { NOOKS, nookOf } from "../progression/nooks";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { COLONEL, GOLFERS, PUTTERS, golfNpcs } from "./golf-folk";
import {
  BALL,
  BUNKERS,
  CARTS,
  CLUB,
  CURBS,
  FLAG,
  FUNNEL,
  GOLF,
  GOLF_LEVEL,
  GOLF_PLACE,
  HOLES,
  LAMPS,
  MILL,
  POND,
  RAMP_LIP,
  SIGNS,
  awayFrom,
  golfBlocks,
  golfDecks,
  golfLights,
  inGolf,
  meshZ,
} from "./golf-layout";
import {
  clothModel,
  curbsModel,
  extrasModel,
  farLawnsModel,
  landmarksModel,
  lawnsModel,
} from "./golf-models";
import { GOLF_PRIZE, GolfRound, SPIT_PACE, spitOf } from "./golf-round";
import { GolfView } from "./golf-view";

type Way = readonly (readonly number[])[];
const holeOf = (id: string) => HOLES.find((hole) => hole.id === id)!;
const deckWay = (id: string) => {
  const { line } = golfDecks().find((deck) => deck.id === id)!;
  return line.filter((_, k) => k % 3 === 0 || k === line.length - 1);
};
/** De son départ à sa coupe, puis dehors */
const PLAY: Readonly<Record<string, Way>> = {
  canard: [
    [7170, 9573],
    ...deckWay("golf-plongeoir"),
    [7420, 9491],
    holeOf("canard").cup,
    [7640, 9425],
  ],
  moulin: [
    [7650, 9430],
    ...holeOf("moulin").lanes[0],
    holeOf("moulin").cup,
    [8140, 9330],
  ],
  virage: [
    [8100, 9345],
    ...deckWay("golf-virage"),
    holeOf("virage").cup,
    [8066, 9590],
  ],
  bacs: [
    [8330, 9710],
    ...holeOf("bacs").lanes[0],
    holeOf("bacs").cup,
    [8080, 10_076],
  ],
  evier: [[8110, 10_074], [8020, 10_075], holeOf("evier").cup],
  chameau: [
    [7730, 10_049],
    ...holeOf("chameau").lanes[0],
    holeOf("chameau").cup,
    [7340, 9760],
  ],
};

describe("le Golf des Géants", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/giants_golf.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...GOLF, r: 1500 }]));
    laid = island.isWater(POND.x, POND.y);
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  beforeEach(() => {
    const bench = driving(read);
    ({ service, drivers } = bench);
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      kart.into(one, x, y) || golfBlocks(one, x, y);
  });

  /** Il suit ces points au volant ; renvoie où il s'arrête, ses sauts, ses coupes */
  const drive = (points: Way, limit = 3000, spits = false, near = 26) => {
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
    const round = new GolfRound();
    const cups: number[] = [];
    const flights: { from: number; to: number; long: number; top: number }[] =
      [];
    let left = { x: 0, y: 0, top: 0 };
    let next = 1;
    let wet = 0;
    let slow = 0;
    let ticks = 0;
    for (; ticks < limit && next < spots.length; ticks++) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      const to = spots[next];
      const after = spots[next + 1];
      if (
        Math.hypot(to.x - racer.x, to.y - racer.y) < near ||
        (after &&
          Math.hypot(after.x - racer.x, after.y - racer.y) <
            Math.hypot(after.x - to.x, after.y - to.y))
      ) {
        next++;
      }
      const goal = spots[Math.min(next, spots.length - 1)];
      const off = ((wayTo(racer, goal) - racer.rotation + 540) % 360) - 180;
      terrain.attend(racer.h);
      service.move(
        racer,
        Math.abs(off) > 28 && racer.speed > 1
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
      const event = service.updateHeight(racer);
      if (event === "takeOff") {
        left = { x: racer.x, y: racer.y, top: racer.h };
      } else if (event === "landing") {
        flights.push({
          from: left.x,
          to: racer.x,
          long: Math.hypot(racer.x - left.x, racer.y - left.y),
          top: left.top,
        });
      }
      left.top = Math.max(left.top, racer.h);
      const cup = round.tick(racer);
      if (cup >= 0) {
        cups.push(cup);
      }
      const vz = spits ? spitOf(racer) : 0;
      if (vz > 0) {
        racer.airborne = true;
        racer.airTicks = 0;
        racer.vz = vz;
        racer.accelerationLevel = Math.max(
          racer.accelerationLevel,
          4 * SPIT_PACE
        );
        left = { x: racer.x, y: racer.y, top: racer.h };
      }
      wet += !racer.airborne && island.isWater(racer.x, racer.y) ? 1 : 0;
      slow +=
        ticks > 60 &&
        Math.hypot(racer.x - racer.prevX, racer.y - racer.prevY) < 0.05
          ? 1
          : 0;
    }
    return {
      racer,
      done: next === spots.length,
      cups,
      flights,
      wet,
      slow,
      ticks,
    };
  };
  const where = ({ racer }: { racer: Racer }) =>
    `${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(1)}`;

  it("la place est libre : ni circuit, ni arène, ni défi, ni autre lieu", () => {
    for (const [x, y, r] of [
      [7560, 9500, 420],
      [8160, 9480, 420],
      [7560, 9950, 380],
      [8120, 9960, 380],
    ]) {
      expect(
        clashes(island, read, {
          x,
          y,
          r,
          own: ["golf-geants", "terriers"],
        }).filter((one) => one !== "terrier-golf"),
        `${x}, ${y}`
      ).toEqual([]);
    }
    expect(golfNpcs().map((npc) => npc.id)).toEqual([COLONEL.id]);
    expect(COLONEL.lines.length).toBe(COLONEL.linesEn.length);
  });

  it("personne, aucune lampe, aucune voiturette au milieu d'une allée", () => {
    const off: string[] = [];
    for (const { id, lanes, half } of HOLES) {
      for (const lane of lanes) {
        for (const [name, list, more] of [
          ["pancarte", SIGNS.map((s) => [s.x, s.y]), 5],
          ["voiturette", CARTS, 9],
          ["lampe", LAMPS, 3],
          ["joueur", [COLONEL, ...GOLFERS].map((s) => [s.x, s.y]), 4],
          ["balle", [[BALL.x, BALL.y]], 10],
          ["drapeau", [[FLAG.x, FLAG.y]], 5],
        ] as const) {
          for (const [x, y] of list as unknown as number[][]) {
            if (awayFrom(lane, x, y) < half + more) {
              off.push(`${name} ${x.toFixed(0)}, ${y.toFixed(0)} sur ${id}`);
            }
          }
        }
      }
    }
    for (const deck of golfDecks()) {
      for (const [x, y] of [...LAMPS, ...SIGNS.map((s) => [s.x, s.y])]) {
        if (awayFrom(deck.line, x, y) < deck.half + deck.rim + 4) {
          off.push(`${x.toFixed(0)}, ${y.toFixed(0)} sur ${deck.id}`);
        }
      }
    }
    for (const { x, y } of [COLONEL, ...GOLFERS, ...PUTTERS]) {
      if (golfBlocks({ x: x + 40, y: y + 40, h: GOLF_LEVEL }, x, y)) {
        off.push(`joueur ${x}, ${y} dans une bordure`);
      }
    }
    expect(off).toEqual([]);
    // (le défi de drift de Retro City finit à la porte du golf : la voie reste libre)
    for (const { a, b } of CURBS) {
      for (const [x, y] of [a, b]) {
        const away = awayFrom(
          [
            [7063.5, 9686.5],
            [7327.8, 9898.1],
            [7396, 9916],
          ],
          x,
          y
        );
        expect(away, `${x}, ${y}`).toBeGreaterThan(40);
      }
    }
    // (un bac de sable : jamais toute la largeur, 40 px libres au moins)
    const { lanes, half } = holeOf("bacs");
    for (const [x, y, rx] of BUNKERS) {
      expect(
        half + awayFrom(lanes[0], x, y) - rx,
        `${x}, ${y}`
      ).toBeGreaterThan(40);
    }
    expect(inGolf(GOLF_PLACE.x, GOLF_PLACE.y, 62)).toBe(true);
    expect(inGolf(6500, 9330, 62)).toBe(false);
  });

  it("le sol de l'île est celui du golf ; rien n'y pousse", () => {
    if (!laid) {
      return;
    }
    const off: string[] = [];
    const level = (x: number, y: number) => {
      if (!island.isWater(x, y)) {
        const apart = island.heightAt(x, y) - meshZ(x, y);
        if (Math.abs(apart) > 0.15) {
          off.push(`${x.toFixed(0)}, ${y.toFixed(0)} : ${apart.toFixed(2)}`);
        }
      }
    };
    for (const { lanes, green, cup } of HOLES) {
      for (const [x, y] of [...lanes.flat(), ...green, cup]) {
        level(x, y);
      }
    }
    for (const { a, b } of CURBS) {
      level(a[0], a[1]);
      level(b[0], b[1]);
    }
    for (let k = 0; k < 40; k++) {
      level(
        FUNNEL.x + Math.cos(k * 2.4) * k * 2.6,
        FUNNEL.y + Math.sin(k * 2.4) * k * 2.6
      );
    }
    for (const { x, y } of [CLUB, MILL, BALL, FLAG, COLONEL, ...GOLFERS]) {
      level(x, y);
    }
    for (const [x, y] of [...LAMPS, ...CARTS]) {
      level(x, y);
    }
    const nook = nookOf("terrier-golf")!;
    level(nook.x, nook.y);
    expect(off).toEqual([]);
    const near = propsAround(island, GOLF.x, GOLF.y, 900).filter(
      ({ x, y, type }) =>
        !["butterflies", "birds"].includes(type) &&
        HOLES.some(({ lanes, half }) =>
          lanes.some((lane) => awayFrom(lane, x, y) < half + 6)
        )
    );
    expect(near).toEqual([]);
  });

  it("les six trous se roulent, du départ à la coupe, et l'on en ressort (200cc)", () => {
    if (!laid) {
      return;
    }
    for (const [k, { id }] of HOLES.entries()) {
      const run = drive(PLAY[id]);
      expect(run.done, `${id} : ${where(run)}`).toBe(true);
      expect(run.cups, id).toEqual([k]);
      expect(run.wet, id).toBe(0);
      expect(run.slow, `${id} : arrêté`).toBeLessThan(20);
    }
  });

  it("la lèvre du plongeoir ne retient personne, même au pas", () => {
    const [x, y, z] = RAMP_LIP;
    const [ux, uy] = [Math.cos(-Math.PI / 10), Math.sin(-Math.PI / 10)];
    const at = (s: number) => [x + ux * s, y + uy * s] as const;
    for (let s = -9; s < 1; s += 0.5) {
      const [px, py] = at(s);
      // (la planche, à cet endroit)
      const h = z - 15 + 0.3 + 14.7 * ((68 + Math.min(0, s)) / 68) ** 1.25;
      expect(golfBlocks({ x: px, y: py, h }, ...at(s + 0.5)), `${s}`).toBe(
        false
      );
    }
    // (de la mare, il reste un mur)
    expect(golfBlocks({ x: at(8)[0], y: at(8)[1], h: z - 15 }, ...at(4))).toBe(
      true
    );
  });

  it("le plongeoir saute la mare ; à côté du compte, on ressort de l'eau en roulant", () => {
    if (!laid) {
      return;
    }
    const run = drive(PLAY["canard"]);
    const over = run.flights.find(({ from, to }) => from < 7360 && to > 7395);
    expect(over, JSON.stringify(run.flights)).toBeDefined();
    expect(RAMP_LIP[2] - GOLF_LEVEL).toBe(15);
    for (const [x, y] of [
      [7373, 9507],
      [7395, 9555],
      [7355, 9450],
    ]) {
      const out = drive([
        [x, y],
        [x + 50, y - 12],
        [x + 120, y - 34],
      ]);
      expect(out.done, `${x}, ${y} → ${where(out)}`).toBe(true);
    }
  });

  it("les bosses font décoller, l'Évier recrache hors de son bord", () => {
    if (!laid) {
      return;
    }
    expect(drive(PLAY["chameau"]).flights.length).toBeGreaterThan(0);
    const out = drive([...PLAY["evier"], [7600, 10_075]], 3000, true);
    expect(out.done, where(out)).toBe(true);
    const spat = out.flights.find((one) => one.top > GOLF_LEVEL + 25);
    expect(spat, JSON.stringify(out.flights)).toBeDefined();
    expect(spat!.long).toBeGreaterThan(FUNNEL.r);
  });

  it("une bordure arrête le kart, une planche ne se traverse pas dessous ; jamais coincé", () => {
    if (!laid) {
      return;
    }
    // (de l'herbe droit dans l'allée du moulin, puis dans le flanc du virage)
    const side = drive(
      [
        [7800, 9420],
        [7800, 9330],
        [7800, 9250],
      ],
      500
    );
    expect(side.done).toBe(false);
    expect(side.racer.y).toBeGreaterThan(9340);
    const under = drive(
      [
        [8290, 9250],
        [8290, 9345],
        [8290, 9430],
      ],
      500
    );
    expect(under.done).toBe(false);
    expect(under.racer.y).toBeLessThan(9320);
    // (contre la bordure, il repart en marche arrière)
    const { racer } = side;
    const y = racer.y;
    for (let k = 0; k < 90; k++) {
      terrain.attend(racer.h);
      service.move(racer, MoveAction.go_backward);
      service.rotate(racer, RotateDirection.front);
      service.updateHeight(racer);
    }
    expect(racer.y).toBeGreaterThan(y + 5);
    // (par-dessus, en l'air, on passe)
    const curb = CURBS[0];
    const at = { x: curb.a[0] + 30, y: curb.a[1] + 30 };
    expect(golfBlocks({ ...at, h: GOLF_LEVEL }, curb.a[0], curb.a[1])).toBe(
      true
    );
    expect(
      golfBlocks({ ...at, h: GOLF_LEVEL + 12 }, curb.a[0], curb.a[1])
    ).toBe(false);
  });

  it("ses chemins se roulent, de la route de Retro City à celle de la forêt, et vers les fermes", () => {
    if (!laid) {
      return;
    }
    for (const [name, x, y] of [
      ["ouest", 4870, 9262],
      ["est", 10_716, 8706],
      ["sud", 8560, 11_406],
    ] as const) {
      const road = island.info.roads.find((points) =>
        [points[0], points.at(-1)!].some(
          (p) =>
            Math.hypot(p[0] - x, p[1] - y) < 30 &&
            [points[0], points.at(-1)!].some(
              (q) => q[1] > 9600 && q[1] < 9760 && q[0] < 7900 && q[0] > 7800
            )
        )
      );
      expect(road, name).toBeDefined();
      // (la part à portée de ce qui est lu)
      const way = road!.filter(
        ([px, py]) => Math.hypot(px - GOLF.x, py - GOLF.y) < 1350
      );
      const run = drive(way, 4000);
      expect(run.done, `${name} : ${where(run)}`).toBe(true);
      expect(run.slow, name).toBeLessThan(20);
    }
  });

  it("la partie : chaque coupe une fois, les six donnent la carte", () => {
    const round = new GolfRound();
    const on = (k: number, airborne = false) => {
      const [x, y] = HOLES[k].cup;
      return { x, y, h: meshZ(x, y), airborne };
    };
    expect(round.tick(on(0, true))).toBe(-1);
    for (const k of HOLES.keys()) {
      expect(round.complete).toBe(false);
      expect(round.tick(on(k))).toBe(k);
      expect(round.tick(on(k))).toBe(-1);
    }
    expect(round.complete).toBe(true);
    expect(GOLF_PRIZE.coins).toBeGreaterThan(0);
    expect(spitOf(on(4))).toBeGreaterThan(1);
    expect(spitOf(on(0))).toBe(0);
    expect(NOOKS.filter((nook) => nook.id === "terrier-golf").length).toBe(1);
  });

  it("dessiné : de près et de loin, dans son budget, tout prêt au départ", () => {
    const count = (one: BufferGeometry) =>
      one.getAttribute("position").count / 3;
    const parts = {
      lawns: count(lawnsModel()),
      curbs: count(curbsModel(CURBS)),
      landmarks: count(landmarksModel()),
      extras: count(extrasModel()),
      cloth: count(clothModel()),
    };
    const told = JSON.stringify(parts);
    expect(parts.lawns, told).toBeLessThan(9000);
    expect(parts.curbs, told).toBeLessThan(4500);
    expect(parts.landmarks, told).toBeLessThan(3500);
    expect(parts.extras, told).toBeLessThan(8000);
    expect(count(landmarksModel(true)) + count(farLawnsModel())).toBeLessThan(
      900
    );
    const [scene, far] = [new Scene(), new Scene()];
    const round = new GolfRound();
    const view = new GolfView(scene, far, 2200, round);
    // (tout est visible au départ : préparé avec le reste)
    expect(scene.children.every((one) => one.visible)).toBe(true);
    const halos = scene.getObjectByName("golf-halos") as InstancedMesh;
    expect(halos.count).toBeGreaterThan(golfLights().length);
    const night = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    view.render(0.016, GOLF.x, GOLF.y, null, null);
    expect(halos.visible).toBe(false);
    HUB_LIGHT.uNight.value = 1;
    view.render(0.016, GOLF.x, GOLF.y, null, null);
    expect(halos.visible).toBe(true);
    expect(far.children.every((one) => !one.visible)).toBe(true);
    // (la nuit, de très loin : les repères seuls, jamais plus petits qu'à 1,4 % de la distance)
    view.render(0.016, GOLF.x + 9000, GOLF.y, null, null);
    const beacons = far.getObjectByName("golf-reperes-loin") as InstancedMesh;
    expect(beacons.visible).toBe(true);
    for (let k = 0; k < beacons.count; k++) {
      expect(beacons.instanceMatrix.array[k * 16]).toBeGreaterThan(70);
      // (au-dessus du sol, à leur place)
      expect(beacons.instanceMatrix.array[k * 16 + 14]).toBeGreaterThan(
        GOLF_LEVEL + 40
      );
    }
    expect(scene.getObjectByName("golf-reperes")!.visible).toBe(false);
    HUB_LIGHT.uNight.value = 0;
    view.render(0.016, GOLF.x + 9000, GOLF.y, null, null);
    expect(beacons.visible).toBe(false);
    view.render(0.016, GOLF.x, GOLF.y, null, null);
    HUB_LIGHT.uNight.value = night;
    // (le drapeau d'une coupe se lève devant le kart)
    const [x, y] = HOLES[0].cup;
    for (let k = 0; k < 60; k++) {
      view.render(0.05, GOLF.x, GOLF.y, null, { x, y });
    }
    const pins = scene
      .getObjectByName("golf")!
      .children.filter(
        (one) => one instanceof Mesh && one.position.z > GOLF_LEVEL + 40
      );
    expect(pins.length).toBeGreaterThan(0);
    view.render(0.016, GOLF.x + 9000, GOLF.y, null, null);
    expect(far.getObjectByName("golf-loin")!.visible).toBe(true);
    expect(scene.children.filter((one) => one.visible)).toEqual([]);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
