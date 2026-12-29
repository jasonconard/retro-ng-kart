/** Ce que les outils des parcours écrivent : un tracé en surcharge, les plaisirs d'un défi */
import { readFileSync, writeFileSync } from "node:fs";
import type { CarnetRegionId } from "../../src/app/engine/hub/carnet/carnet-catalog";
import type {
  RegionCourses,
  TrialCourse,
} from "../../src/app/engine/hub/challenges/challenge-courses";
import type { CourseTreats } from "../../src/app/engine/hub/challenges/course-treats";
import { COURSE_TREATS_DATA } from "../../src/app/engine/hub/challenges/course-treats.data";
import { dataBody } from "./tool-ground";

const DIR = "src/app/engine/hub/challenges/";

/** Le contre-la-montre d'une zone remplacé dans challenge-overrides.data.ts */
export function writeOverrideTrial(
  overrides: Partial<Record<CarnetRegionId, RegionCourses>>,
  region: CarnetRegionId,
  trial: TrialCourse
) {
  const file = `${DIR}challenge-overrides.data.ts`;
  const text = readFileSync(file, "utf8");
  const before = dataBody(overrides);
  if (!text.includes(before)) {
    throw new Error(`${file} : forme inattendue, rien d'écrit`);
  }
  overrides[region] = { ...overrides[region], trial };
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
    `// Généré par tools/challenges/draw-trial.ts et plan-treats.ts : ne pas modifier
/* eslint-disable */
import type { CourseTreats } from "./course-treats";

export const COURSE_TREATS_DATA: Record<string, CourseTreats> = {
${body}
};
`
  );
}
