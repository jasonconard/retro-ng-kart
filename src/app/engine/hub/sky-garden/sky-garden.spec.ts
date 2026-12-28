import { TestBed } from "@angular/core/testing";
import { type Object3D, Scene } from "three";
import type { Racer } from "../../models/racer";
import { FLIGHT_CEILING, Flight } from "../progression/flight";
import { isleClouds, isleModel, stepModel } from "./sky-models";
import { SKY_FOLK, skyGardenNpcs } from "./sky-folk";
import {
  HubSkyGarden,
  type SkyGardenHost,
  type SkyGardenWord,
} from "./hub-sky-garden";
import { SkyGardenService } from "./sky-garden.service";
import {
  SKY_ISLES,
  SKY_STEPS,
  facetCorner,
  isleFacets,
  isleRise,
  isleShare,
  skyIsle,
  skyIsleAt,
  skyRockUnder,
  skySpot,
} from "./sky-isles";
import {
  SKY_CHESTS,
  SKY_SOLIDS,
  skyChestAt,
  skyChestSpot,
  skyGardenWall,
} from "./sky-places";
import {
  PAD_RADIUS,
  SKY_TRIALS,
  SKY_TRIAL_RINGS,
  type SkyTrialKart,
  SkyTrialRun,
  skyMedal,
  skyTrialCoins,
  skyTrialPowers,
} from "./sky-trials";
import { SkyGardenView, fallsModel } from "./sky-view";

const DT = 1 / 60;

/** Un kart de rien, qu'on pose où l'on veut */
class Dummy implements SkyTrialKart {
  x = 0;
  y = 0;
  h = 0;
  prevX = 0;
  prevY = 0;
  prevH = 0;
  airborne = false;
  speed = 0;
  figures = 0;
  glideVz: number | null = null;
  accelerationLevel = 0;

  to(x: number, y: number, h: number, airborne = false) {
    [this.prevX, this.prevY, this.prevH] = [this.x, this.y, this.h];
    [this.x, this.y, this.h, this.airborne] = [x, y, h, airborne];
  }
}

const arm = (
  run: SkyTrialRun,
  kart: Dummy,
  id: (typeof SKY_TRIALS)[number]["id"],
  has = true
) => {
  const def = SKY_TRIALS.find((one) => one.id === id)!;
  const { x, y, h } = skySpot(def.isle, def.u, def.v);
  kart.to(x, y, h);
  kart.to(x, y, h);
  for (let k = 0; k < 60; k++) {
    const event = run.step(kart, DT, () => has);
    if (event) {
      return event;
    }
  }
  return null;
};

describe("les Jardins suspendus", () => {
  it("le sol roulé est le sol dessiné : la hauteur d'un coin de facette est la sienne", () => {
    for (const isle of SKY_ISLES) {
      const { sides, shares } = isleFacets(isle);
      for (let side = 0; side < sides; side += 3) {
        for (const share of shares.slice(1, -1)) {
          const [u, v, rise] = facetCorner(isle, side, share);
          expect(isleRise(isle, u, v), isle.id).toBeCloseTo(rise, 3);
        }
      }
    }
  });

  it("tout tient sur son île, rien ne se gêne : décors, coffres, habitants, rosaces, spots", () => {
    const wrong: string[] = [];
    const clear = (
      name: string,
      id: (typeof SKY_ISLES)[number]["id"],
      u: number,
      v: number,
      gap: number
    ) => {
      const isle = skyIsle(id);
      if ((1 - isleShare(isle, u, v)) * isle.radius < Math.min(gap, 12)) {
        wrong.push(`${name} : trop près du bord`);
      }
      for (const one of SKY_SOLIDS[id]) {
        if (Math.hypot(u - one.u, v - one.v) < one.r + gap) {
          wrong.push(`${name} : dans ${one.kind} (${one.u}, ${one.v})`);
        }
      }
    };
    for (const isle of SKY_ISLES) {
      for (const one of SKY_SOLIDS[isle.id]) {
        if ((1 - isleShare(isle, one.u, one.v)) * isle.radius < one.r) {
          wrong.push(`${isle.id} : ${one.kind} dépasse du bord`);
        }
        expect(isle.top + one.tall).toBeLessThan(FLIGHT_CEILING);
      }
      clear(`${isle.id} (spot)`, isle.id, isle.spot.u, isle.spot.v, 6);
    }
    for (const chest of SKY_CHESTS) {
      if (chest.isle !== "marche") {
        clear(chest.id, chest.isle, chest.u, chest.v, 7);
      }
      const { x, y, h } = skyChestSpot(chest);
      expect(skyChestAt(x + 5, y + 5, h)?.id).toBe(chest.id);
      expect(skyChestAt(x, y, h + 30)).toBeNull();
    }
    for (const one of SKY_FOLK) {
      clear(one.id, one.isle, one.u, one.v, 4);
    }
    for (const { id, isle, u, v } of SKY_TRIALS) {
      clear(id, isle, u, v, PAD_RADIUS);
      for (const one of SKY_FOLK) {
        if (one.isle === isle) {
          expect(Math.hypot(one.u - u, one.v - v)).toBeGreaterThan(25);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("les Légers : quatre phrases chacun, dans les deux langues, courtes", () => {
    expect(skyGardenNpcs()).toHaveLength(5);
    for (const { lines, linesEn, id } of SKY_FOLK) {
      expect(lines.length, id).toBe(linesEn.length);
      for (const line of [...lines, ...linesEn]) {
        expect(line.length, line).toBeLessThanOrEqual(100);
      }
    }
  });

  it("le budget : 60 000 triangles de près, 8 000 de loin, peu d'appels de dessin", () => {
    const view = (light: boolean) => {
      const [scene, farScene] = [new Scene(), new Scene()];
      const shown = new SkyGardenView(scene, farScene, {
        reach: 5000,
        light,
        found: () => false,
        groundAt: () => 72,
      });
      const run = new SkyTrialRun();
      shown.render(0.016, 0, 14_336, 12_300, run);
      const tally = (root: Object3D) => {
        const out = { tris: 0, draws: 0 };
        root.traverseVisible((one) => {
          const mesh = one as Object3D & {
            isInstancedMesh?: boolean;
            count?: number;
            geometry?: {
              index: { count: number } | null;
              getAttribute(name: string): { count: number };
            };
          };
          if (mesh.geometry) {
            const { geometry } = mesh;
            const n =
              (geometry.index?.count ??
                geometry.getAttribute("position").count) / 3;
            out.tris += n * (mesh.isInstancedMesh ? mesh.count! : 1);
            out.draws++;
          }
        });
        return out;
      };
      const near = tally(scene);
      // (vu de l'autre bout de l'île)
      shown.render(0.016, 16, 14_336, 1000, run);
      const [far, left] = [tally(farScene), tally(scene)];
      shown.dispose();
      expect(scene.children).toEqual([]);
      expect(farScene.children).toEqual([]);
      return { near, far, left };
    };
    const full = view(false);
    expect(full.near.tris).toBeLessThan(60_000);
    expect(full.near.draws).toBeLessThan(90);
    expect(full.far.tris).toBeLessThan(8000);
    expect(full.far.draws).toBeLessThan(24);
    expect(full.left.tris).toBeLessThan(3000);
    expect(view(true).near.tris).toBeLessThan(full.near.tris - 1000);
    // (les modèles se bâtissent toujours pareil)
    for (const geometry of [
      isleModel(skyIsle("seuil"), 0, true),
      isleClouds(skyIsle("seuil"), 0, true),
      stepModel(0, true),
      fallsModel(),
    ]) {
      const { array } = geometry.getAttribute("position");
      expect(array.every((value) => Number.isFinite(value))).toBe(true);
    }
  });

  it("le Grand Tour se vole, porte après porte, sans toucher un rocher ; ses médailles sont justes", () => {
    const run = new SkyTrialRun();
    const kart = new Dummy();
    expect(arm(run, kart, "vol")).toBe("armed");
    const flight = new Flight();
    const wrong: string[] = [];
    let way = 0;
    let event: string | null = null;
    // (il décolle : deux appuis)
    for (const held of [false, true, false, true]) {
      flight.tick({ held, sink: false, may: true, h: kart.h, ground: 470 });
    }
    for (let k = 0; k < 60 * 120 && event !== "end"; k++) {
      const ring = SKY_TRIAL_RINGS[run.running ? run.done : 0];
      const want = Math.atan2(ring[1] - kart.y, ring[0] - kart.x);
      const off = Math.atan2(Math.sin(want - way), Math.cos(want - way));
      way += Math.max(-0.02, Math.min(0.02, off));
      const pace = Math.abs(off) > 0.6 ? 0.9 : 1.7;
      const high = ring[2] - 5 - kart.h;
      flight.tick({
        held: high > 6,
        sink: high < -6,
        may: true,
        h: kart.h,
        ground: 0,
      });
      kart.to(
        kart.x + Math.cos(way) * pace,
        kart.y + Math.sin(way) * pace,
        kart.h + flight.vz,
        true
      );
      if (
        skyGardenWall(kart.x, kart.y, kart.h) ||
        !Number.isNaN(skyRockUnder(kart.x, kart.y, kart.h + 7))
      ) {
        wrong.push(
          `${ring[0]}, ${ring[1]} : ${Math.trunc(kart.x)}, ${Math.trunc(kart.y)}, ${Math.trunc(kart.h)}`
        );
      }
      event = run.step(kart, DT, () => true);
      if (event === "lost") {
        break;
      }
    }
    expect(wrong).toEqual([]);
    expect(event).toBe("end");
    // (un pilote sage a l'argent ; l'or se gagne en coupant au plus court)
    expect(skyMedal("vol", run.score), run.score.toFixed(1)).toBe("argent");
  });

  it("les figures : le compteur du kart, quarante-cinq secondes, la dernière compte", () => {
    const run = new SkyTrialRun();
    const kart = new Dummy();
    kart.figures = 7;
    expect(arm(run, kart, "figures")).toBe("armed");
    kart.to(kart.x + 40, kart.y, kart.h, true);
    expect(run.step(kart, DT, () => true)).toBe("start");
    kart.figures = 17;
    expect(run.step(kart, DT, () => true)).toBe("step");
    expect(run.done).toBe(10);
    let event = null;
    let ticks = 0;
    for (; ticks < 60 * 46 && !event; ticks++) {
      event = run.step(kart, DT, () => true);
    }
    expect(event).toBeNull();
    kart.figures++;
    run.step(kart, DT, () => true);
    kart.airborne = false;
    expect(run.step(kart, DT, () => true)).toBe("end");
    expect(run.score).toBe(11);
    expect(skyMedal("figures", 11)).toBe("argent");
  });

  it("l'escalier : les marches dans l'ordre ; tombé, c'est perdu", () => {
    const run = new SkyTrialRun();
    const kart = new Dummy();
    expect(arm(run, kart, "sauts")).toBe("armed");
    kart.to(13_660, 12_675, 446);
    expect(run.step(kart, DT, () => true)).toBe("start");
    kart.to(SKY_STEPS[1].x, SKY_STEPS[1].y, SKY_STEPS[1].top);
    expect(run.step(kart, DT, () => true)).toBeNull();
    for (const [k, { x, y, top }] of SKY_STEPS.entries()) {
      kart.to(x, y, top);
      expect(run.step(kart, DT, () => true)).toBe(
        k + 1 === SKY_STEPS.length ? "end" : "step"
      );
    }
    run.stop();
    expect(arm(run, kart, "sauts")).toBe("armed");
    kart.to(13_660, 12_675, 446);
    run.step(kart, DT, () => true);
    kart.to(13_600, 12_675, 300, true);
    expect(run.step(kart, DT, () => true)).toBe("lost");
    expect(run.running).toBe(false);
  });

  it("sans la capacité : verrouillé, et dit ; en défi, seuls ses pouvoirs sont permis", () => {
    const words: SkyGardenWord[] = [];
    const awards: [string, number][] = [];
    let has = false;
    const save = TestBed.inject(SkyGardenService);
    save.reset();
    const host: SkyGardenHost = {
      save,
      award: (name, coins) => awards.push([name, coins]),
      say: (key) => words.push(key),
      sound: () => undefined,
      has: () => has,
      english: () => false,
    };
    const garden = new HubSkyGarden(host);
    const [scene, farScene] = [new Scene(), new Scene()];
    garden.show(scene, farScene, {
      reach: 5000,
      light: false,
      groundAt: () => 72,
    });
    const kart = new Dummy();
    const step = () => garden.tick(kart as unknown as Racer, true);
    const { x, y, h } = skySpot("source", -62, 11);
    const wait = () => {
      kart.to(x, y, h);
      kart.to(x, y, h);
      for (let k = 0; k < 90; k++) {
        step();
      }
    };
    wait();
    expect(words).toEqual(["hud.garden.locked.super-saut"]);
    expect(garden.zoneName()).toBe("La Source aux Marches");
    expect(save.found().isles).toEqual(["source"]);
    has = true;
    kart.to(x + 40, y, h);
    step();
    wait();
    expect(words.at(-1)).toBe("hud.garden.ready.sauts");
    expect(garden.allows("planeur")).toBe(true);
    kart.to(x - 30, y, h);
    step();
    expect(garden.round()).toMatchObject({ id: "sauts", done: 0, total: 6 });
    expect(garden.allows("planeur")).toBe(false);
    expect(garden.allows("super-saut")).toBe(true);
    for (const one of SKY_STEPS) {
      kart.to(one.x + 20, one.y + 20, one.top);
      step();
    }
    expect(garden.round()).toBeNull();
    expect(words.at(-1)).toBe("hud.garden.time.or");
    expect(awards).toEqual([["L'Escalier des Géants", 530]]);
    // (un coffre : une fois)
    const chest = skyChestSpot(SKY_CHESTS[0]);
    kart.to(chest.x, chest.y, chest.h);
    step();
    step();
    expect(awards).toHaveLength(2);
    expect(awards[1][1]).toBe(SKY_CHESTS[0].coins);
    // (dessous, un kart qui vole ne traverse pas le rocher)
    const { x: jx, y: jy, top } = skyIsle("jardins");
    kart.to(jx, jy, top - 230, true);
    kart.glideVz = 1;
    for (let k = 0; k < 300; k++) {
      kart.to(jx, jy, kart.h + 1, true);
      garden.tick(kart as unknown as Racer, true);
    }
    expect(kart.h).toBeLessThan(top - 215);
    expect(skyIsleAt(kart.x, kart.y, kart.h)).toBeNull();
    garden.hide();
    save.reset();
  });

  it("les pièces des médailles : une fois chacune ; les pouvoirs de chaque défi", () => {
    expect(skyTrialCoins("vol", 45, null)).toBe(230);
    expect(skyTrialCoins("vol", 39, 45)).toBe(300);
    expect(skyTrialCoins("vol", 39, 39)).toBe(0);
    expect(skyTrialCoins("figures", 5, null)).toBe(80);
    expect(skyTrialCoins("figures", 16, 11)).toBe(300);
    expect(skyMedal("sauts", 61)).toBeNull();
    expect(skyTrialPowers("vol")).toEqual(["vol"]);
    expect(skyTrialPowers("sauts")).toEqual(["super-saut"]);
  });
});
