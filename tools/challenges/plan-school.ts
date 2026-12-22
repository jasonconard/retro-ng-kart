/**
 * Contrôle le STAND DE TIR de l'école des armes (src/app/engine/hub/school/exam-specs.ts
 * SCHOOL_SITE) sur les données de l'île : son terrain rond praticable et plat, hors des
 * parcours des défis (socle et thèmes) et des relais, la guérite, les plots et toutes
 * les cibles des examens au sec et dégagés. Rien n'est écrit : le stand est en données
 * à la main (la carte n'est pas régénérée).
 *
 *   npx esbuild tools/challenges/plan-school.ts --bundle --platform=node \
 *     --format=esm --outfile=/tmp/plan-school.mjs --log-level=warning \
 *     && node /tmp/plan-school.mjs
 *
 * Avec `--chercher` : les terrains libres les plus proches du village (pour déplacer
 * le stand si la carte change autour).
 */
import { COURSES } from "../../src/app/engine/hub/challenges/challenge-courses";
import {
  THEME_COURSES,
  allThemes,
} from "../../src/app/engine/hub/challenges/theme-courses";
import { CARNET_REGIONS } from "../../src/app/engine/hub/carnet/carnet-catalog";
import {
  FLAT_GRADE,
  clearDisk,
  freeAt,
} from "../../src/app/engine/hub/challenges/course-planner";
import {
  EXAM_CHALLENGES,
  INSTRUCTOR,
  SCHOOL_SITE,
} from "../../src/app/engine/hub/school/exam-specs";
import { loadGround, takeCourse } from "./tool-ground";

const { island, ground } = await loadGround();
for (const region of CARNET_REGIONS) takeCourse(ground, COURSES[region.id] ?? {});
for (const t of allThemes()) {
  ground.taken.push([t.start.x, t.start.y, 170], [t.npc.x, t.npc.y, 60]);
  for (const p of t.pads ?? []) ground.taken.push([p.x, p.y, 170]);
  for (const p of t.items ?? []) ground.taken.push([p.x, p.y, 60]);
  for (const g of t.route ? [...t.route.gates, t.route.finish] : []) {
    ground.taken.push([g.x, g.y, 140]);
  }
}
for (const zone of Object.values(THEME_COURSES)) {
  if (zone?.relay) ground.taken.push([zone.relay.x, zone.relay.y, 80]);
}

const village = island.info.sites.find((s) => s.kind === "village");
if (process.argv.includes("--chercher") && village) {
  const found: string[] = [];
  for (let d = 300; d <= 2000 && found.length < 12; d += 40) {
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2;
      const x = village.x + Math.cos(a) * d;
      const y = village.y + Math.sin(a) * d;
      if (clearDisk(ground, x, y, SCHOOL_SITE.radius, FLAT_GRADE)) {
        found.push(`(${Math.round(x)}, ${Math.round(y)}) à ${d} px du village`);
      }
    }
  }
  console.log(found.join("\n") || "aucun terrain libre");
}

const faults: string[] = [];
if (!clearDisk(ground, SCHOOL_SITE.x, SCHOOL_SITE.y, SCHOOL_SITE.radius, FLAT_GRADE)) {
  faults.push("le terrain du stand n'est pas libre et plat");
}
const check = (what: string, x: number, y: number) => {
  if (!freeAt(ground, x, y, FLAT_GRADE)) {
    faults.push(`${what} (${Math.round(x)}, ${Math.round(y)}) pas praticable`);
  }
};
check("la guérite", INSTRUCTOR.x, INSTRUCTOR.y);
for (const exam of EXAM_CHALLENGES) {
  const spec = exam.exam!;
  check(`${spec.id} : départ`, spec.start.x, spec.start.y);
  for (const p of [...spec.posts, ...spec.crosses, ...spec.turrets]) {
    check(`${spec.id} : cible`, p.x, p.y);
  }
}
if (village) {
  console.log(
    `stand à ${Math.round(Math.hypot(SCHOOL_SITE.x - village.x, SCHOOL_SITE.y - village.y))} px du village (${village.x}, ${village.y})`
  );
}
console.log(faults.length ? faults.join("\n") : "stand de tir : tout est praticable");
process.exit(faults.length ? 1 : 0);
