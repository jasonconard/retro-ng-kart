import { type BufferGeometry, Mesh, Scene } from "three";
import type { Actions } from "../../ai/ai-driver";
import { MoveAction, type Racer } from "../../models/racer";
import { ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import type { RacerService } from "../../services/racer.service";
import { medalOf } from "../challenges/challenge-catalog";
import type { ThemeRules, ThemeStep } from "../challenges/theme-rules";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { CragGround, cragAt } from "../progression/climber";
import { driving, propsAround, readIsland } from "../tiny/island-bench";
import { Bayou } from "./bayou";
import { BAYOU_CHALLENGES } from "./bayou-catalog";
import { BAYOU_FOLK, GEDEON } from "./bayou-folk";
import {
  BOARD,
  BRIDGE,
  CHANNEL,
  LANE,
  LEVEL,
  MID,
  SURFACE,
  WICKS,
  bayouCrags,
  polar,
} from "./bayou-layout";
import { bayouRules } from "./bayou-rules";
import { BayouView } from "./bayou-view";
import { BOAT_PLAN } from "./boat-ride";
import { SHOW, TOUCHES } from "./denture";

const tris = (g: BufferGeometry) =>
  (g.index?.count ?? g.getAttribute("position").count) / 3;
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
const at = (a: number, r: number) => {
  const [x, y] = polar(a, r);
  return { x, y };
};
const angle = (x: number, y: number) =>
  (Math.atan2(y - MID.y, x - MID.x) * 180) / Math.PI;

describe("le Bayou aux lanternes", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let service: RacerService;
  let terrain: TunnelTerrain;
  let kart: Racer;
  let play: (() => void) | null = null;

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...MID, r: 900 }]));
  });
  beforeEach(() => {
    const bench = driving(read);
    ({ service } = bench);
    terrain = new TunnelTerrain(island);
    service.terrain = terrain;
    const crags = new CragGround();
    crags.set("bayou", bayouCrags());
    terrain.crags = crags;
    kart = gridRacer([], ROAM_CLASS, bench.drivers[0], { x: 0, y: 0 }, 0, {});
    play = null;
  });

  const put = (x: number, y: number, way: number) => {
    kart.x = kart.prevX = x;
    kart.y = kart.prevY = y;
    kart.rotation = kart.heading = way;
    kart.angle = (way * Math.PI) / 180;
    kart.speed = kart.accelerationLevel = 0;
    kart.airborne = false;
    terrain.attend(LEVEL);
    terrain.place(x, y);
    service.resetHeight(kart);
  };
  /** Un pas, comme HubService */
  const step = (gas: boolean, steer: number) => {
    terrain.attend(kart.h);
    service.move(kart, gas ? MoveAction.go_forward : MoveAction.no_move);
    service.steer(kart, {
      [MoveAction.turn_left]: steer < 0,
      [MoveAction.turn_right]: steer > 0,
      [MoveAction.no_turn]: steer === 0,
    } as Actions);
    terrain.follow(kart.x, kart.y, kart.h, kart.airborne);
    terrain.attend(kart.h);
    service.updateHeight(kart);
    play?.();
  };
  const off = (to: { x: number; y: number }) => {
    const aim = (Math.atan2(to.x - kart.x, to.y - kart.y) * 180) / Math.PI;
    return ((((aim - kart.rotation + 180) % 360) + 360) % 360) - 180;
  };
  /** Un joueur moyen : il se tourne vers la cible, lève le pied pour s'y poser */
  const last = { x: 0, y: 0 };
  const toward = (to: { x: number; y: number }) => {
    const left = off(to);
    const steer = Math.abs(left) < 5 ? 0 : left > 0 ? -1 : 1;
    // (le demi-tour se prend au pas)
    const pace = gap(kart, last) * 60;
    last.x = kart.x;
    last.y = kart.y;
    step(Math.abs(left) < 35 || pace < 26, steer);
  };
  const run = (rules: ThemeRules, drive: () => void, seconds: number) => {
    let time = 0;
    let done: ThemeStep["done"];
    play = () => {
      time += 1 / 60;
      done ??= rules.step(kart, time, 1 / 60).done;
    };
    while (!done && time < seconds) {
      drive();
    }
    return done;
  };

  /** Où viser pour suivre la berge, `ahead` degrés plus loin, à ce rayon */
  const along = (ahead: number, r = LANE) =>
    at(angle(kart.x, kart.y) + ahead, r);

  it("la berge est plate, la lagune en gué, et rien ne bouche les défis", () => {
    const wrong: string[] = [];
    for (let a = 0; a < 360; a += 5) {
      for (const [r, wet] of [
        [60, false],
        [CHANNEL, true],
        [246, false],
        [LANE, false],
        [306, false],
      ] as const) {
        const { x, y } = at(a, r);
        const high = island.heightAt(x, y);
        if (
          island.waterDepth(x, y) > 0 !== wet ||
          Math.abs(high - (wet ? SURFACE : LEVEL)) > 1.6
        ) {
          wrong.push(`${a}° ${r} : ${high.toFixed(1)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(propsAround(island, MID.x, MID.y, 316)).toHaveLength(0);
    const crags = bayouCrags();
    const free = [...BAYOU_FOLK, ...WICKS, BOARD];
    const starts = BAYOU_CHALLENGES.map(({ start }) => start);
    // (deux propositions au même endroit : la même touche pour les deux)
    for (const [k, start] of starts.entries()) {
      for (const other of [BOARD, ...starts.slice(k + 1)]) {
        expect(gap(start, other)).toBeGreaterThan(160);
      }
    }
    for (const { x, y } of [...free, ...starts]) {
      expect(crags.some((one) => !Number.isNaN(cragAt(one, x, y)))).toBe(false);
    }
  });

  it("les deux ponts se passent, de la berge à l'île", () => {
    for (const a of [90, 270]) {
      const { x, y } = at(a, 268);
      put(x, y, a === 90 ? 180 : 0);
      let high = 0;
      for (let n = 0; n < 400 && gap(kart, MID) > 86; n++) {
        toward(MID);
        high = Math.max(high, kart.h);
      }
      expect(gap(kart, MID)).toBeLessThan(87);
      expect(high).toBeGreaterThan(LEVEL + BRIDGE.rise - 2);
    }
  });

  it("l'allumeur : seize lanternes, l'or se gagne", () => {
    const [challenge] = BAYOU_CHALLENGES;
    const rules = bayouRules(challenge);
    const { start, rotation } = challenge;
    put(start.x, start.y, rotation);
    // (la berge d'abord, un pont, l'île, l'autre pont : une tournée simple)
    const done = run(rules, () => tournee(rules), 200);
    console.log("allumeur", done?.value, rules.state.count);
    expect(done).toBeDefined();
    expect(medalOf(challenge, done!.value)).toBe(3);
  });

  /** Vers la plus proche encore éteinte, par les ponts, sans buter dans les maisons */
  let route: { x: number; y: number }[] = [];
  let stop = 0;
  beforeEach(() => {
    stop = 0;
    const [bank, isle, wet] = [
      WICKS.slice(0, 8),
      WICKS.slice(8, 12),
      WICKS.slice(14),
    ];
    route = [
      bank[6],
      at(315, 298),
      bank[7],
      at(15, 298),
      bank[0],
      at(45, 298),
      bank[1],
      at(82, 278),
      at(90, 244),
      at(90, 215),
      at(90, CHANNEL),
      at(90, 92),
      isle[0],
      at(28, 112),
      wet[0],
      at(-28, 112),
      isle[3],
      isle[2],
      at(208, 112),
      wet[1],
      at(152, 112),
      isle[1],
      at(120, 200),
      at(120, 262),
      bank[2],
      at(135, 298),
      bank[3],
      at(195, 298),
      bank[4],
      at(225, 298),
      bank[5],
      at(262, 278),
      at(270, 244),
      at(270, 215),
      at(270, CHANNEL),
    ];
  });
  const tournee = (rules: ThemeRules) => {
    if (gap(kart, route[stop]) < 22 && stop + 1 < route.length) {
      stop++;
    }
    void rules;
    toward(route[stop]);
  };

  it("contre l'hydroglisseur : l'or se gagne, couper par l'eau ne sert à rien", () => {
    const [, challenge] = BAYOU_CHALLENGES;
    const { start, rotation } = challenge;
    const rules = bayouRules(challenge);
    put(start.x, start.y, rotation);
    const done = run(rules, () => toward(along(20, 242)), 90);
    console.log("hydroglisseur", done?.value, rules.state.count);
    expect(medalOf(challenge, done!.value!)).toBe(3);
    const cheat = bayouRules(challenge);
    put(start.x, start.y, rotation);
    const lost = run(cheat, () => toward(along(40, 160)), 90);
    expect(lost!.value).toBeNull();
  });

  it("le slalom des racines : l'or se gagne, tout droit coûte cher", () => {
    const [, , challenge] = BAYOU_CHALLENGES;
    const { start, rotation } = challenge;
    const rules = bayouRules(challenge);
    put(start.x, start.y, rotation);
    const done = run(
      rules,
      () => {
        // (une vague entre les troncs, un peu devant lui)
        const next = angle(kart.x, kart.y) + 9;
        const wave = Math.cos(((next - 15) * 6 * Math.PI) / 180);
        toward(at(next, LANE + 25 * wave));
      },
      90
    );
    console.log("slalom", done?.value, rules.state.bayou?.missed);
    expect(rules.state.bayou?.missed).toBe(0);
    expect(medalOf(challenge, done!.value!)).toBe(3);
    const lazy = bayouRules(challenge);
    put(start.x, start.y, rotation);
    const slow = run(lazy, () => toward(along(14, 246)), 90);
    console.log("sans slalomer", slow?.value, lazy.state.bayou?.missed);
    expect(lazy.state.bayou?.missed).toBe(6);
    expect(medalOf(challenge, slow!.value!)).toBeLessThan(2);
  });

  it("le dentier : on l'attrape en le suivant, jamais dans un tronc, puis il est rendu", () => {
    const { denture } = new Bayou();
    const crags = bayouCrags();
    for (const pace of [150, 95]) {
      denture.sync(false, false, false);
      denture.sync(true, false, false);
      const chaser = { ...at(140, LANE) };
      let last = { ...denture.at };
      let t = 0;
      for (; t < 180 && denture.left > 0; t += 1 / 30) {
        denture.move(1 / 30, chaser.x, chaser.y, LEVEL, 0);
        const { x, y } = denture.at;
        expect(gap(last, { x, y })).toBeLessThan(12);
        last = { ...denture.at };
        if (crags.some((one) => !Number.isNaN(cragAt(one, x, y)))) {
          throw new Error(`dans un tronc : ${angle(x, y).toFixed(0)}°`);
        }
        const away = gap(chaser, { x, y });
        const by = Math.min(away, pace / 30) / Math.max(1, away);
        chaser.x += (x - chaser.x) * by;
        chaser.y += (y - chaser.y) * by;
        denture.grab(chaser.x, chaser.y, LEVEL);
      }
      console.log("dentier", pace, t);
      expect(t).toBeGreaterThan(5);
      expect(t).toBeLessThan(110);
    }
    expect(denture.touched).toBe(TOUCHES);
    denture.give();
    denture.sync(false, false, true);
    for (let t = 0; t < SHOW + 0.1; t += 1 / 30) {
      denture.move(1 / 30, 0, 0, LEVEL, 0);
    }
    expect(denture.show).toBe(-1);
    expect(denture.grin).toBeGreaterThan(0.5);
    expect(gap(denture.at, GEDEON)).toBeLessThan(12);
  });

  it("la promenade : toujours sur l'eau, sans à-coup, et retour au ponton", () => {
    const { tour } = new Bayou();
    put(BOARD.x, BOARD.y, BOARD.rotation);
    expect(tour.near(BOARD.x, BOARD.y, LEVEL)).toBe(true);
    tour.board(kart);
    const crags = bayouCrags();
    let time = 0;
    let turn = 0;
    const bad = new Set<string>();
    for (; tour.aboard && time < 300; time += 1 / 60) {
      const was = tour.pose.turn;
      tour.roll(1 / 60);
      tour.tick(kart, 0, false, 1 / 60);
      const { x, y, z } = tour.pose;
      const apart = tour.pose.turn - was;
      const by = Math.atan2(Math.sin(apart), Math.cos(apart));
      turn = Math.max(turn, Math.abs(by));
      const low = z - island.heightAt(x, y);
      const spot = `${Math.round(x / 20) * 20},${Math.round(y / 20) * 20}`;
      const dry = [0, 90, 180, 270].some(
        (a) =>
          !(
            island.waterDepth(
              x + 14 * Math.cos((a * Math.PI) / 180),
              y + 14 * Math.sin((a * Math.PI) / 180)
            ) > 0
          )
      );
      if (dry) {
        bad.add(`${spot} à terre`);
      }
      if (low < -0.6 || low > 5) {
        bad.add(`${spot} hauteur ${low.toFixed(0)}`);
      }
      const near = [0, 60, 120, 180, 240, 300].some((a) =>
        crags.some(
          (one) =>
            !Number.isNaN(
              cragAt(
                one,
                x + 12 * Math.cos((a * Math.PI) / 180),
                y + 12 * Math.sin((a * Math.PI) / 180)
              )
            )
        )
      );
      if (near || propsAround(island, x, y, 16).length > 0) {
        bad.add(`${spot} heurte`);
      }
      if (Math.abs(by) > 0.06) {
        bad.add(`${spot} vire ${by.toFixed(2)} à ${tour.hud().share}`);
      }
    }
    console.log("promenade", time, turn, [...bad].slice(0, 12).join(" | "));
    expect([...bad]).toEqual([]);
    expect(time).toBeGreaterThan(40);
    expect(time).toBeLessThan(110);
    expect(turn).toBeLessThan(0.06);
    expect(gap(kart, BOARD)).toBeLessThan(1);
    expect(BOAT_PLAN.sail).toBeNull();
  });

  it("le dessin tient son budget et se démonte", () => {
    const scene = new Scene();
    const { tour, denture } = new Bayou();
    const view = new BayouView(scene, new Scene(), 4000, denture, tour);
    let sum = 0;
    const kinds = new Set<BufferGeometry>();
    scene.traverse((one) => {
      if (one instanceof Mesh) {
        sum += tris(one.geometry as BufferGeometry);
        kinds.add(one.geometry as BufferGeometry);
      }
    });
    console.log("triangles", sum, kinds.size);
    expect(sum).toBeLessThan(90_000);
    view.dispose();
    let left = 0;
    scene.traverse((one) => (left += one instanceof Mesh ? 1 : 0));
    expect(left).toBe(0);
  });
});
