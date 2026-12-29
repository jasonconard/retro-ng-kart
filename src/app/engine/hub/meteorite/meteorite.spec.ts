import { TestBed } from "@angular/core/testing";
import { type BufferGeometry, Mesh, type Object3D, Scene } from "three";
import { MoveAction, type Racer } from "../../models/racer";
import type { Actions } from "../../ai/ai-driver";
import { Difficulty, ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { DriverService } from "../../services/driver.service";
import type { RacerService } from "../../services/racer.service";
import { CHALLENGES, medalOf } from "../challenges/challenge-catalog";
import type { ThemeRules, ThemeStep } from "../challenges/theme-rules";
import { cragAt } from "../progression/climber";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { driving, propsAround, readIsland } from "../tiny/island-bench";
import { LEAP, LowGravity } from "./low-gravity";
import { BINOCLE, HOSTS, WATCHERS } from "./meteorite-folk";
import {
  EDGE,
  GEODES,
  LEVEL,
  LIGHT,
  METEOR,
  MID,
  RIDGE,
  ROCKS,
  around,
  groundAt,
  inLight,
  meteoriteCrags,
} from "./meteorite-layout";
import { MeteoriteView } from "./meteorite-view";
import { COOK_OFF, DISHES, ORBITS, Soup, TOUR } from "./soup";
import { heartStarModel } from "./meteorite-models";
import { STAR_CHALLENGES } from "./star-catalog";
import { Meteorite } from "./meteorite";
import { CHECKPOINTS, RAIN, type ShardRules, starRules } from "./star-rules";
import { CHARGE, HEART, NEAR, SOAR, StarGeyser } from "./star-geyser";

const tris = (g: BufferGeometry) =>
  (g.index?.count ?? g.getAttribute("position").count) / 3;
const gapTo = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("le Cratère de la météorite", () => {
  let island: Island;
  let service: RacerService;
  let terrain: TunnelTerrain;
  let kart: Racer;
  let light: LowGravity;
  let geyser: StarGeyser;
  const heard: string[] = [];
  /** Un défi en cours, nourri à chaque pas */
  let play: (() => void) | null = null;
  let read: (name: string) => unknown;
  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...MID, r: 800 }]));
  });

  beforeEach(() => {
    const bench = driving(read);
    ({ service } = bench);
    terrain = new TunnelTerrain(island);
    service.terrain = terrain;
    kart = gridRacer(
      [],
      Difficulty.cc100,
      bench.drivers[0],
      { x: 0, y: 0 },
      0,
      {}
    );
    light = new LowGravity();
    geyser = new StarGeyser();
    heard.length = 0;
    play = null;
  });

  const put = (x: number, y: number, h: number, way: number) => {
    kart.x = kart.prevX = x;
    kart.y = kart.prevY = y;
    kart.rotation = kart.heading = way;
    kart.angle = (way * Math.PI) / 180;
    kart.speed = kart.accelerationLevel = 0;
    kart.airborne = false;
    terrain.attend(h);
    terrain.place(x, y);
    service.resetHeight(kart);
  };

  /** Un pas, comme HubService */
  const step = (keys: {
    gas?: boolean;
    back?: boolean;
    steer?: number;
    jump?: boolean;
  }) => {
    terrain.attend(kart.h);
    const steer = keys.steer ?? 0;
    const top = TestBed.inject(DriverService).getCarMaxSpeed(kart);
    const lit = light.before(kart, !geyser.flying, !!keys.jump, steer, top);
    const event =
      geyser.before(kart, true, !!keys.gas, !!keys.back, steer, top) ?? lit;
    if (event) {
      heard.push(event);
    }
    service.move(
      kart,
      keys.back
        ? MoveAction.go_backward
        : keys.gas
          ? MoveAction.go_forward
          : MoveAction.no_move
    );
    service.steer(kart, {
      [MoveAction.turn_left]: steer < 0,
      [MoveAction.turn_right]: steer > 0,
      [MoveAction.no_turn]: steer === 0,
    } as Actions);
    terrain.follow(kart.x, kart.y, kart.h, kart.airborne);
    terrain.attend(kart.h);
    if (geyser.flying) {
      geyser.lift(kart);
    } else {
      light.lift(kart);
    }
    service.updateHeight(kart);
    play?.();
  };
  const off = (to: { x: number; y: number }) => {
    const aim = (Math.atan2(to.x - kart.x, to.y - kart.y) * 180) / Math.PI;
    return ((((aim - kart.rotation + 180) % 360) + 360) % 360) - 180;
  };

  /** Un joueur moyen : il se tourne vers le rocher, saute au bord, freine pour s'y poser */
  const hopTo = (from: { x: number; y: number; r: number }, k: number) => {
    const to = ROCKS[k];
    let jumped = false;
    for (let n = 0; n < 1500; n++) {
      const left = off(to);
      const steer = n % 5 === 0 || Math.abs(left) < 5 ? 0 : left > 0 ? -1 : 1;
      const away = gapTo(kart, to);
      if (!kart.airborne) {
        if (jumped) {
          return kart.h > to.top - 1 && away < to.r + 2;
        }
        const edge = gapTo(kart, from) > from.r - 16;
        const faces = Math.abs(left) < 14;
        const go = (edge && faces) || away < to.r + 60;
        jumped = go && faces;
        step({
          gas: Math.abs(kart.speed) < 0.5 || faces,
          back: edge && !faces && kart.speed > 0.2,
          steer,
          jump: jumped,
        });
        continue;
      }
      step({ gas: away > 26, back: away < 18 && kart.speed > 0.1, steer });
    }
    return false;
  };

  it("personne n'est pris dans un rocher", () => {
    for (const { x, y } of [BINOCLE, ...WATCHERS, ...HOSTS]) {
      for (const rock of ROCKS) {
        expect(gapTo({ x, y }, rock), `${x}, ${y}`).toBeGreaterThan(rock.r + 6);
      }
    }
  });

  it("la terrasse est à plat, et le sol des modèles est celui de l'île", () => {
    for (let k = 0; k < 64; k++) {
      const [x, y] = around(280 * Math.sqrt(k / 64), k * 2.4);
      expect(island.heightAt(x, y), `${x}, ${y}`).toBeCloseTo(LEVEL, 0);
    }
    for (const { x, y } of [
      ...GEODES,
      ...RIDGE,
      ...EDGE,
      BINOCLE,
      ...WATCHERS,
    ]) {
      const gap = Math.abs(groundAt(x, y) - island.heightAt(x, y));
      expect(gap, `${Math.round(x)}, ${Math.round(y)}`).toBeLessThan(3.5);
    }
  });

  it("saute haut et longtemps, là seulement", () => {
    const [x, y] = around(260, 0.6);
    put(x, y, LEVEL, 0);
    step({ jump: true });
    let [most, ticks] = [0, 0];
    while (kart.airborne && ticks < 900) {
      step({ jump: true });
      most = Math.max(most, kart.h - LEVEL);
      ticks++;
    }
    expect(heard[0]).toBe("leap");
    expect(most).toBeGreaterThan(LEAP - 4);
    expect(most).toBeLessThan(LEAP + 4);
    expect(ticks / 60).toBeGreaterThan(2);
    expect(ticks / 60).toBeLessThan(4.5);
    // (loin de la météorite : rien)
    const [fx, fy] = around(LIGHT.r + 40, 5.2);
    put(fx, fy, groundAt(fx, fy), 0);
    step({ jump: true });
    expect(kart.airborne).toBe(false);
    expect(light.on).toBe(false);
  });

  it("un joueur moyen monte de rocher en rocher jusqu'au cœur", () => {
    const [sx, sy] = around(280, 4.15);
    put(sx, sy, LEVEL, 0);
    let from = { x: sx, y: sy, r: 500 };
    for (const k of ROCKS.keys()) {
      const told = () =>
        `rocher ${k + 1} : ${Math.round(kart.x)}, ${Math.round(kart.y)}, ${Math.round(kart.h)} (${Math.round(gapTo(kart, ROCKS[k]))} du milieu, dessus ${ROCKS[k].top})`;
      expect(hopTo(from, k), told()).toBe(true);
      from = ROCKS[k];
    }
  });

  it("roulé hors d'un rocher : un saut, puis un second, et c'est tout", () => {
    const rock = ROCKS[4];
    put(rock.x, rock.y, rock.top, 0);
    while (!kart.airborne) {
      step({ gas: true });
    }
    expect(kart.vz).toBeLessThan(0.05);
    const lifts: boolean[] = [];
    for (let k = 0; k < 3; k++) {
      step({ jump: true });
      lifts.push(kart.vz > 0.4);
      for (let n = 0; n < 60; n++) {
        step({});
      }
    }
    expect(lifts).toEqual([true, true, false]);
    expect(heard.slice(0, 2)).toEqual(["rescue", "rescue"]);
  });

  it("se retourne sur un rocher sans en sortir", () => {
    const rock = ROCKS[4];
    put(rock.x, rock.y, rock.top, 0);
    let turned = 0;
    for (let n = 0; n < 400 && turned < 180; n++) {
      const was = kart.rotation;
      step({ gas: kart.speed < 0.4, steer: 1 });
      turned += ((((was - kart.rotation + 180) % 360) + 360) % 360) - 180;
      expect(kart.airborne).toBe(false);
    }
    expect(turned).toBeGreaterThan(179);
    expect(gapTo(kart, rock)).toBeLessThan(rock.r - 8);
  });

  it("tomber du cœur : une chute lente, des rebonds qui s'arrêtent", () => {
    const top = ROCKS.at(-1)!;
    put(MID.x + 200, MID.y + 120, LEVEL, 90);
    kart.h = kart.prevH = top.top;
    kart.airborne = true;
    kart.vz = 0;
    let ticks = 0;
    let still = 0;
    while (still < 30 && ticks < 3000) {
      step({});
      still = kart.airborne ? 0 : still + 1;
      ticks++;
    }
    const bounces = heard.filter((one) => one === "bounce").length;
    expect(bounces).toBeGreaterThan(0);
    expect(bounces).toBeLessThan(4);
    expect(ticks / 60).toBeLessThan(12);
    expect(kart.h).toBeCloseTo(LEVEL, 0);
  });

  it("les rochers : tous dans la gravité faible, écartés, on passe dessous", () => {
    const crags = meteoriteCrags();
    for (const [k, rock] of ROCKS.entries()) {
      for (let a = 0; a < 6.2; a += 0.4) {
        const [x, y] = [
          rock.x + Math.cos(a) * rock.r,
          rock.y + Math.sin(a) * rock.r,
        ];
        expect(inLight(x, y, rock.top), `rocher ${k + 1}`).toBe(true);
        expect(crags.some((c) => cragAt(c, x, y) > rock.top - rock.deep)).toBe(
          false
        );
      }
      if (k > 0) {
        expect(rock.top - rock.deep - LEVEL).toBeGreaterThan(12);
      }
      const next = ROCKS[k + 1];
      if (next) {
        const gap = gapTo(rock, next) - rock.r - next.r;
        expect(gap, `du ${k + 1} au ${k + 2}`).toBeGreaterThan(25);
        expect(gap, `du ${k + 1} au ${k + 2}`).toBeLessThan(110);
      }
    }
    expect(ROCKS.at(-1)!.top - ROCKS.at(-1)!.deep).toBeGreaterThan(
      LEVEL + METEOR.high * 1.12 + 14
    );
  });

  it("rien de planté dans ce qui sert ; les défis de la Montagne restent libres", () => {
    for (const { x, y } of [MID, ...GEODES]) {
      expect(propsAround(island, x, y, 16)).toEqual([]);
    }
    const crags = meteoriteCrags();
    // (l'atterrissage du dernier tremplin des anneaux, 310 px, sur 40 px de chaque côté)
    for (let s = 0; s <= 374; s += 12) {
      for (const side of [-40, -20, 0, 20, 40]) {
        const [px, py] = [
          24_139 - 0.766 * s + 0.643 * side,
          2896 - 0.643 * s - 0.766 * side,
        ];
        const hit =
          crags.some((c) => cragAt(c, px, py) > 0) ||
          ROCKS.some(
            (one) =>
              gapTo(one, { x: px, y: py }) < one.r + 6 &&
              one.top - one.deep < LEVEL + 60
          );
        expect(hit, `atterrissage ${s} ${side}`).toBe(false);
      }
    }
    for (const [x, y, r] of [
      [23_032, 3056, 30],
      [23_214, 3018, 34],
      [23_274, 3094, 32],
      [23_336, 3048, 30],
      [23_607, 2442, 28],
      [23_767, 2442, 28],
      [24_141, 2613, 28],
      [24_016, 2793, 28],
    ]) {
      for (let a = 0; a < 6.2; a += 0.4) {
        const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        expect(
          crags.some((c) => cragAt(c, px, py) > 0),
          `${x}, ${y}`
        ).toBe(false);
      }
    }
  });

  it("le geyser : à l'arrêt au cœur il se charge, lance très haut, repose doucement", () => {
    put(HEART.x, HEART.y, HEART.top, 90);
    let most = 0;
    let up = 0;
    let n = 0;
    for (; n < CHARGE + 5 && !geyser.flying; n++) {
      step({});
    }
    expect(heard).toEqual(["charge", "launch"]);
    while (geyser.flying && up < 3000) {
      const was = kart.h;
      step({ gas: true });
      most = Math.max(most, kart.h);
      expect(was - kart.h).toBeLessThan(1.2);
      up++;
    }
    expect(heard.at(-1)).toBe("land");
    expect(most - HEART.top).toBeGreaterThan(SOAR - 30);
    expect(most - HEART.top).toBeLessThan(SOAR + 30);
    expect(up / 60).toBeGreaterThan(9);
    expect(up / 60).toBeLessThan(24);
    // (il s'est promené, et tout redevient normal)
    expect(gapTo(kart, HEART)).toBeGreaterThan(300);
    expect(kart.rotors).toBe(false);
  });

  it("le geyser laisse partir qui roule, qui passe, qu'on emmène", () => {
    put(HEART.x, HEART.y, HEART.top, 90);
    for (let n = 0; n < CHARGE / 2; n++) {
      step({});
    }
    expect(geyser.charge).toBeGreaterThan(0.4);
    for (let n = 0; n < 90; n++) {
      step({ gas: true });
    }
    expect(geyser.flying).toBe(false);
    expect(geyser.charge).toBe(0);
    geyser.phase = "rising";
    kart.airborne = kart.rotors = true;
    geyser.before(kart, false, false, false, 0, 1);
    expect(geyser.flying).toBe(false);
    expect(kart.rotors).toBe(false);
  });

  it("le geyser se voit du sol : au repos, il crache de temps en temps", () => {
    const calm = new StarGeyser();
    let most = 0;
    let least = 1;
    for (let t = 0; t < 8; t += 0.1) {
      calm.tick(0.1);
      most = Math.max(most, calm.jet);
      least = Math.min(least, calm.jet);
    }
    expect(most).toBeGreaterThan(0.6);
    expect(least).toBe(0);
  });

  it("le sol du cœur : l'étoile au repos tient dans le cercle, le cercle sur la dalle", () => {
    const star = heartStarModel();
    star.computeBoundingBox();
    expect(star.boundingBox!.max.x).toBeCloseTo(1, 1);
    expect(NEAR + 2.4).toBeLessThan(HEART.r * 0.8);
  });

  const [ASCENT, SHARDS] = STAR_CHALLENGES;
  /** Un défi joué dans la classe de l'île, avec le kart de départ */
  const run = (rules: ThemeRules) => {
    const run = {
      elapsed: 0,
      done: null as ThemeStep["done"] | null,
    };
    kart.difficulty = ROAM_CLASS;
    play = () => {
      if (run.done) {
        return;
      }
      run.elapsed += 1 / 60;
      const { x, y, h, speed, airborne, vz } = kart;
      run.done =
        rules.step(
          { x, y, h, speed, airborne, vz, wallHits: 0 },
          run.elapsed,
          1 / 60
        ).done ?? null;
    };
    return run;
  };

  /** Un bon joueur : un saut, un second au sommet du premier, par-dessus un rocher */
  const leapTo = (from: { x: number; y: number; r: number }, k: number) => {
    const to = ROCKS[k];
    let jumps = 0;
    for (let n = 0; n < 900; n++) {
      const away = gapTo(kart, to);
      // (au-dessus : il se tourne déjà vers le passage suivant)
      const over = kart.airborne && away < to.r - 12 && kart.h > to.top;
      const left = off(over && ROCKS[k + 2] ? ROCKS[k + 2] : to);
      const steer = Math.abs(left) < 5 ? 0 : left > 0 ? -1 : 1;
      if (!kart.airborne) {
        if (jumps) {
          return kart.h > to.top - 1 && away < to.r + 2;
        }
        const ready =
          Math.abs(left) < 12 &&
          (gapTo(kart, from) > from.r - 20 || away < to.r + 90);
        jumps = ready ? 1 : 0;
        step({ gas: Math.abs(left) < 60, steer, jump: ready });
        continue;
      }
      const again = jumps === 1 && kart.vz < 0.1 && kart.h < to.top + 34;
      jumps += again ? 1 : 0;
      // (pas encore à sa hauteur : il attend devant, il s'y cognerait)
      const low = kart.h < to.top - 12 && away < to.r + 26;
      step({
        gas: away > 24 && !low,
        back: (away < 16 || low) && kart.speed > 0.2,
        steer,
        jump: again,
      });
    }
    return false;
  };

  it("l'ascension : au double saut, le kart de départ passe sous les 25 s", () => {
    const rules = starRules(ASCENT);
    const { x, y } = ASCENT.start!;
    put(x, y, LEVEL, ASCENT.rotation);
    const game = run(rules);
    let from = { x, y, r: 70 };
    for (const [n, k] of CHECKPOINTS.entries()) {
      const { x: ax, y: ay, top } = ROCKS[k];
      expect(rules.state.aim).toEqual({ x: ax, y: ay, z: top });
      expect(
        leapTo(from, k),
        `rocher ${k + 1} : ${Math.round(kart.h)}/${top}, ${Math.round(gapTo(kart, ROCKS[k]))} px, ${game.elapsed.toFixed(1)} s`
      ).toBe(true);
      expect(rules.state.count).toEqual([n + 1, CHECKPOINTS.length]);
      from = ROCKS[k];
    }
    expect(game.done?.detail[0].key).toBe("th.ascent.clean");
    // (l'or à 20 s, voulu par le joueur, demande d'enchaîner mieux que ce pilote-là)
    expect(game.done!.value).toBeLessThan(25);
    expect(medalOf(ASCENT, game.done!.value)).toBe(2);
  });

  it("les défis s'entendent : une note par passage, jusqu'au dernier ; les éclats selon l'envol", () => {
    const crater = new Meteorite();
    const climb = { drops: null, caught: 0, rock: 1 };
    expect(crater.follow(climb)).toBeNull();
    climb.caught = 1;
    expect(crater.follow(climb)).toEqual({ id: "cratere-passage", rate: 1 });
    expect(crater.follow(climb)).toBeNull();
    // (le dernier : le défi se ferme dans la même image)
    climb.caught = 5;
    expect(crater.follow(null)).toEqual({ id: "cratere-passage", rate: 2 });
    expect(crater.follow(null)).toBeNull();
    const rain = { drops: [], caught: 1, gold: false, chain: 1, broken: 0 };
    expect(crater.follow(rain)).toEqual({ id: "cratere-eclat", rate: 1 });
    Object.assign(rain, { caught: 2, chain: 3 });
    expect(crater.follow(rain)?.rate).toBeCloseTo(2 ** (7 / 12));
    Object.assign(rain, { caught: 3, gold: true });
    expect(crater.follow(rain)?.id).toBe("cratere-dore");
    rain.broken = 1;
    expect(crater.follow(rain)?.id).toBe("cratere-casse");
    expect(crater.follow(rain)).toBeNull();
  });

  it("l'ascension : de rocher en rocher, sans double saut, l'argent quand même", () => {
    const rules = starRules(ASCENT);
    const { x, y } = ASCENT.start!;
    put(x, y, LEVEL, ASCENT.rotation);
    const game = run(rules);
    let from = { x, y, r: 500 };
    for (const k of ROCKS.keys()) {
      expect(hopTo(from, k), `rocher ${k + 1}`).toBe(true);
      from = ROCKS[k];
    }
    expect(medalOf(ASCENT, game.done!.value)).toBe(2);
  });

  it("l'ascension : tomber compte une chute, garde les passages, jamais la fin", () => {
    const rules = starRules(ASCENT);
    const [first, second] = CHECKPOINTS.map((k) => ROCKS[k]);
    // (le deuxième d'abord : il ne compte pas encore)
    put(second.x, second.y, second.top, 0);
    const game = run(rules);
    step({});
    expect(rules.state.count?.[0]).toBe(0);
    put(first.x, first.y, first.top, 0);
    step({});
    expect(rules.state.count?.[0]).toBe(1);
    for (let n = 0; n < 1500; n++) {
      step({ gas: kart.h > LEVEL + 20 });
    }
    expect(game.done).toBeNull();
    expect(rules.state.line?.key).toBe("th.ascent.fell");
    expect(rules.state.count?.[0]).toBe(1);
    for (const k of CHECKPOINTS.slice(1)) {
      put(ROCKS[k].x, ROCKS[k].y, ROCKS[k].top, 0);
      step({});
    }
    expect(game.done?.detail[0]).toEqual({
      key: "th.ascent.falls",
      params: { n: 1 },
    });
  });

  it("la pluie : sans les dorés, le kart de départ peut avoir l'or", () => {
    const rules = starRules(SHARDS) as ShardRules;
    const { x, y } = SHARDS.start!;
    put(x, y, LEVEL, SHARDS.rotation);
    const game = run(rules);
    for (let n = 0; n < 60 * 90 && !game.done; n++) {
      // (le plus proche qu'il peut atteindre ; dessous, il saute quand il est à portée)
      let to: { x: number; y: number; h: number } | null = null;
      let near = Infinity;
      for (const drop of rules.drops) {
        const up = drop.h - kart.h;
        const away = gapTo(kart, drop);
        if (!drop.gold && up > 14 && up < 90 && away < near) {
          near = away;
          to = drop;
        }
      }
      if (!to) {
        step({});
        continue;
      }
      const left = off(to);
      const steer = Math.abs(left) < 6 ? 0 : left > 0 ? -1 : 1;
      step({
        gas: near > 20 && Math.abs(left) < 60,
        back: near < 14 && kart.speed > 0.2,
        steer,
        jump: near < 42 && to.h - kart.h < 58 && n % 2 === 0,
      });
    }
    expect(medalOf(SHARDS, game.done!.value)).toBe(3);
  });

  it("la pluie : en l'air seulement, plusieurs dans un saut valent plus", () => {
    const rules = starRules(SHARDS) as ShardRules;
    const at = (h: number, airborne: boolean) =>
      rules.step(
        { ...rules.drops[0], h, speed: 0, airborne, vz: 0, wallHits: 0 },
        1,
        0
      );
    rules.step(
      {
        x: MID.x + 250,
        y: MID.y,
        h: LEVEL,
        speed: 0,
        airborne: false,
        vz: 0,
        wallHits: 0,
      },
      0,
      0
    );
    const under = () => rules.drops[0].h - 6;
    expect(at(under(), false).gain).toBeUndefined();
    expect(at(under(), true).gain?.points).toBe(RAIN.points);
    expect(at(under(), true).gain?.points).toBe(RAIN.points * 2);
    at(LEVEL, false);
    expect(at(under(), true).gain?.points).toBe(RAIN.points);
    // (chacun tombe là où l'on peut aller : hors des rochers, ou sur leur dessus)
    for (let n = 0; n < 4000; n++) {
      rules.step(
        {
          x: MID.x + 250,
          y: MID.y,
          h: 0,
          speed: 0,
          airborne: false,
          vz: 0,
          wallHits: 0,
        },
        1,
        0.05
      );
      for (const drop of rules.drops) {
        const over = ROCKS.find((rock) => gapTo(rock, drop) < rock.r);
        if (drop.gold) {
          expect(over?.top).toBe(drop.floor);
        } else {
          expect(over).toBeUndefined();
        }
      }
    }
  });

  it("les deux défis : dans la Montagne, loin l'un de l'autre et de Barnabé", () => {
    for (const one of STAR_CHALLENGES) {
      expect(CHALLENGES).toContain(one);
      expect(gapTo(one.start!, BINOCLE)).toBeGreaterThan(150);
      const host = HOSTS.find(({ x, y }) => gapTo({ x, y }, one.start!) < 60);
      expect(host?.name).toContain(one.start!.name);
    }
  });

  it("la soupe : hors des rochers, à portée de saut", () => {
    for (const [k, { r, up }] of ORBITS.entries()) {
      expect(up, `${k}`).toBeGreaterThan(24);
      expect(up, `${k}`).toBeLessThan(LEAP + 30);
      expect(r).toBeGreaterThan(METEOR.r * 1.2 + 20);
      for (const rock of ROCKS.slice(0, -1)) {
        const gap = Math.abs(gapTo(rock, MID) - r) - rock.r;
        expect(gap, `${k}`).toBeGreaterThan(8);
      }
    }
    // (chacune s'attrape vraiment, depuis le sol, en un ou deux sauts)
    const soup = new Soup({ x: BINOCLE.x, y: BINOCLE.y, h: LEVEL, turn: 0 });
    soup.sync(true, false);
    for (let k = 0; k < DISHES; k++) {
      for (let tries = 0; tries < 6 && !soup.taken[k]; tries++) {
        const { x, y } = soup.dishes[k];
        put(x, y, LEVEL, 0);
        for (let n = 0; n < 400 && !soup.taken[k]; n++) {
          step({ jump: n === 0 || n === 70 });
          soup.move(1 / 60, kart.x, kart.y, kart.h);
          soup.grab(kart.x, kart.y, kart.h);
        }
      }
      expect(soup.taken[k], `${k}`).toBe(true);
    }
    expect(soup.left).toBe(0);
  });

  it("rendue, elle repart, et Barnabé avec, sans heurter un rocher ; il revient", () => {
    const home = { x: BINOCLE.x, y: BINOCLE.y, h: LEVEL, turn: 0 };
    const soup = new Soup(home);
    soup.give();
    let high = 0;
    for (let t = 0; t < TOUR - 0.05; t += 1 / 30) {
      const { x, y, h } = soup.cook;
      soup.move(1 / 30, 0, 0, 0);
      const now = soup.cook;
      expect(Math.hypot(now.x - x, now.y - y)).toBeLessThan(6);
      high = Math.max(high, h - LEVEL);
      if (t < COOK_OFF - 0.1) {
        expect(h).toBe(LEVEL);
      }
      for (const rock of ROCKS) {
        const beside = gapTo(now, rock) > rock.r + 3;
        const over = now.h > rock.top || now.h + 12 < rock.top - rock.deep;
        expect(beside || over, `${t.toFixed(1)} s`).toBe(true);
      }
    }
    expect(high).toBeGreaterThan(60);
    soup.move(0.2, 0, 0, 0);
    expect(soup.tour).toBe(-1);
    expect(soup.cook).toEqual(home);
  });

  it("tient son budget de triangles", () => {
    const [scene, far] = [new Scene(), new Scene()];
    const view = new MeteoriteView(
      scene,
      far,
      4000,
      new Soup({ x: BINOCLE.x, y: BINOCLE.y, h: LEVEL, turn: 0 }),
      new StarGeyser()
    );
    const count = (root: Scene, name: string) => {
      let sum = 0;
      root.getObjectByName(name)!.traverse((one: Object3D) => {
        sum += one instanceof Mesh ? tris(one.geometry) : 0;
      });
      return sum;
    };
    const said = JSON.stringify([
      count(scene, "meteorite"),
      count(scene, "meteorite-detail"),
      count(far, "meteorite-loin"),
    ]);
    expect(count(scene, "meteorite"), said).toBeLessThan(20_000);
    expect(count(scene, "meteorite-detail"), said).toBeLessThan(16_000);
    expect(count(far, "meteorite-loin"), said).toBeLessThan(5000);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
