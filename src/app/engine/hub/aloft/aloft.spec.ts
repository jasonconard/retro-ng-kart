import { type Mesh, Object3D, Scene } from "three";
import { TestBed } from "@angular/core/testing";
import type { Racer } from "../../models/racer";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { PlaceGrid } from "../carnet/carnet-detect";
import {
  DRAFTS_SHOWN,
  DraftView,
  RIBBON_TALL,
} from "../progression/draft-view";
import { SKY_ISLETS, UPDRAFTS } from "../progression/glide-places";
import { draftTip } from "../progression/glider";
import { ALOFT_FOLK } from "./aloft-folk";
import { aloftModel } from "./aloft-models";
import {
  ALOFT_PLACES,
  aloftChestAt,
  aloftLids,
  aloftPlace,
  aloftSpot,
  aloftWall,
  skyIslet,
} from "./aloft-places";
import {
  DESCENT_COUNT,
  DESCENT_LIMIT,
  DESCENT_MEDALS,
  DESCENT_MISS,
  DESCENT_RINGS,
  DragonDescent,
  descentCoins,
  descentMedal,
} from "./aloft-race";
import { AloftService } from "./aloft.service";
import { type AloftHost, HubAloft } from "./hub-aloft";

const pass = (n: number, side = 0) => {
  const [x, y, h, , way] = DESCENT_RINGS[n];
  const a = (way * Math.PI) / 180;
  const at = (s: number) => ({
    x: x + Math.cos(a) * s - Math.sin(a) * side,
    y: y + Math.sin(a) * s + Math.cos(a) * side,
  });
  const [from, to] = [at(-3), at(3)];
  return {
    ...to,
    h: h - 5,
    prevX: from.x,
    prevY: from.y,
    prevH: h - 5,
    airborne: true,
  };
};

describe("les îles du ciel", () => {
  it("chaque île a sa fiche ; coffre, habitants et place d'arrivée sur l'herbe, hors des murs", () => {
    expect(ALOFT_PLACES.map((one) => one.id)).toEqual(
      SKY_ISLETS.map((one) => one.id)
    );
    for (const { id, solids, chest, spot } of ALOFT_PLACES) {
      const islet = skyIslet(id);
      const points = [
        spot,
        ...(chest ? [chest] : []),
        ...ALOFT_FOLK.filter((one) => one.islet === id),
      ];
      for (const { u, v } of points) {
        expect(Math.hypot(u, v), id).toBeLessThan(islet.radius - 10);
        for (const one of solids) {
          expect(Math.hypot(u - one.u, v - one.v), id).toBeGreaterThan(
            one.r + 2
          );
        }
      }
    }
  });

  it("un tronc arrête au ras de l'herbe, plus à sa cime ; son dessus porte", () => {
    const tree = skyIslet("gres-cerisier");
    const [trunk] = aloftPlace(tree.id).solids;
    const [x, y] = [tree.x + trunk.u, tree.y + trunk.v];
    expect(aloftWall(x, y, tree.top)).toBe(true);
    expect(aloftWall(x, y, tree.top + trunk.tall)).toBe(false);
    expect(aloftWall(x + 30, y, tree.top)).toBe(false);
    // (dessous, sur la terre ferme : rien)
    expect(aloftWall(x, y, 100)).toBe(false);
    expect(
      aloftLids().some(
        (lid) => "a" in lid && lid.a[2] === tree.top + trunk.tall
      )
    ).toBe(true);
  });

  it("de près et de loin : des modèles qui tiennent le budget", () => {
    for (const [k, islet] of SKY_ISLETS.entries()) {
      const count = (far: boolean) =>
        aloftModel(islet, k, far).getAttribute("position").count / 3;
      expect(count(false), islet.id).toBeLessThan(3000);
      expect(count(true), islet.id).toBeLessThan(900);
    }
  });

  it("le carnet : à leur hauteur seulement, hors du compte des zones", () => {
    // (les lieux à grimper sont hors du compte aussi : climb-sites.spec.ts)
    const places = CARNET_PLACES.filter(
      (one) =>
        one.apart &&
        SKY_ISLETS.some(
          (islet) => islet.x === one.points[0].x && islet.y === one.points[0].y
        )
    );
    expect(places.flatMap((one) => one.points)).toHaveLength(SKY_ISLETS.length);
    const grid = new PlaceGrid(CARNET_PLACES);
    for (const place of places) {
      for (const point of place.points) {
        const islet = SKY_ISLETS.find(
          (one) => one.x === point.x && one.y === point.y
        )!;
        const seen = (h: number) =>
          grid
            .near(point.x, point.y, h)
            .some((hit) => CARNET_PLACES[hit.place] === place);
        expect(seen(islet.top)).toBe(true);
        expect(seen(islet.top - 30)).toBe(false);
      }
    }
  });
});

describe("les courants d'air, dessinés", () => {
  const view = (drafts = UPDRAFTS) => {
    const scene = new Scene();
    return { scene, drafts: new DraftView(scene, 90_000, drafts) };
  };

  it("un seul matériau transparent, quatre dessins, jamais plus", () => {
    const { scene, drafts } = view();
    const count = scene.children.length;
    expect(count).toBe(4);
    for (const [x, y] of [
      [25_440, 19_900],
      [6650, 13_150],
      [0, 0],
    ]) {
      drafts.render(0.1, x, y);
      expect(scene.children).toHaveLength(count);
    }
    expect(drafts.near).toBe(false);
    expect(
      new Set(scene.children.map((one) => (one as Mesh).material)).size
    ).toBe(1);
  });

  it("lisible : un ruban fait plus de 8 px d'écran à 550 px, de deux teintes", () => {
    // (un écran de 1000 px de haut, l'angle de la caméra du hub : 100°)
    const scale = 500 / Math.tan((50 * Math.PI) / 180) / 550;
    expect(RIBBON_TALL * (1 + 550 / 700) * scale).toBeGreaterThan(8);
    const { scene } = view();
    const ribbons = scene.getObjectByName("updraft") as never as {
      instanceColor: { getX(k: number): number };
    };
    expect(ribbons.instanceColor.getX(0)).toBe(1);
    expect(ribbons.instanceColor.getX(1)).toBeLessThan(0.3);
  });

  it("les trois plus proches, un panache au-dessus de chacun", () => {
    const { drafts } = view();
    drafts.render(0.1, 25_440, 19_900);
    expect(drafts.near).toBe(true);
    const matrix = drafts.meshes[1].instanceMatrix;
    const feet = Array.from(
      { length: DRAFTS_SHOWN },
      (_, k) => matrix.array[k * 16 + 12]
    );
    const near = [...UPDRAFTS]
      .sort(
        (a, b) =>
          Math.hypot(a.x - 25_440, a.y - 19_900) -
          Math.hypot(b.x - 25_440, b.y - 19_900)
      )
      .slice(0, DRAFTS_SHOWN);
    expect(feet).toEqual(near.map((one) => one.x));
    for (const draft of UPDRAFTS) {
      expect(draftTip(draft)).toBeGreaterThanOrEqual(draft.top + 40);
    }
  });
});

describe("la Descente du Dragon", () => {
  it("part du grand anneau, compte ceux qu'on manque, finit au dernier", () => {
    const race = new DragonDescent();
    expect(race.step(pass(1), 0.1)).toBeNull();
    expect(race.step({ ...pass(0), airborne: false }, 0.1)).toBeNull();
    expect(race.step(pass(0), 0.1)).toBe("start");
    expect(race.step(pass(1), 0.1)).toBe("ring");
    expect(race.step(pass(4), 0.1)).toBe("missed");
    expect(race.missed).toBe(2);
    expect(race.time).toBeCloseTo(0.2 + 2 * DESCENT_MISS);
    for (let n = 5; n < DESCENT_COUNT; n++) {
      expect(race.step(pass(n), 0.1)).toBe("ring");
    }
    expect(race.step(pass(DESCENT_COUNT), 0.1)).toBe("end");
    expect(race.running).toBe(false);
  });

  it("se poser ou traîner l'arrête ; elle se retente aussitôt", () => {
    const race = new DragonDescent();
    race.step(pass(0), 0.1);
    const away = { ...pass(0), x: 0, prevX: 0, airborne: false };
    expect(race.step(away, 0.1)).toBe("lost");
    expect(race.step(pass(0), 0.1)).toBe("start");
    expect(race.step({ ...away, airborne: true }, DESCENT_LIMIT + 1)).toBe(
      "lost"
    );
  });

  it("chaque médaille paie une seule fois", () => {
    expect([30, 35, 45, 60].map(descentMedal)).toEqual([
      "or",
      "argent",
      "bronze",
      null,
    ]);
    expect(descentCoins(45, null)).toBe(80);
    expect(descentCoins(35, 45)).toBe(150);
    expect(descentCoins(30, 35)).toBe(300);
    expect(descentCoins(29, 30)).toBe(0);
    expect(descentCoins(30, null)).toBe(530);
  });
});

describe("le ciel de la balade (HubAloft)", () => {
  let said: string[];
  let won: number[];
  let aloft: HubAloft;
  const kart = (o: object) => o as Racer;

  beforeEach(() => {
    localStorage.clear();
    said = [];
    won = [];
    const host: AloftHost = {
      save: TestBed.inject(AloftService),
      award: (_, coins) => won.push(coins),
      say: (key) => said.push(key),
      sound: () => undefined,
    };
    aloft = new HubAloft(host);
  });

  const on = (id: string, u: number, v: number) => {
    const { x, y, h } = aloftSpot(id, u, v);
    return kart({ x, y, h, prevX: x, prevY: y, prevH: h, airborne: false });
  };
  const free = { held: false, fly: true, free: true, now: 0 };

  it("un trésor s'ouvre une fois ; celui du temple éveille la Colonne du Dragon", () => {
    const { chest } = aloftPlace("gres-temple");
    const at = on("gres-temple", chest!.u, chest!.v);
    expect(aloftChestAt(at.x, at.y, 100)).toBeNull();
    expect(aloft.drafts).toHaveLength(UPDRAFTS.length - 1);
    aloft.tick(at, free);
    aloft.tick(at, free);
    expect(won).toEqual([chest!.coins]);
    expect(said).toEqual(["hud.sky.column"]);
    expect(aloft.drafts).toHaveLength(UPDRAFTS.length);
  });

  it("une sauvegarde rechargée, ou tout remis à zéro : ses courants suivent aussitôt", () => {
    const save = TestBed.inject(AloftService);
    const away = kart({ x: 0, y: 0, h: 0, airborne: false });
    save.import({ chests: ["gres-temple"], best: null });
    aloft.tick(away, free);
    expect(aloft.drafts).toHaveLength(UPDRAFTS.length);
    save.reset();
    aloft.tick(away, free);
    expect(aloft.drafts).toHaveLength(UPDRAFTS.length - 1);
  });

  it("un temps juste au-dessus d'une médaille ne la paie pas d'avance", () => {
    const save = TestBed.inject(AloftService);
    save.reset();
    const [gold] = DESCENT_MEDALS;
    expect(descentMedal(gold.time + 0.004)).toBe("argent");
    save.record(gold.time + 0.004);
    const best = save.record(gold.time - 0.5);
    expect(descentCoins(gold.time - 0.5, best)).toBe(gold.coins);
  });

  it("ses habitants parlent à leur hauteur, pas à celui qui passe dessous", () => {
    aloft.tick(on("nid", 20, 30), free);
    expect(aloft.talker).not.toBeNull();
    expect(aloft.zoneName(false)).toBe("Le Nid de montgolfières");
    aloft.leave();
    expect(aloft.zoneName(false)).toBeNull();
    aloft.tick(on("nid", 20, 30), free);
    aloft.tick(kart({ x: 7180, y: 13_450, h: 40, airborne: true }), free);
    expect(aloft.talker).toBeNull();
    expect(aloft.zoneName(false)).toBeNull();
  });

  it("sans planeur : le conseil, une fois ; pas de Descente, ni pendant un défi", () => {
    const [draft] = UPDRAFTS;
    const foot = kart({ x: draft.x, y: draft.y, h: draft.base });
    for (let k = 0; k < 200; k++) {
      aloft.tick(foot, { ...free, fly: false, held: true });
    }
    expect(said).toEqual(["hud.sky.locked"]);
    expect(aloft.tick(kart(pass(0)), { ...free, fly: false })).toBe(false);
    expect(aloft.tick(kart(pass(0)), { ...free, free: false })).toBe(false);
    expect(aloft.race.running).toBe(false);
    expect(aloft.tick(kart(pass(0)), free)).toBe(true);
    expect(aloft.round()).not.toBeNull();
    aloft.stop();
    expect(aloft.round()).toBeNull();
  });

  it("se montre et se retire sans rien laisser dans les scènes", () => {
    const [scene, far] = [new Scene(), new Scene()];
    aloft.show(scene, far, 3000, () => 0);
    expect(aloft.shown).toBe(true);
    const all = (root: Object3D) => {
      let n = 0;
      root.traverse(() => n++);
      return n;
    };
    const before = all(scene);
    aloft.render(0.1, 0, 25_330, 20_020, true);
    expect(all(scene)).toBe(before);
    aloft.hide();
    expect([scene.children.length, far.children.length]).toEqual([0, 0]);
  });
});
