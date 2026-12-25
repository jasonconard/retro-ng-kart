import { describe, expect, it } from "vitest";
import { HIGH, HUT } from "../dam/dam-layout";
import { FLOOR_Z, onMap } from "../eastcoast/cargo-layout";
import { GROTTO } from "../grotto/grotto-layout";
import { PlatformSet } from "../hub-platforms";
import {
  FLOORS,
  OLD_TREE,
  VILLAGE,
  fromTree,
  treeH,
} from "../oldtree/old-tree";
import { DOME, LEVEL } from "../orrery/orrery-layout";
import { NOOKS, fromNook, nookFloor } from "../progression/nooks";
import {
  SANCTUARY,
  SHRINE,
  Z,
  fromSanctuary,
  fromShrine,
} from "../sanctuary/sanctuary";
import { TINY_VILLAGE, fromVillage } from "../tiny/tiny-village";
import {
  type InteriorPlan,
  Interiors,
  Plan,
  tunnelNets,
} from "./interior-plan";

interface NodeFs {
  readFileSync(path: string, encoding: string): string;
}
const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
const info = JSON.parse(
  fs.readFileSync("src/assets/hub/island1/island.json", "utf8")
);
const set = new PlatformSet(info.platforms, info.decks);
const inside = new Interiors({
  tunnels: info.tunnels,
  halls: info.halls,
  ground: { isRoad: () => false, solidAt: () => false },
  volumes: [
    {
      id: "station",
      box: info.station.box,
      low: info.station.z,
      high: info.station.volume[1],
      floor: (x, y, level) => set.floor(x, y, level),
      exits: [],
    },
    {
      id: "vaisseau",
      box: info.mothership.box,
      low: info.mothership.z,
      high: info.mothership.z + 400,
      floor: (x, y, level) => set.floor(x, y, level),
      exits: [],
    },
  ],
});

const driven = new Set([Plan.floor, Plan.road, Plan.water]);
/** Le kart est là, sur ce plan, à un endroit où l'on roule */
function here(x: number, y: number, h: number, key: string): InteriorPlan {
  const plan = inside.at(x, y, h);
  expect(plan?.key, `${x}, ${y}, ${h}`).toBe(key);
  expect(driven.has(plan!.at(x, y)), `${key} : ${Plan[plan!.at(x, y)]}`).toBe(
    true
  );
  const [x0, y0, x1, y1] = plan!.box;
  expect(x > x0 && x < x1 && y > y0 && y < y1, `${key} : son cadre`).toBe(true);
  return plan!;
}

describe("les plans d'intérieur", () => {
  it("dehors : aucun plan, la carte de l'île", () => {
    expect(inside.at(12_750, 14_480, 20)).toBeNull();
    expect(inside.at(OLD_TREE.x + 130, OLD_TREE.y, OLD_TREE.base)).toBeNull();
  });

  it("chaque terrier a le sien, sa sortie dessus", () => {
    for (const nook of NOOKS) {
      const at = fromNook(nook, 0, 10);
      const plan = here(at.x, at.y, nookFloor(nook, 0, 10), nook.id);
      expect(plan.marks.filter((one) => one.kind === "exit")).toHaveLength(1);
      expect(plan.at(...spot(fromNook(nook, nook.half + 6, 20)))).toBe(
        Plan.rock
      );
    }
  });

  it("le vieil arbre : trois étages, chacun son plan, ses puits et ses parois", () => {
    const low = spot(fromTree(VILLAGE.u + 30, VILLAGE.v + 10));
    here(...low, treeH(FLOORS[0]), "arbre-0");
    const first = spot(fromTree(64, 20));
    const plan = here(...first, treeH(FLOORS[1]), "arbre-1");
    expect(plan.storey).toEqual([2, 3]);
    // (le premier puits : le vide, vu d'ici)
    expect(plan.at(...spot(fromTree(-40, -8)))).toBe(Plan.drop);
    const top = here(...spot(fromTree(-140, 230)), treeH(FLOORS[2]), "arbre-2");
    expect(top.marks.map((one) => one.kind)).toEqual(["exit"]);
  });

  it("le sanctuaire : la nef est de l'eau, la terrasse d'en face un vide ou un mur", () => {
    const deck = here(
      ...spot(fromSanctuary(-60, -120)),
      SANCTUARY.base + Z.deck,
      "sanctuaire-1"
    );
    expect(deck.at(...spot(fromSanctuary(-60, 24)))).toBe(Plan.water);
    expect(deck.at(...spot(fromSanctuary(-60, 230)))).toBe(Plan.ledge);
    expect(deck.at(...spot(fromSanctuary(20, 100)))).toBe(Plan.drop);
    const first = here(
      ...spot(fromSanctuary(-60, 230)),
      SANCTUARY.base + Z.first,
      "sanctuaire-2"
    );
    expect(first.at(...spot(fromSanctuary(20, 220)))).toBe(Plan.ledge);
    const s = fromShrine(80, -20);
    here(...spot(fromSanctuary(s.u, s.v)), SANCTUARY.base + Z.tower, "temple");
    expect(Math.hypot(s.u - SHRINE.u, s.v - SHRINE.v)).toBeLessThan(SHRINE.r);
  });

  it("Chapeau-Bas, la grotte, la hutte, la coupole, la soute", () => {
    here(...spot(fromVillage(20, -30)), TINY_VILLAGE.base, TINY_VILLAGE.id);
    const cave = here(GROTTO.x - 40, GROTTO.y + 20, 5, "grotte-0");
    expect(cave.at(GROTTO.x + 68, GROTTO.y + 8)).toBe(Plan.water);
    here(HUT.x, HUT.y, HIGH, "hutte");
    here(DOME.x + 25, DOME.y, LEVEL, "coupole");
    here(...onMap(0, 0), FLOOR_Z, "soute");
  });

  it("les tunnels bout à bout n'ont qu'un plan, chacun a une sortie", () => {
    const nets = tunnelNets(info.tunnels);
    expect(nets.flat()).toHaveLength(info.tunnels.length);
    // (le tunnel sous la mer du prélude : douze tronçons)
    expect(Math.max(...nets.map((net) => net.length))).toBeGreaterThan(11);
    for (const [n, net] of nets.entries()) {
      const [k] = net;
      const { a, b } = info.tunnels[k];
      const plan = here(
        (a[0] + b[0]) / 2,
        (a[1] + b[1]) / 2,
        (a[2] + b[2]) / 2,
        `tunnel-${n}`
      );
      expect(plan.marks.length, `tunnel-${n}`).toBeGreaterThan(0);
    }
  });

  it("les halls, la station et le vaisseau : leur piste se voit", () => {
    for (const [k, [x0, y0, x1, y1]] of info.halls.entries()) {
      here((x0 + x1) / 2, (y0 + y1) / 2, 0, `hall-${k}`);
    }
    const [sx, sy, sz] = info.station.arrival;
    here(sx, sy, sz, "station");
    const [mx, my] = info.mothership.start;
    here(mx, my, info.mothership.z, "vaisseau");
  });
});

function spot({ x, y }: { x: number; y: number }): [number, number] {
  return [x, y];
}
