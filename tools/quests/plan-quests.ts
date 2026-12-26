/**
 * Cherche où poser les objets des petites quêtes (quests/quest-table.ts) et où vivent
 * leurs bêtes, sur les données de l'île : au sec, hors des routes, des parcours et des
 * habitants, à portée d'un chemin praticable. Écrit quest-spots.data.ts ; propose aussi
 * une place pour un habitant (`--place=lieu zone` ou `--place=x,y zone`, sans rien
 * écrire).
 *
 *   npx esbuild tools/quests/plan-quests.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/plan-quests.mjs --log-level=warning --tsconfig=tsconfig.json \
 *     && node /tmp/plan-quests.mjs
 *
 * Ensuite : npx ng test (quest-table.spec.ts contrôle chaque place).
 */
import { writeFileSync } from "node:fs";
import {
  CARNET_PLACES,
  type CarnetRegionId,
} from "../../src/app/engine/hub/carnet/carnet-catalog";
import { propSighting } from "../../src/app/engine/hub/carnet/carnet-detect";
import { CHALLENGES } from "../../src/app/engine/hub/challenges/challenge-catalog";
import {
  clearDisk,
  planWay,
  trialStarts,
} from "../../src/app/engine/hub/challenges/course-planner";
import {
  SITE_RANGE,
  launchSpots,
} from "../../src/app/engine/hub/challenges/challenge-starts";
import { drivenPoints } from "../../src/app/engine/hub/challenges/testing/driven-points";
import { allThemes } from "../../src/app/engine/hub/challenges/theme-courses";
import { zoneBiomes } from "../../src/app/engine/hub/challenges/zone-biomes";
import { QUESTS } from "../../src/app/engine/hub/quests/quest-table";
import { villageNpcs } from "../../src/app/engine/hub/village/hub-village";
import type { Compass } from "../../src/app/engine/hub/village/zone-folk";
import { loadGround } from "../challenges/tool-ground";

const OUT = "src/app/engine/hub/quests/quest-spots.data.ts";
type Point = [number, number];

const { island, ground } = await loadGround();
const driven = drivenPoints();
const starts = launchSpots(CHALLENGES, island.info.sites).map(
  ({ x, y }): Point => [x, y]
);
/** L'entrée d'une course ou d'une arène, un kart en plus */
const ENTRANCE = SITE_RANGE + 140;
const entrances = island.info.sites
  .filter((site) => site.kind !== "place")
  .map((site): Point => [site.x, site.y]);
const folk: Point[] = [
  ...villageNpcs(),
  ...allThemes().map((t) => t.npc),
  ...(island.info.npcs ?? []),
].map((p): Point => [p.x, p.y]);
const near = (points: readonly Point[], x: number, y: number) =>
  Math.min(...points.map(([a, b]) => Math.hypot(a - x, b - y)));

/** Un disque plat, au sec, hors des routes et de tout ce qui est réservé */
function free(x: number, y: number, r: number): boolean {
  if (!clearDisk(ground, x, y, r, 0.35)) return false;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    if (ground.road(x + Math.cos(a) * r, y + Math.sin(a) * r)) return false;
  }
  return !ground.road(x, y) && !ground.reserved(x, y);
}

/** La route la plus proche, vers où regarder (px, degrés) ; null : plus loin que `reach` */
function road(x: number, y: number, reach: number): [number, number] | null {
  for (let r = 20; r <= reach; r += 10) {
    for (let turn = 0; turn < 360; turn += 5) {
      const a = (turn * Math.PI) / 180;
      if (ground.road(x + Math.sin(a) * r, y + Math.cos(a) * r)) {
        return [r, turn];
      }
    }
  }
  return null;
}

/** Les façades (leur modèle dépasse de loin leur obstacle) */
const shops: Point[] = [];
for (let ry = 0; ry < island.info.regionRows; ry++) {
  for (let rx = 0; rx < island.info.regionCols; rx++) {
    for (const prop of island.region(rx, ry)?.props ?? []) {
      if (island.info.propTypes[prop.type] === "shopprop") {
        shops.push([prop.x, prop.y]);
      }
    }
  }
}

/** Bien en vue : rien de solide autour, sauf dans quelques directions */
function open(x: number, y: number): boolean {
  if (near(shops, x, y) < 130) return false;
  let shut = 0;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    for (let d = 20; d <= 120; d += 10) {
      if (ground.blocked(x + Math.cos(a) * d, y + Math.sin(a) * d)) {
        shut++;
        break;
      }
    }
  }
  return shut <= 6;
}

function* rings(x: number, y: number, from: number, to: number) {
  for (let r = from; r <= to; r += 24) {
    const n = Math.max(12, Math.round((r * 2 * Math.PI) / 40));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r;
      yield [
        Math.round(x + Math.cos(a) * r),
        Math.round(y + Math.sin(a) * r),
      ] as Point;
    }
  }
}

const SIDES: Record<Compass, number> = {
  nord: 0,
  "nord-est": 45,
  est: 90,
  "sud-est": 135,
  sud: 180,
  "sud-ouest": 225,
  ouest: 270,
  "nord-ouest": 315,
};
const place = (id: string) => CARNET_PLACES.find((p) => p.id === id)!;

const asked = process.argv.find((arg) => arg.startsWith("--place="));
if (asked) {
  const [ax, ay] = asked.slice(8).split(",").map(Number);
  const { x, y } = ay ? { x: ax, y: ay } : place(asked.slice(8)).points[0];
  const zone = process.argv.at(-1) as CarnetRegionId;
  // (l'habitant déjà là : c'est lui qu'on déplace)
  const others = folk.filter(([a, b]) => Math.hypot(a - x, b - y) > 5);
  let n = 0;
  for (const [px, py] of rings(x, y, ay ? 0 : 120, 1400)) {
    if (
      free(px, py, 16) &&
      zoneBiomes(zone).includes(island.biomeAt(px, py)?.id ?? "") &&
      near(driven, px, py) > 60 &&
      // (l'entrée d'une course ou d'une arène passerait devant lui)
      near(entrances, px, py) > ENTRANCE &&
      near(starts, px, py) > 220 &&
      near(others, px, py) > 240
    ) {
      // (on le voit de la route)
      const way = road(px, py, 160);
      if (!way) continue;
      console.log(
        `${px} ${py} à ${Math.round(Math.hypot(px - x, py - y))} px,`,
        `la route à ${way[0]} px (rotation ${way[1]})`
      );
      if (++n >= 6) break;
    }
  }
  process.exit(0);
}

const out: Record<string, Point> = {};
for (const quest of QUESTS) {
  if (quest.kind === "find") {
    const { points, region } = place(quest.place!);
    const { x, y } = points[0];
    const from = trialStarts(ground, x, y, 8);
    for (const [px, py] of rings(x, y, 150, 700)) {
      if (
        free(px, py, 14) &&
        open(px, py) &&
        zoneBiomes(region).includes(island.biomeAt(px, py)?.id ?? "") &&
        near(driven, px, py) > 40 &&
        near(starts, px, py) > 150 &&
        near(folk, px, py) > 120 &&
        from.some((start) => planWay(ground, start, [px, py]))
      ) {
        out[quest.id] = [px, py];
        break;
      }
    }
  } else if (quest.kind === "spot") {
    const giver = villageNpcs().find((npc) => npc.id === quest.giver)!;
    const rare = island.info.rareFauna?.find(
      (one) => one.species === quest.species
    );
    const animals: Point[] = rare
      ? rare.spots.map(([x, y]): Point => [x, y])
      : [];
    for (let ry = 0; !rare && ry < island.info.regionRows; ry++) {
      for (let rx = 0; rx < island.info.regionCols; rx++) {
        for (const prop of island.region(rx, ry)?.props ?? []) {
          const seen = propSighting(island.info.propTypes[prop.type], prop);
          if (seen?.species === quest.species) animals.push([prop.x, prop.y]);
        }
      }
    }
    animals.sort(
      (a, b) =>
        Math.hypot(a[0] - giver.x, a[1] - giver.y) -
        Math.hypot(b[0] - giver.x, b[1] - giver.y)
    );
    // (la plus proche qui se rejoint en kart : un sol libre à côté d'elle ; pas sous
    // le nez de l'habitant, et du côté qu'il annonce)
    const from = trialStarts(ground, giver.x, giver.y, 1)[0];
    for (const [x, y] of animals.slice(0, 40)) {
      if (Math.hypot(x - giver.x, y - giver.y) < 350) continue;
      const angle = (Math.atan2(x - giver.x, giver.y - y) * 180) / Math.PI;
      const side = quest.toward ? SIDES[quest.toward] : angle;
      if (Math.abs(((((angle - side) % 360) + 540) % 360) - 180) > 40) continue;
      const at = trialStarts(ground, x, y, 1, 120)[0];
      if (at && from && (rare || planWay(ground, from, at))) {
        out[quest.id] = [Math.round(x), Math.round(y)];
        break;
      }
    }
    console.log(quest.id, `${animals.length} ${quest.species}`);
  } else {
    continue;
  }
  const at = out[quest.id];
  const giver = villageNpcs().find((npc) => npc.id === quest.giver);
  console.log(
    quest.id.padEnd(22),
    at
      ? `(${at.join(", ")}), à ${giver ? Math.round(Math.hypot(at[0] - giver.x, at[1] - giver.y)) : "?"} px de ${giver?.name}, ${island.biomeAt(at[0], at[1])?.id}`
      : "AUCUNE place"
  );
}
// Les farceurs (quest.flees) : d'où ils sont, quelques bonds plus loin, là où un kart va
const flights: Record<string, Point[]> = {};
for (const { id, flees } of QUESTS) {
  let at = out[id];
  const gone: Point[] = [];
  for (let n = 0; n < (flees?.length ?? 0); n++) {
    for (const [px, py] of rings(at[0], at[1], 130, 400)) {
      if (
        free(px, py, 14) &&
        open(px, py) &&
        near(driven, px, py) > 40 &&
        near(starts, px, py) > 150 &&
        near(folk, px, py) > 120 &&
        near([out[id], ...gone], px, py) > 90 &&
        planWay(ground, at, [px, py])
      ) {
        at = [px, py];
        gone.push(at);
        break;
      }
    }
  }
  if (flees) {
    flights[id] = gone;
    console.log(
      `${id} se sauve ${gone.length} fois sur ${flees.length} : ${gone.join(" puis ")}`
    );
  }
}
writeFileSync(
  OUT,
  `// Généré par tools/quests/plan-quests.ts : ne pas modifier à la main
/* eslint-disable */

/** Où est l'objet perdu, où vit la bête de chaque quête (px de la carte) */
export const QUEST_SPOTS: Readonly<Record<string, readonly [number, number]>> = {
${Object.entries(out)
  .map(([id, [x, y]]) => `  "${id}": [${x}, ${y}],`)
  .join("\n")}
};

/** Où se sauve un farceur, l'une après l'autre (px de la carte) */
export const QUEST_FLIGHTS: Readonly<
  Record<string, readonly (readonly [number, number])[]>
> = {
${Object.entries(flights)
  .map(
    ([id, list]) =>
      `  "${id}": [${list.map(([x, y]) => `[${x}, ${y}]`).join(", ")}],`
  )
  .join("\n")}
};
`
);
console.log(`écrit : ${OUT}`);
