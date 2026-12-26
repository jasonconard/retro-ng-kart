/**
 * Propose des places pour les MARCHANDS DE ZONE
 * (src/app/engine/hub/village/zone-merchants.ts), sur les données de l'île : dans un
 * biome de la zone, au sec, à plat, bien en vue, au bord d'une route (30 à 160 px : on
 * les voit en passant), hors des parcours, des départs, des entrées de course, des objets
 * des quêtes et de tous ceux qui parlent. Rien n'est écrit : les places choisies sont
 * recopiées à la main, zone-merchants.spec.ts les contrôle.
 *
 *   npx esbuild tools/challenges/plan-merchants.ts --bundle --platform=node \
 *     --format=esm --outfile=/tmp/plan-merchants.mjs --log-level=warning \
 *     --tsconfig=tsconfig.json && node /tmp/plan-merchants.mjs [zone…] [--far]
 */
import { beachNpcs } from "../../src/app/engine/hub/beach/beach-folk";
import { brumevaseNpcs } from "../../src/app/engine/hub/brumevase/brumevase-folk";
import { canopyNpcs } from "../../src/app/engine/hub/canopy/canopy-folk";
import { canyonNpcs } from "../../src/app/engine/hub/canyon/canyon-folk";
import {
  CARNET_PLACES,
  CARNET_REGIONS,
  inRegion,
} from "../../src/app/engine/hub/carnet/carnet-catalog";
import { CHALLENGES } from "../../src/app/engine/hub/challenges/challenge-catalog";
import { clearDisk } from "../../src/app/engine/hub/challenges/course-planner";
import {
  SITE_RANGE,
  launchSpots,
} from "../../src/app/engine/hub/challenges/challenge-starts";
import { drivenPoints } from "../../src/app/engine/hub/challenges/testing/driven-points";
import { allThemes } from "../../src/app/engine/hub/challenges/theme-courses";
import { zoneBiomes } from "../../src/app/engine/hub/challenges/zone-biomes";
import { damNpcs } from "../../src/app/engine/hub/dam/dam-folk";
import { blackNpcs } from "../../src/app/engine/hub/eastcoast/black-folk";
import { cargoNpcs } from "../../src/app/engine/hub/eastcoast/cargo-folk";
import { fairNpcs } from "../../src/app/engine/hub/fair/fair-folk";
import { frogsNpcs } from "../../src/app/engine/hub/frogs/frogs-folk";
import { golfNpcs } from "../../src/app/engine/hub/golf/golf-folk";
import { isletNpcs } from "../../src/app/engine/hub/islets/islet-folk";
import { ixcaluneNpcs } from "../../src/app/engine/hub/ixcalune/ixcalune-folk";
import { orreryNpcs } from "../../src/app/engine/hub/orrery/orrery-folk";
import { climbNpcs } from "../../src/app/engine/hub/progression/climb-folk";
import { QUEST_SPOTS } from "../../src/app/engine/hub/quests/quest-spots.data";
import { relayNpcs } from "../../src/app/engine/hub/relay/relay-folk";
import { sandwormNpcs } from "../../src/app/engine/hub/sandworm/sandworm-folk";
import { toriiNpcs } from "../../src/app/engine/hub/torii/torii-folk";
import { villageNpcs } from "../../src/app/engine/hub/village/hub-village";
import { loadGround } from "./tool-ground";

type Point = readonly [number, number];
const at = (p: { x: number; y: number }): Point => [p.x, p.y];

const { island, ground } = await loadGround();
const talkers = [
  ...villageNpcs().filter((npc) => !npc.id.startsWith("marchand-")),
  ...allThemes().map((t) => t.npc),
  ...(island.info.npcs ?? []),
  ...isletNpcs(),
  ...climbNpcs(),
  ...canyonNpcs(),
  ...brumevaseNpcs(),
  ...fairNpcs(),
  ...golfNpcs(),
  ...sandwormNpcs(),
  ...ixcaluneNpcs(),
  ...toriiNpcs(),
  ...cargoNpcs(),
  ...blackNpcs(),
  ...canopyNpcs(),
  ...damNpcs(),
  ...beachNpcs(),
  ...frogsNpcs(),
  ...relayNpcs(),
  ...orreryNpcs(),
].map(at);
/** Ce qu'il faut tenir à distance, et de combien (px) */
const APART: [readonly Point[], number, string][] = [
  [talkers, 280, "habitant"],
  [launchSpots(CHALLENGES, island.info.sites).map(at), 260, "départ"],
  [island.info.sites.map(at), 330, "lieu"],
  // (l'entrée d'une course ou d'une arène, dans ses 420 px (SITE_RANGE),
  // passerait devant sa boutique : un kart en plus)
  [
    island.info.sites.filter((s) => s.kind !== "place").map(at),
    SITE_RANGE + 140,
    "entrée",
  ],
  [drivenPoints(), 60, "parcours"],
  [Object.values(QUEST_SPOTS), 160, "quête"],
];
const near = (points: readonly Point[], x: number, y: number) =>
  Math.min(...points.map(([a, b]) => Math.hypot(a - x, b - y)));

/** Les directions bouchées à moins de 110 px (16 en tout) */
function shut(x: number, y: number): number {
  let n = 0;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    for (let d = 16; d <= 110; d += 10) {
      if (ground.blocked(x + Math.cos(a) * d, y + Math.sin(a) * d)) {
        n++;
        break;
      }
    }
  }
  return n;
}

/** La route la plus proche : sa distance et son cap (degrés du kart) */
function road(x: number, y: number): [number, number] | null {
  for (let d = 20; d <= 160; d += 6) {
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d];
      // (une route de plain-pied, pas un pont au-dessus)
      if (
        ground.road(px, py) &&
        Math.abs(ground.heightAt(px, py) - ground.heightAt(x, y)) < d * 0.3 + 3
      ) {
        const turn = (Math.atan2(px - x, py - y) * 180) / Math.PI;
        return [d, Math.round((turn + 360) % 360)];
      }
    }
  }
  return null;
}

// (`--far` : même loin d'une route, là où il n'y en a pas)
const far = process.argv.includes("--far");
const asked = process.argv.slice(2).filter((arg) => arg !== "--far");
for (const { id, name } of CARNET_REGIONS) {
  if (asked.length > 0 && !asked.includes(id)) continue;
  const biomes = zoneBiomes(id);
  const places = CARNET_PLACES.filter((p) => inRegion(p, id));
  const lost: Record<string, number> = {};
  const lose = (why: string) => void (lost[why] = (lost[why] ?? 0) + 1);
  const found: { line: string; score: number; x: number; y: number }[] = [];
  for (const place of places) {
    const [{ x: cx, y: cy }] = place.points;
    for (let r = 60; r <= 1500; r += 40) {
      const n = Math.round((r * 2 * Math.PI) / 50);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const x = Math.round(cx + Math.cos(a) * r);
        const y = Math.round(cy + Math.sin(a) * r);
        if (!biomes.includes(island.biomeAt(x, y)?.id ?? "")) continue;
        // (ce qui l'écarte, compté : une zone sans place dit pourquoi)
        const close = APART.find(([points, d]) => near(points, x, y) < d);
        const way = road(x, y);
        if (!clearDisk(ground, x, y, 20, 0.33) || ground.reserved(x, y)) {
          lose("sol");
          continue;
        }
        if (close) {
          lose(close[2]);
          continue;
        }
        if (!way || way[0] < 30) {
          lose("route");
          if (!far) continue;
        }
        // (bien en vue, près de son lieu, près de la route)
        const walls = shut(x, y);
        const score = walls * 60 + r * 0.4 + (way?.[0] ?? 200);
        found.push({
          line: `${x}, ${y} · cap ${way?.[1]} · route à ${way?.[0]} px · ${place.name} (${place.id}) à ${r} px · bouché ${walls}/16 · ${island.biomeAt(x, y)?.id}`,
          score,
          x,
          y,
        });
      }
    }
  }
  found.sort((a, b) => a.score - b.score);
  const kept: typeof found = [];
  for (const one of found) {
    if (kept.every((k) => Math.hypot(k.x - one.x, k.y - one.y) > 600)) {
      kept.push(one);
    }
    if (kept.length === 7) break;
  }
  console.log(`\n${name} (${id}) : ${found.length} places`, lost);
  kept.forEach((one) => console.log(`  ${one.line}`));
}
