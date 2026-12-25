import { type BufferGeometry, Mesh, Object3D, Scene } from "three";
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
import { NOOKS } from "../progression/nooks";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { Canopy } from "./canopy";
import { RINGER, VILLAGERS, canopyNpcs } from "./canopy-folk";
import {
  BELLS,
  CABINS,
  CANOPY,
  CANOPY_LEVEL,
  CANOPY_PLACE,
  GIANTS,
  HOARD,
  RINGS,
  SLIDE,
  SPIRAL,
  TRAILS,
  WALK_RIM,
  WALK_Z,
  canopyBlocks,
  canopyDecks,
  inCanopy,
  nearest,
  walkOf,
} from "./canopy-layout";
import {
  bellModel,
  cabinsModel,
  farModels,
  giantsModel,
  overWay,
  owlBody,
  owlHead,
  smallModel,
} from "./canopy-models";
import { CHIME_TIME, CanopyRound, SLIDE_PACE } from "./canopy-round";
import { headTurn } from "./canopy-view";

type Way = readonly (readonly number[])[];

describe("Hautebranche, le village perché", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/canopy_village.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([
      { ...CANOPY, r: 1300 },
      { x: 13_600, y: 10_600, r: 900 },
    ]));
    laid =
      Math.abs(island.heightAt(CANOPY.x - 235, CANOPY.y + 40) - CANOPY_LEVEL) <
        0.2 && island.waterDepth(CANOPY.x + 176, CANOPY.y + 122) > 0;
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      kart.into(one, x, y) || canopyBlocks(one, x, y);
  });

  const place = (at: readonly number[], to: readonly number[]) => {
    const [from, goal] = [at, to].map(([x, y]) => ({ x, y }));
    const racer: Racer = gridRacer(
      [],
      ROAM_CLASS,
      drivers[0],
      from,
      wayTo(from, goal),
      {}
    );
    racer.accelerationLevel = 0;
    const h = at[2] ?? island.heightAt(racer.x, racer.y);
    terrain.place(racer.x, racer.y, at[2]);
    terrain.attend(h);
    service.resetHeight(racer);
    return racer;
  };

  /** Il suit ces points au volant ; `pace` : sa part de gaz (1 : à fond) */
  const drive = (
    points: Way,
    {
      limit = 9000,
      pace = 1,
      near = 26,
    }: { limit?: number; pace?: number; near?: number } = {}
  ) => {
    // (un point tous les 6 px : il vise toujours un peu plus loin sur sa route)
    const spots = points.slice(1).flatMap(([x, y], k) => {
      const [ax, ay] = points[k];
      const cuts = Math.max(1, Math.round(Math.hypot(x - ax, y - ay) / 6));
      return Array.from({ length: cuts }, (_, i) => ({
        x: ax + ((x - ax) * (i + 1)) / cuts,
        y: ay + ((y - ay) * (i + 1)) / cuts,
      }));
    });
    const racer = place(points[0], points[1]);
    const village = new Canopy();
    const top = 2.6 * racer.difficulty;
    const events: string[] = [];
    let next = 0;
    let slow = 0;
    let stuck = "";
    let high = 0;
    let flights = 0;
    let fell = 0;
    let fast = 0;
    let wet = 0;
    let ticks = 0;
    for (; ticks < limit && next < spots.length; ticks++) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      for (let k = next; k < Math.min(spots.length, next + 6); k++) {
        if (Math.hypot(spots[k].x - racer.x, spots[k].y - racer.y) < near) {
          next = k + 1;
        }
      }
      const goal = spots[Math.min(next + 1, spots.length - 1)];
      const off = ((wayTo(racer, goal) - racer.rotation + 540) % 360) - 180;
      terrain.attend(racer.h);
      if (pace < 1) {
        racer.accelerationLevel = Math.min(racer.accelerationLevel, top * pace);
      }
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
      const before = racer.h;
      const event = service.updateHeight(racer);
      flights += event === "takeOff" ? 1 : 0;
      fell = Math.max(fell, before - racer.h);
      const rung = village.tick(racer, top);
      if (rung) {
        events.push(rung);
      }
      high = Math.max(high, racer.h);
      fast = Math.max(fast, racer.accelerationLevel / top);
      wet += !racer.airborne && island.isWater(racer.x, racer.y) ? 1 : 0;
      if (
        ticks > 60 &&
        Math.hypot(racer.x - racer.prevX, racer.y - racer.prevY) < 0.02
      ) {
        slow++;
        stuck ||= `${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(1)}`;
      }
    }
    return {
      racer,
      done: next === spots.length,
      village,
      events,
      flights,
      fell,
      fast,
      slow,
      stuck,
      high,
      wet,
      ticks,
    };
  };
  const where = (run: { racer: Racer; stuck: string; ticks: number }) =>
    `${(run.racer.x - CANOPY.x).toFixed(0)}, ${(run.racer.y - CANOPY.y).toFixed(0)}, ${run.racer.h.toFixed(1)} (${run.stuck}) en ${run.ticks}`;

  const every = (line: Way, n = 2): Way =>
    line.filter((_, k) => k % n === 0 || k === line.length - 1);
  /** Un arc d'anneau, d'un point à l'autre, dans le sens des aiguilles (carte) */
  const round = (n: number, from: number, to: number): Way => {
    const { x, y, r } = RINGS[n];
    const cuts = Math.max(2, Math.round((Math.abs(to - from) * r) / 18));
    return Array.from({ length: cuts + 1 }, (_, k) => {
      const a = from + ((to - from) * k) / cuts;
      return [
        CANOPY.x + x + Math.cos(a) * r,
        CANOPY.y + y + Math.sin(a) * r,
        WALK_Z,
      ];
    });
  };
  const angle = (n: number, [x, y]: readonly number[]) =>
    Math.atan2(y - CANOPY.y - RINGS[n].y, x - CANOPY.x - RINGS[n].x);
  const clockwise = (n: number, a: readonly number[], b: readonly number[]) => {
    const from = angle(n, a);
    let to = angle(n, b);
    while (to <= from + 0.05) {
      to += Math.PI * 2;
    }
    return round(n, from, to);
  };
  const line = (id: string) => walkOf(id).line;
  const ends = (id: string) => [line(id)[0], line(id).at(-1)!] as const;
  const back = (way: Way): Way => [...way].reverse();
  const END = SLIDE.line.at(-1)!;

  /** Du sol à la spirale, l'anneau du hibou, la passerelle du nord, le guet, le toboggan */
  const through = (): Way => [
    [CANOPY.x - 90, CANOPY.y + 122],
    ...every(line("spirale")),
    ...clockwise(0, ends("spirale")[1], ends("nord")[0]).slice(1),
    ...every(line("nord")).slice(1),
    ...clockwise(1, ends("nord")[1], ends("toboggan")[0]).slice(1),
    ...every(SLIDE.line).slice(1),
    [END[0] + 40, END[1] - 34],
  ];
  /** La boucle d'en haut par le pont de corde, puis le toboggan : les sept cloches */
  const chime = (): Way => [
    [CANOPY.x - 90, CANOPY.y + 122],
    ...every(line("spirale")),
    ...clockwise(0, ends("spirale")[1], ends("nord")[0]).slice(1),
    ...every(line("nord")).slice(1),
    // (par l'ouest du tronc : l'est mène au toboggan)
    ...back(clockwise(1, ends("sud")[0], ends("nord")[1])).slice(1),
    ...every(line("sud")).slice(1),
    ...every(line("corde")).slice(1),
    ...every(line("retour")).slice(1),
    ...clockwise(0, ends("retour")[1], ends("nord")[0]).slice(1),
    ...every(line("nord")).slice(1),
    ...clockwise(1, ends("nord")[1], ends("toboggan")[0]).slice(1),
    ...every(SLIDE.line).slice(1),
    [END[0] + 40, END[1] - 34],
  ];

  it("la place est libre : ni circuit, ni arène, ni défi, ni autre lieu", () => {
    for (const [dx, dy, r] of [
      [0, 0, 420],
      [400, 40, 330],
      [-330, -100, 150],
      [60, 900, 60],
      [700, -700, 60],
    ]) {
      expect(
        clashes(island, read, {
          x: CANOPY.x + dx,
          y: CANOPY.y + dy,
          r,
          own: ["village-perche", "terriers"],
        }).filter((one) => one !== "terrier-perche"),
        `${dx}, ${dy}`
      ).toEqual([]);
    }
    expect(canopyNpcs().map((npc) => npc.id)).toEqual([RINGER.id]);
    expect(RINGER.lines.length).toBe(RINGER.linesEn.length);
    expect(inCanopy(CANOPY_PLACE.x, CANOPY_PLACE.y, CANOPY_LEVEL)).toBe(true);
    expect(inCanopy(CANOPY.x, CANOPY.y + 900, CANOPY_LEVEL)).toBe(false);
  });

  it("on monte et on ressort par le toboggan, à fond comme au pas", () => {
    if (!laid) {
      return;
    }
    for (const pace of [1, 0.5, 0.2, 0.08]) {
      const run = drive(through(), { pace, limit: 40_000 });
      expect(run.done, `${pace} : ${where(run)}`).toBe(true);
      expect(run.slow, `${pace} : ${run.stuck}`).toBe(0);
      expect(run.high, `${pace}`).toBeGreaterThan(WALK_Z);
      expect(run.high, `${pace}`).toBeLessThan(WALK_Z + 8);
      // (jamais tombé d'une passerelle)
      expect(run.fell, `${pace}`).toBeLessThan(3);
    }
  });

  it("on redescend par la spirale et on remonte le toboggan, à fond comme au pas", () => {
    if (!laid) {
      return;
    }
    for (const pace of [1, 0.2, 0.08]) {
      const run = drive(back(through()), { pace, limit: 40_000 });
      expect(run.done, `${pace} : ${where(run)}`).toBe(true);
      expect(run.slow, `${pace} : ${run.stuck}`).toBe(0);
      expect(run.fell, `${pace}`).toBeLessThan(3);
    }
  });

  it("les sept cloches sonnent dans le temps, sans courir ; trop lent, elles se taisent", () => {
    if (!laid) {
      return;
    }
    const run = drive(chime(), { limit: 20_000 });
    expect(run.done, where(run)).toBe(true);
    expect(run.events.at(-1), `${run.events} ${run.ticks}`).toBe("gagne");
    expect(run.events.length).toBe(BELLS.length);
    // (de la marge : bien moins que le temps donné)
    expect(run.ticks, `${run.ticks}`).toBeLessThan(CHIME_TIME * 0.75);
    expect(run.fast, "le toboggan entraîne").toBeGreaterThan(1.02);
    expect(run.fast).toBeLessThan(SLIDE_PACE + 0.2);
    const slow = drive(chime(), { limit: 40_000, pace: 0.12 });
    expect(slow.done, where(slow)).toBe(true);
    expect(slow.slow, slow.stuck).toBe(0);
    expect(slow.events).toContain("perdu");
  });

  it("le carillon : chaque cloche une fois, tout s'éteint à la fin du temps", () => {
    const game = new CanopyRound();
    const at = (k: number) => ({ x: BELLS[k].x, y: BELLS[k].y, h: BELLS[k].z });
    expect(game.tick(at(3))).toBe("sonne");
    expect(game.tick(at(3))).toBeNull();
    const nowhere = { x: 0, y: 0, h: 0 };
    let lost = 0;
    for (let k = 0; k < CHIME_TIME; k++) {
      lost += game.tick(nowhere) === "perdu" ? 1 : 0;
    }
    expect(lost).toBe(1);
    expect(game.count).toBe(0);
    const said = BELLS.map((_, k) => game.tick(at(k)));
    expect(said.at(-1)).toBe("gagne");
    expect(game.complete).toBe(true);
    for (let k = 0; k < CHIME_TIME + 5; k++) {
      expect(game.tick(nowhere)).toBeNull();
    }
    // (une cloche de la spirale ne sonne pas depuis l'autre étage)
    for (const [k, a] of BELLS.entries()) {
      for (const [n, b] of BELLS.entries()) {
        if (k !== n) {
          expect(
            Math.hypot(a.x - b.x, a.y - b.y) > a.half + b.half ||
              Math.abs(a.z - b.z) > 28
          ).toBe(true);
        }
      }
    }
  });

  it("les garde-corps : partout où l'on tomberait, aucun en travers d'une voie", () => {
    const off: string[] = [];
    for (const { id, half, line: way, rails } of canopyDecks()) {
      for (let k = 0; k + 1 < way.length; k++) {
        if (way[k][2] < CANOPY_LEVEL + 3) {
          continue;
        }
        const run = rails.find(([a, b]) => k >= a && k < b);
        for (const [s, bit] of [
          [1, 1],
          [-1, 2],
        ]) {
          if (run && run[2] & bit) {
            continue;
          }
          // (ouvert : une autre passerelle doit être là, à la même hauteur)
          const [ax, ay] = way[k];
          const [bx, by] = way[k + 1];
          const long = Math.hypot(bx - ax, by - ay) || 1;
          const x = (ax + bx) / 2 + ((by - ay) / long) * s * (half + 4);
          const y = (ay + by) / 2 - ((bx - ax) / long) * s * (half + 4);
          const held = canopyDecks().some(
            (other) =>
              other.id !== id &&
              nearest(other.line, x, y).away < other.half + WALK_RIM &&
              Math.abs(nearest(other.line, x, y).z - way[k][2]) < 9
          );
          if (!held) {
            off.push(`${id} ${k} ${s}`);
          }
        }
      }
    }
    expect(off).toEqual([]);
    // La spirale : assez de place entre ses étages pour le kart et sa caméra
    const { line: way } = walkOf("spirale");
    const [sx, sy] = [CANOPY.x + SPIRAL.x, CANOPY.y + SPIRAL.y];
    let least = Infinity;
    for (const [k, p] of way.entries()) {
      for (const q of way.slice(k + 20)) {
        if (
          Math.hypot(p[0] - sx, p[1] - sy) < SPIRAL.r + 4 &&
          Math.hypot(p[0] - q[0], p[1] - q[1]) < 10
        ) {
          least = Math.min(least, q[2] - p[2]);
        }
      }
    }
    expect(least).toBeGreaterThan(26);
  });

  it("on file contre les garde-corps de travers sans tomber ni rester pris", () => {
    if (!laid) {
      return;
    }
    // (lancé tout droit dans le garde-corps, puis on reprend sa route)
    for (const [from, wall, to] of [
      [line("nord")[4], [CANOPY.x + 150, CANOPY.y - 230], line("nord")[22]],
      [line("corde")[2], [CANOPY.x + 170, CANOPY.y + 190], line("corde")[10]],
      [SLIDE.line[8], [CANOPY.x + 470, CANOPY.y + 180], END],
    ]) {
      const run = drive([from, wall], { limit: 60 });
      expect(run.racer.h, where(run)).toBeGreaterThan(CANOPY_LEVEL + 3);
      const again = drive([from, to], { limit: 900 });
      expect(again.done, where(again)).toBe(true);
    }
  });

  it("les sentiers mènent au réseau, à sec, sous les passerelles", () => {
    if (!laid) {
      return;
    }
    for (const [n, trail] of TRAILS.entries()) {
      for (const way of [trail, back(trail)]) {
        const run = drive(way, { near: 40 });
        expect(run.done, `${n} : ${where(run)}`).toBe(true);
        expect(run.wet, `${n}`).toBe(0);
        expect(run.slow, `${n} : ${run.stuck}`).toBe(0);
        expect(run.high, `${n}`).toBeLessThan(CANOPY_LEVEL + 12);
      }
    }
  });

  it("rien ne pousse dans les passerelles, les cabanes restent hors des voies", () => {
    for (const [n, one] of CABINS.entries()) {
      expect(overWay(one), `cabane ${n}`).toBeGreaterThan(-0.5);
      // (sa planche ne traverse aucune voie)
      expect(one.gap, `cabane ${n}`).toBeLessThan(60);
      for (const giant of GIANTS) {
        const away = Math.hypot(giant.x - one.x, giant.y - one.y);
        expect(away < 1 || away > one.r + giant.r + 7, `cabane ${n}`).toBe(
          true
        );
      }
    }
    for (const [n, { x, y, r }] of GIANTS.entries()) {
      for (const { half, line: way, id } of canopyDecks()) {
        expect(nearest(way, x, y).away, `${n} ${id}`).toBeGreaterThan(half + r);
      }
      for (const trail of TRAILS) {
        expect(nearest(trail, x, y).away, `${n} sentier`).toBeGreaterThan(
          r + 24
        );
      }
    }
    for (const [n, { x, y, z }] of VILLAGERS.entries()) {
      for (const { half, line: way } of canopyDecks()) {
        const at = nearest(way, x, y);
        expect(at.away > half + 2 || Math.abs(at.z - z) > 20, `${n}`).toBe(
          true
        );
      }
    }
    if (!laid) {
      return;
    }
    const off: string[] = [];
    for (const { half, line: way, id } of canopyDecks()) {
      for (const [x, y, z] of way) {
        for (const prop of propsAround(island, x, y, half + 10)) {
          if (
            /oak|birch|pine|woodland|log|rock/.test(prop.type) ||
            (z < CANOPY_LEVEL + 8 && !/butterflies|birds/.test(prop.type))
          ) {
            off.push(`${id} ${prop.type} ${prop.x}, ${prop.y}`);
          }
        }
      }
    }
    expect([...new Set(off)]).toEqual([]);
    for (const { x, y } of GIANTS) {
      expect(island.heightAt(x, y)).toBeCloseTo(CANOPY_LEVEL, 0);
    }
    const nook = NOOKS.find((one) => one.id === "terrier-perche")!;
    expect(island.heightAt(nook.x, nook.y)).toBeCloseTo(HOARD.base, 0);
  });

  it("les portiques des cloches : aucun ne perce la passerelle du dessus", () => {
    const off: string[] = [];
    for (const [n, { x, y, z, way, half }] of BELLS.entries()) {
      for (let s = -1; s <= 1; s += 0.1) {
        const out = s * (half + WALK_RIM + 5);
        const [px, py] = [x - Math.sin(way) * out, y + Math.cos(way) * out];
        for (const { id, half: wide, line: over } of canopyDecks()) {
          for (const [qx, qy, qz] of over) {
            if (
              Math.hypot(qx - px, qy - py) < wide + 6 &&
              qz > z + 8 &&
              qz < z + 34
            ) {
              off.push(`${n} ${id} ${(qz - z).toFixed(0)}`);
            }
          }
        }
      }
    }
    expect([...new Set(off)]).toEqual([]);
  });

  it("aucune pièce ne traverse une voie à hauteur de kart", () => {
    const off = new Set<string>();
    for (const [name, g] of Object.entries({
      arbres: giantsModel(),
      cabanes: cabinsModel(),
      lanternes: smallModel(),
    })) {
      const at = g.getAttribute("position");
      const corner = (k: number) => {
        const i = g.index ? g.index.getX(k) : k;
        return [
          CANOPY.x + at.getX(i),
          CANOPY.y - at.getY(i),
          at.getZ(i),
        ] as const;
      };
      for (let t = 0; t < (g.index?.count ?? at.count); t += 3) {
        const tri = [corner(t), corner(t + 1), corner(t + 2)];
        for (let e = 0; e < 3; e++) {
          const [p, q] = [tri[e], tri[(e + 1) % 3]];
          const long = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
          const cuts = Math.max(1, Math.ceil(long / 8));
          for (let c = 0; c <= cuts; c++) {
            const [x, y, z] = p.map((v, i) => v + ((q[i] - v) * c) / cuts);
            for (const { id, half, line: way } of canopyDecks()) {
              for (const [wx, wy, wz] of way) {
                if (
                  z > wz + 1.5 &&
                  z < wz + 17 &&
                  Math.hypot(wx - x, wy - y) < half - 3
                ) {
                  off.add(
                    `${name} ${id} ${(x - CANOPY.x).toFixed(0)}, ${(y - CANOPY.y).toFixed(0)}, +${(z - wz).toFixed(0)}`
                  );
                }
              }
            }
          }
        }
      }
    }
    expect([...off].filter((_, k) => k % 9 === 0)).toEqual([]);
  });

  it("les modèles : de près, de loin, dans leur budget ; les halos la nuit", () => {
    const tris = (g: BufferGeometry) =>
      (g.index?.count ?? g.getAttribute("position").count) / 3;
    const [giants, cabins, owl, small] = [
      tris(giantsModel()),
      tris(cabinsModel()),
      tris(owlBody()) + tris(owlHead()) + tris(bellModel()) * BELLS.length,
      tris(smallModel()),
    ];
    const far = [...farModels(), owlHead(true)].map(tris);
    const said = JSON.stringify({ giants, cabins, owl, small, far });
    expect(giants, said).toBeLessThan(13_000);
    expect(cabins, said).toBeLessThan(9500);
    expect(owl, said).toBeLessThan(3000);
    expect(small, said).toBeLessThan(12_000);
    expect(
      far.reduce((a, c) => a + c),
      said
    ).toBeLessThan(4200);
    const [scene, farScene] = [new Scene(), new Scene()];
    const village = new Canopy();
    village.build(scene, farScene, 2600);
    const shown = (name: string) =>
      (scene.getObjectByName(name) ?? farScene.getObjectByName(name))!.visible;
    const face = new Object3D().quaternion;
    const before = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    village.render(0.1, CANOPY.x + 200, CANOPY.y, face);
    expect(shown("hautebranche")).toBe(true);
    expect(shown("hautebranche-loin")).toBe(false);
    expect(shown("hautebranche-halos")).toBe(false);
    HUB_LIGHT.uNight.value = 1;
    village.render(0.1, CANOPY.x, CANOPY.y, face);
    expect(shown("hautebranche-halos")).toBe(true);
    village.render(0.1, CANOPY.x + 4000, CANOPY.y, face);
    expect(shown("hautebranche-reperes")).toBe(true);
    expect(shown("hautebranche-loin")).toBe(true);
    let bad = 0;
    scene.traverse((one) => {
      const at = (one as Mesh).geometry?.getAttribute("position");
      for (let k = 0; at && k < at.array.length; k++) {
        bad += Number.isFinite(at.array[k]) ? 0 : 1;
      }
    });
    expect(bad).toBe(0);
    HUB_LIGHT.uNight.value = before;
    village.dispose();
    expect(scene.children.length + farScene.children.length).toBe(0);
    // (la tête tourne sans à-coup)
    for (let t = 0; t < 60; t += 1 / 60) {
      expect(Math.abs(headTurn(t + 1 / 60) - headTurn(t))).toBeLessThan(0.06);
    }
  });
});
