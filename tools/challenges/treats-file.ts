/** Ce que les outils des parcours écrivent : un tracé en surcharge, les plaisirs d'un défi */
import { readFileSync, writeFileSync } from "node:fs";
import type { CarnetRegionId } from "../../src/app/engine/hub/carnet/carnet-catalog";
import type {
  DriftCourse,
  RegionCourses,
  TrialCourse,
} from "../../src/app/engine/hub/challenges/challenge-courses";
import type { CourseTreats } from "../../src/app/engine/hub/challenges/course-treats";
import { COURSE_TREATS_DATA } from "../../src/app/engine/hub/challenges/course-treats.data";
import { dataBody } from "./tool-ground";

const DIR = "src/app/engine/hub/challenges/";

/** Le contre-la-montre ou le drift d'une zone remplacé dans challenge-overrides.data.ts */
export function writeOverride(
  overrides: Partial<Record<CarnetRegionId, RegionCourses>>,
  region: CarnetRegionId,
  course: { trial: TrialCourse } | { drift: DriftCourse }
) {
  const file = `${DIR}challenge-overrides.data.ts`;
  const text = readFileSync(file, "utf8");
  const before = dataBody(overrides);
  if (!text.includes(before)) {
    throw new Error(`${file} : forme inattendue, rien d'écrit`);
  }
  overrides[region] = { ...overrides[region], ...course };
  writeFileSync(
    file,
    text.replace(before, () => dataBody(overrides))
  );
  console.log(`écrit : ${file} (${region})`);
}

const treats: Record<string, CourseTreats> = { ...COURSE_TREATS_DATA };

/** Les plaisirs d'un défi (null : retirés) dans course-treats.data.ts */
export function writeTreats(id: string, value: CourseTreats | null) {
  if (value) {
    treats[id] = value;
  } else {
    delete treats[id];
  }
  const body = Object.keys(treats)
    .sort()
    .map((key) => `  "${key}": ${JSON.stringify(treats[key])},`)
    .join("\n");
  writeFileSync(
    `${DIR}course-treats.data.ts`,
    `// Généré par tools/challenges/plan-treats.ts et plan-tour-treats.ts : ne pas modifier
/* eslint-disable */
import type { CourseTreats } from "./course-treats";

export const COURSE_TREATS_DATA: Record<string, CourseTreats> = {
${body}
};
`
  );
}
