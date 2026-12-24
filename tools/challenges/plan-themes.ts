/**
 * Pose les parcours des défis THÉMATIQUES (theme-table.ts) et les relais des zones sur
 * l'île (src/app/engine/hub/challenges/theme-courses.ts), dans les biomes de leur
 * zone, autour de leur lieu, sans marcher sur les parcours du socle ni l'un sur
 * l'autre (theme-planner.ts). Écrit theme-courses.data.ts.
 *
 *   npx esbuild tools/challenges/plan-themes.ts --bundle --platform=node \
 *     --format=esm --outfile=/tmp/plan-themes.mjs --log-level=warning \
 *     && node /tmp/plan-themes.mjs [zone…]
 *
 * Avec des zones en argument, seules celles-là sont reposées (les autres gardées).
 * Avec `--ajoute`, rien n'est reposé : seuls les défis de la table sans parcours sont
 * posés, autour de ceux qui existent (leurs records restent valables).
 * Ensuite : npx ng test (theme-planner.spec.ts contrôle chaque zone).
 */
import { writeFileSync } from "node:fs";
import {
  CARNET_PLACES,
  CARNET_REGIONS,
  CarnetPlace,
  CarnetRegionId,
} from "../../src/app/engine/hub/carnet/carnet-catalog";
import { regionPlaceList } from "../../src/app/engine/hub/challenges/challenge-catalog";
import {
  COURSES,
  TrialCourse,
} from "../../src/app/engine/hub/challenges/challenge-courses";
import type {
  ThemeCourse,
  ZoneThemes,
} from "../../src/app/engine/hub/challenges/theme-courses";
import { THEME_COURSES_DATA } from "../../src/app/engine/hub/challenges/theme-courses.data";
import { THEME_TABLE } from "../../src/app/engine/hub/challenges/theme-table";
import {
  nearestTrialPoint,
  planTrial,
  trialStarts,
} from "../../src/app/engine/hub/challenges/course-planner";
import {
  npcSpot,
  planItems,
  planPads,
  planRings,
  relaySpot,
  themeFaults,
} from "../../src/app/engine/hub/challenges/theme-planner";
import type { CourseGround } from "../../src/app/engine/hub/challenges/course-ground";
import {
  biomeGround,
  dataBody,
  loadGround,
  routeGrip,
  takeCourse,
} from "./tool-ground";
import { zoneBiomes } from "../../src/app/engine/hub/challenges/zone-biomes";

const OUT = "src/app/engine/hub/challenges/theme-courses.data.ts";

const adding = process.argv.includes("--ajoute");
const only = process.argv
  .slice(2)
  .filter((arg) => !arg.startsWith("--")) as CarnetRegionId[];
const { island, ground } = await loadGround();
const out: Partial<Record<CarnetRegionId, ZoneThemes>> =
  structuredClone(THEME_COURSES_DATA);

/** Les points d'un parcours thématique réservés pour les suivants */
function takeTheme(g: CourseGround, theme: ThemeCourse) {
  const r = 170;
  g.taken.push([theme.start.x, theme.start.y, r]);
  g.taken.push([theme.npc.x, theme.npc.y, 60]);
  for (const gate of theme.route
    ? [...theme.route.gates, theme.route.finish]
    : []) {
    g.taken.push([gate.x, gate.y, 140]);
  }
  for (const ramp of theme.ramps ?? []) {
    g.taken.push([ramp.a[0], ramp.a[1], 260]);
    g.taken.push([ramp.b[0], ramp.b[1], 260]);
  }
  for (const pad of theme.pads ?? []) g.taken.push([pad.x, pad.y, r]);
  for (const item of theme.items ?? []) g.taken.push([item.x, item.y, 60]);
}

// (le socle de toutes les zones réservé, puis les thèmes gardés)
for (const region of CARNET_REGIONS) {
  takeCourse(ground, COURSES[region.id] ?? {});
}
for (const region of CARNET_REGIONS) {
  if (adding || (only.length > 0 && !only.includes(region.id))) {
    for (const theme of out[region.id]?.themes ?? []) takeTheme(ground, theme);
    const relay = out[region.id]?.relay;
    if (relay) ground.taken.push([relay.x, relay.y, 80]);
  }
}

const crow = (a: CarnetPlace, b: CarnetPlace) =>
  Math.hypot(a.points[0].x - b.points[0].x, a.points[0].y - b.points[0].y);

/** Un tracé d'un lieu de la zone à un autre (ou vers des points dans ses biomes) */
/** Les paires de lieux déjà prises par un tracé de la zone (« a|b ») */
const usedPairs = new Set<string>();

function planRoute(
  region: CarnetRegionId,
  near: CarnetPlace,
  local: ReturnType<typeof biomeGround>
): TrialCourse | null {
  const list = regionPlaceList(region);
  const tries: { to: string; x: number; y: number }[] = list
    .filter((b) => b !== near && crow(near, b) >= 1300 && crow(near, b) <= 3600)
    .sort(
      (a, b) => Math.abs(crow(near, a) - 2300) - Math.abs(crow(near, b) - 2300)
    )
    .slice(0, 4)
    .map((b) => ({ to: b.name, x: b.points[0].x, y: b.points[0].y }));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    tries.push({
      to: "*",
      x: near.points[0].x + Math.cos(a) * 2200,
      y: near.points[0].y + Math.sin(a) * 2200,
    });
  }
  const from = trialStarts(local, near.points[0].x, near.points[0].y);
  if (from.length === 0) return null;
  let best: { ratio: number; route: TrialCourse } | null = null;
  for (const t of tries) {
    const to = nearestTrialPoint(local, t.x, t.y, 500);
    if (!to) continue;
    const route = planTrial(ground, from, to);
    if (!route || route.length < 1300 || route.length > 4200) continue;
    if (local.reserved(route.finish.x, route.finish.y)) continue;
    route.from = near.name;
    // (ni la même paire qu'un autre tracé de la zone, ni à l'envers)
    route.to =
      t.to === "*"
        ? CARNET_PLACES.filter((p) => !p.stamps && p !== near)
            .map((p) => ({
              p,
              d: Math.hypot(
                p.points[0].x - route.finish.x,
                p.points[0].y - route.finish.y
              ),
            }))
            .sort((p, q) => p.d - q.d)[0].p.name
        : t.to;
    if (
      usedPairs.has(`${route.from}|${route.to}`) ||
      usedPairs.has(`${route.to}|${route.from}`)
    ) {
      continue;
    }
    const ratio =
      route.length /
      Math.hypot(
        route.finish.x - route.start.x,
        route.finish.y - route.start.y
      );
    if (!best || ratio < best.ratio) best = { ratio, route };
    if (ratio < 1.35) break;
  }
  if (best) usedPairs.add(`${best.route.from}|${best.route.to}`);
  return best?.route ?? null;
}

for (const region of CARNET_REGIONS) {
  if (only.length > 0 && !only.includes(region.id)) continue;
  const entries = THEME_TABLE[region.id] ?? [];
  const local = biomeGround(island, ground, zoneBiomes(region.id));
  const list = regionPlaceList(region.id);
  const kept = adding ? out[region.id] : undefined;
  const zone: ZoneThemes = { themes: [...(kept?.themes ?? [])] };
  for (const theme of zone.themes) {
    if (theme.route) usedPairs.add(`${theme.route.from}|${theme.route.to}`);
  }
  for (const entry of entries) {
    if (kept?.themes.some((t) => t.id === `${entry.family}-${region.id}`)) {
      continue;
    }
    const t0 = Date.now();
    const near = list.find((p) => p.id === entry.near) ?? list[0];
    const p = near.points[0];
    const id = `${entry.family}-${region.id}`;
    let found: Omit<ThemeCourse, "id" | "family" | "npc"> | null = null;
    switch (entry.family) {
      case "rings":
        // (pas la place autour de son lieu : autour des autres lieux de la zone)
        found = planRings(local, p.x, p.y);
        for (const other of list) {
          if (found) break;
          if (other !== near)
            found = planRings(local, other.points[0].x, other.points[0].y);
        }
        break;
      case "precision":
        found = planPads(local, p.x, p.y);
        break;
      case "collect":
        found = planItems(local, p.x, p.y);
        break;
      default: {
        // (pas de tracé depuis son lieu : depuis un autre lieu de la zone)
        let route = planRoute(region.id, near, local);
        for (const other of list) {
          if (route) break;
          if (other !== near) route = planRoute(region.id, other, local);
        }
        found = route ? { start: route.start, route } : null;
      }
    }
    if (!found) {
      console.log(`${id}: AUCUN parcours`);
      continue;
    }
    const npc = npcSpot(local, found.start, [
      ...(found.items ?? []),
      ...(found.pads ?? []),
    ]);
    if (!npc) {
      console.log(`${id}: pas de place pour le donneur`);
      continue;
    }
    const theme: ThemeCourse = { id, family: entry.family, ...found, npc };
    const faults = themeFaults(ground, theme);
    takeTheme(ground, theme);
    zone.themes.push(theme);
    const d = Math.round(Math.hypot(theme.start.x - p.x, theme.start.y - p.y));
    console.log(
      `${id}: à ${d} px de ${near.name}${theme.route ? ` → ${theme.route.to}, ${theme.route.length} px` : ""}${theme.rings ? `, ${theme.rings.length} anneaux` : ""}${theme.pads ? `, ${theme.pads.length} cibles` : ""}${theme.items ? `, ${theme.items.length} objets` : ""} (${((Date.now() - t0) / 1000).toFixed(1)} s)${faults.length > 0 ? ` DÉFAUTS : ${faults.join(" ; ")}` : ""}`
    );
  }
  // Le relais : près du premier lieu de la zone (sinon d'un autre)
  let relay: { x: number; y: number } | null = kept?.relay ?? null;
  for (const place of list) {
    if (relay) break;
    relay = relaySpot(local, place.points[0].x, place.points[0].y);
  }
  {
    if (relay) {
      zone.relay = relay;
      ground.taken.push([relay.x, relay.y, 80]);
    } else {
      console.log(`${region.id}: pas de relais`);
    }
  }
  out[region.id] = zone;
}

// Le sol le long de chaque tracé (toutes les zones, reposées ou gardées) : le rival,
// le fuyard, le front y ralentissent comme le kart (theme-rules.ts RoutePath)
for (const zone of Object.values(out)) {
  for (const theme of zone?.themes ?? []) {
    // (`--ajoute` : les parcours gardés gardent aussi leur sol, leurs temps avec)
    if (theme.route && !(adding && theme.grip)) {
      theme.grip = routeGrip(island, theme.route.path);
    }
  }
}

writeFileSync(
  OUT,
  `// Généré par tools/challenges/plan-themes.ts : ne pas modifier à la main
// (une zone se reprend dans theme-overrides.ts)
/* eslint-disable */
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { ZoneThemes } from "./theme-courses";

export const THEME_COURSES_DATA: Partial<Record<CarnetRegionId, ZoneThemes>> =
${dataBody(out)};
`
);
console.log(`écrit : ${OUT}`);
