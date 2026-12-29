/**
 * Les contre-la-montre DESSINÉS À LA MAIN (2026-12-29) : de longues courbes enchaînées,
 * chacune assez longue pour charger un mini-turbo, des mini-tremplins et des bosses dans
 * les bouts droits, des pièces, un raccourci. Le dessin est ici (DRAWN) ; l'outil en tire
 * la ligne, les portes, les plaisirs posés sur le vrai sol, puis les fait CONDUIRE : une
 * conduite propre, et une qui dérape.
 *
 *   npx esbuild tools/challenges/draw-trial.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/draw-trial.mjs --log-level=warning --tsconfig=tsconfig.json \
 *     && node /tmp/draw-trial.mjs [zone…] [--ecrit]
 *
 * Écrit : challenge-overrides.data.ts (le tracé), course-treats.data.ts (les plaisirs).
 * Ensuite : measure-times.ts --ecrit, puis npx ng test (challenge-audit.spec.ts).
 */
import { writeFileSync } from "node:fs";
import type { CarnetRegionId } from "../../src/app/engine/hub/carnet/carnet-catalog";
import {
  RAMP,
  type CourseGate,
  type TrialCourse,
} from "../../src/app/engine/hub/challenges/challenge-courses";
import {
  DRAWN_DRIFT_MEDALS,
  DRIFT_TIME,
} from "../../src/app/engine/hub/challenges/challenge-catalog";
import { GENERATED_OVERRIDES } from "../../src/app/engine/hub/challenges/challenge-overrides.data";
import { courseFaults } from "../../src/app/engine/hub/challenges/course-planner";
import type { CourseTreats } from "../../src/app/engine/hub/challenges/course-treats";
import {
  driveDrift,
  driveRoute,
} from "../../src/app/engine/hub/challenges/testing/challenge-drives";
import type { IslandStrip } from "../../src/app/engine/hub/hub-platforms";
import { bench } from "./bench-ground";
import { driftOf } from "./drawn-drift";
import { writeOverride, writeTreats } from "./treats-file";
import {
  type Way,
  bumpPair,
  coinsOver,
  coinsAlong,
  hopAt,
  wayAlong,
  wayRounded,
} from "./way";

interface Drawn {
  region: CarnetRegionId;
  from: string;
  to: string;
  /** Le départ, les coins (arrondis à `radius`, ou au leur), l'arrivée */
  corners: [number, number, number?][];
  radius: number;
  /** Les portes : au plus près de ces points de la ligne */
  gates: [number, number][];
  half: number;
  finishTurn: number;
  /** Les lignes d'un pilote qui coupe : par ces coins (les portes restent à passer) */
  cuts: [number, number, number?][][];
  /** Mini-tremplins : où (au plus près de la ligne), l'écart (px, > 0 : à droite) */
  hops: [[number, number], number][];
  /** Bosses de terre : où est la première, l'écart, combien */
  bumps: [[number, number], number, number][];
  /** Pièces en file le long de la ligne : où est la première, l'écart, combien */
  coins: [[number, number], number, number][];
  /** Pièces d'un raccourci : d'un point à l'autre, combien */
  loose: [[number, number], [number, number], number][];
  /** Un raccourci : son tremplin (le pied, le cap vers…) et ses pièces à la main */
  vaults: { foot: [number, number]; toward: [number, number] }[];
}

const DRAWN: Record<string, Drawn> = {
  sud: {
    region: "sud",
    from: "Base Tharsis",
    to: "Palais de la Soirée de Gala",
    corners: [
      [5330, 16_819],
      [5880, 16_490],
      [6430, 16_835],
      [6850, 16_080],
      [7480, 16_480],
      [8230, 16_420],
      [8545, 15_430],
      [9313, 15_571],
    ],
    radius: 290,
    gates: [
      [5600, 16_650],
      [6090, 16_590],
      [6680, 16_380],
      [7160, 16_270],
      [7830, 16_450],
      [8340, 16_050],
      [8800, 15_480],
    ],
    half: 60,
    finishTurn: 90,
    cuts: [
      // (le petit cratère, tout droit)
      [
        [5330, 16_819],
        [5880, 16_490],
        [6120, 16_600],
        [6660, 16_390],
        [6850, 16_080],
        [7480, 16_480],
        [8230, 16_420],
        [8545, 15_430],
        [9313, 15_571],
      ],
    ],
    hops: [
      [[5560, 16_682], 0],
      [[8365, 15_960], 0],
    ],
    bumps: [[[7690, 16_463], 30, 3]],
    coins: [
      [[6190, 16_700], 0, 5],
      [[6860, 16_215], 0, 5],
      [[8950, 15_505], 0, 5],
    ],
    // (le petit cratère)
    loose: [[[6290, 16_520], [6480, 16_443], 5]],
    vaults: [],
  },
};

/**
 * Les drifts dessinés : une porte par courbe, un peu après son milieu ; les deux
 * suivantes se voient de loin
 */
const DRIFTS: Record<
  string,
  Pick<Drawn, "region" | "corners" | "radius" | "half">
> = {
  campagne: {
    region: "campagne",
    corners: [
      [8990, 12_360],
      [9380, 12_640],
      [8830, 13_110],
      [9330, 13_680],
      [10_020, 13_440],
      [9700, 12_840],
      [9960, 12_400],
      [9460, 12_130],
    ],
    radius: 270,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  desert: {
    region: "desert",
    corners: [
      [20_810, 13_867],
      [20_615, 13_269],
      [19_893, 13_694],
      [19_578, 13_032],
      [20_075, 12_532],
      [19_413, 12_155],
      [19_646, 11_532],
      [19_251, 11_265],
    ],
    radius: 253,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  nord: {
    region: "nord",
    corners: [
      [14_173, 8143],
      [14_076, 8693],
      [14_776, 8933],
      [14_667, 9623],
      [14_042, 9716],
      [13_917, 10_457],
      [13_106, 10_270],
      [13_236, 9745],
    ],
    radius: 259,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  toundra: {
    region: "toundra",
    corners: [
      [12_054, 4179],
      [12_639, 4361],
      [12_617, 5076],
      [11_763, 5301],
      [12_270, 6009],
      [11_698, 6492],
      [11_389, 5896],
      [10_862, 5967],
    ],
    radius: 245,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  ville: {
    region: "ville",
    corners: [
      [4211, 9636],
      [4664, 9315],
      [5297, 9747],
      [5616, 8754],
      [6385, 9185],
      [6128, 9846],
      [6594, 10_271],
      [6304, 10_691],
    ],
    radius: 276,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  sakura: {
    region: "sakura",
    corners: [
      [4966, 6487],
      [5383, 6972],
      [4636, 7421],
      [4228, 6719],
      [3548, 7263],
      [2988, 6696],
      [3689, 6214],
      [3536, 5738],
    ],
    radius: 283,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  volcan: {
    region: "volcan",
    corners: [
      [26_354, 7810],
      [26_839, 8383],
      [27_264, 7590],
      [26_678, 7098],
      [27_072, 6533],
      [26_482, 6136],
      [26_057, 6528],
      [26_239, 6952],
    ],
    radius: 248,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  basalte: {
    region: "basalte",
    corners: [
      [26_603, 10_576],
      [26_881, 11_134],
      [26_200, 11_265],
      [26_082, 12_018],
      [25_371, 11_853],
      [25_441, 11_149],
      [24_618, 11_046],
      [24_788, 10_488],
    ],
    radius: 245,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  montagne: {
    region: "montagne",
    corners: [
      [20_643, 5079],
      [20_392, 4508],
      [19_794, 4661],
      [19_715, 5438],
      [20_653, 5395],
      [20_409, 6142],
      [20_943, 6485],
      [20_802, 6949],
    ],
    radius: 250,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  bambou: {
    region: "bambou",
    corners: [
      [4398, 5043],
      [4670, 4541],
      [4176, 4195],
      [4317, 3663],
      [3741, 3283],
      [4166, 2676],
      [4853, 2882],
      [4643, 3475],
    ],
    radius: 246,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  gres: {
    region: "gres",
    corners: [
      [26_507, 19_160],
      [26_025, 18_797],
      [25_524, 19_196],
      [25_019, 18_770],
      [25_264, 18_107],
      [24_558, 17_702],
      [25_033, 17_146],
      [25_489, 17_362],
    ],
    radius: 264,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  sud: {
    region: "sud",
    corners: [
      [4482, 16_676],
      [4747, 16_061],
      [5591, 16_223],
      [5491, 15_349],
      [4836, 15_228],
      [4504, 15_801],
      [3938, 15_596],
      [3563, 16_025],
    ],
    radius: 270,
    half: 48,
  },
  // (trouvé par plan-drifts.ts)
  cote: {
    region: "cote",
    corners: [
      [2174, 7282],
      [2031, 7873],
      [2672, 8016],
      [3061, 7397],
      [3804, 7755],
      [3861, 6973],
      [3282, 6792],
      [2929, 7254],
    ],
    radius: 249,
    half: 48,
  },
};

const args = process.argv.slice(2);
const write = args.includes("--ecrit");
const only = args.filter((a) => !a.startsWith("--"));
const { island, ground, pilot, withRamps, ownRamps } = await bench();
// (en jeu un kart en l'air passe au-dessus d'un garde-fou : sa hauteur, sans les modèles)
const RAIL = island.info.propTypes.indexOf("parapet");
island.solidHeight = (type) => (type === RAIL ? 8 : undefined);

for (const [id, d] of Object.entries(DRAWN)) {
  if (only.length > 0 && !only.includes(id)) continue;
  const way: Way = wayRounded(d.corners, d.radius);
  const h = (x: number, y: number) => ground.heightAt(x, y);
  const gateAt = (s: number): CourseGate => {
    const p = way.at(s);
    return {
      x: round(p.x),
      y: round(p.y),
      z: round(h(p.x, p.y)),
      rotation: round(p.rotation),
      half: d.half,
    };
  };
  const finish = { ...gateAt(way.length), rotation: d.finishTurn };
  const first = way.at(0);
  const trial: TrialCourse = {
    from: d.from,
    to: d.to,
    start: {
      x: d.corners[0][0],
      y: d.corners[0][1],
      rotation: round(first.rotation),
    },
    gates: d.gates.map(([x, y]) => gateAt(way.near(x, y))),
    finish,
    path: way.points(54).map(([x, y]) => [round(x), round(y)]),
    length: Math.round(way.length),
  };
  const hops = d.hops.map(([p, o]) => hopAt(way, h, way.near(...p), o));
  const vaults: IslandStrip[] = d.vaults.map(({ foot, toward }) => {
    const l = Math.hypot(toward[0] - foot[0], toward[1] - foot[1]);
    const [ux, uy] = [(toward[0] - foot[0]) / l, (toward[1] - foot[1]) / l];
    const z = h(foot[0], foot[1]);
    return {
      a: [foot[0], foot[1], round(z)],
      b: [
        round(foot[0] + ux * RAMP.length),
        round(foot[1] + uy * RAMP.length),
        round(z + RAMP.height),
      ],
      half: RAMP.half,
      launch: RAMP.launch,
    };
  });
  const treats: CourseTreats = {
    hops,
    bumps: d.bumps.flatMap(([p, o, n]) =>
      Array.from({ length: n }, (_, k) =>
        bumpPair(way, h, way.near(...p) + k * 118, o)
      ).flat()
    ),
    vaults,
    coins: [
      ...d.coins.flatMap(([p, o, n]) =>
        coinsAlong(way, h, way.near(...p), o, n)
      ),
      ...d.loose.flatMap(([a, b, n]) => {
        const line = wayAlong([a, b]);
        return coinsAlong(line, h, 0, 0, n, line.length / (n - 1));
      }),
      ...hops.flatMap((hop) => coinsOver(hop, h)),
    ],
  };
  console.log(
    `${id} : ${trial.length} px, virages de ${way.tightest().toFixed(0)} px au plus serré`
  );
  console.log(
    "  fautes :",
    courseFaults(ground, "trial", trial).join(" ; ") || "aucune"
  );
  for (let s = 0; s <= way.length; s += 12) {
    const p = way.at(s);
    if (ground.blocked(p.x, p.y) || ground.wet(p.x, p.y)) {
      console.log(`  gêné à ${s} : ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
    }
  }
  withRamps([...ownRamps(), ...hops, ...treats.bumps!, ...vaults]);
  for (const who of ["hat-trick", "loki", "turbo-tina"]) {
    const clean = driveRoute(pilot(who), trial, 60);
    const hard = driveRoute(pilot(who), trial, 60, { coins: treats.coins });
    console.log(
      `  ${who} : propre ${clean.time.toFixed(1)} s (chocs ${clean.walls}, ${clean.ok ? "fini" : clean.note}) ; en dérapant ${hard.time.toFixed(1)} s (chocs ${hard.walls}, ${hard.note}${hard.ok ? "" : ` à ${hard.at}`})`
    );
  }
  d.cuts.forEach((cut, k) => {
    const path = wayRounded(cut, d.radius).points(54);
    const run = driveRoute(pilot(), { ...trial, path }, 60, {
      coins: treats.coins,
    });
    console.log(
      `  raccourci ${k + 1} : ${run.time.toFixed(1)} s (chocs ${run.walls}, eau ${run.wet.toFixed(1)} s, ${run.note}${run.ok ? "" : ` à ${run.at}`})`
    );
  });
  if (write) {
    writeOverride(GENERATED_OVERRIDES, d.region, { trial });
    writeTreats(`trial-${d.region}`, treats);
  }
  writeFileSync(
    process.env["LIGNE"] ?? "/dev/null",
    JSON.stringify([
      { points: way.points(6), color: [230, 30, 30], r: 1 },
      { points: trial.gates.map((g) => [g.x, g.y]), color: [20, 20, 20], r: 4 },
      {
        points: [...hops, ...treats.bumps!, ...vaults].map((s) => [
          s.b[0],
          s.b[1],
        ]),
        color: [255, 140, 0],
        r: 4,
      },
      {
        points: treats.coins.map((c) => [c[0], c[1]]),
        color: [255, 240, 60],
        r: 2,
      },
    ])
  );
}

for (const [id, d] of Object.entries(DRIFTS)) {
  if (only.length > 0 && !only.includes(`drift-${id}`)) continue;
  const way = wayRounded(d.corners, d.radius);
  const drift = driftOf(way, d.corners, d.half, (x, y) =>
    ground.heightAt(x, y)
  );
  const { gates } = drift;
  console.log(
    `drift-${id} : ${Math.round(way.length)} px, ${gates.length} portes, ${way.tightest().toFixed(0)} px au plus serré`
  );
  console.log(
    "  fautes :",
    courseFaults(ground, "drift", drift).join(" ; ") || "aucune"
  );
  for (let s = 0; s <= way.length; s += 12) {
    const p = way.at(s);
    if (ground.blocked(p.x, p.y) || ground.wet(p.x, p.y)) {
      console.log(`  gêné à ${s} : ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
    }
  }
  const window = DRIFT_TIME.base + DRIFT_TIME.gate * gates.length;
  for (const who of ["hat-trick", "loki", "turbo-tina", "dark-bald"]) {
    const run = driveDrift(pilot(who), drift, window);
    console.log(
      `  ${who} : ${run.points} points en ${run.time.toFixed(1)} s (chocs ${run.walls}, ${run.note}) ; or ${DRAWN_DRIFT_MEDALS[2] * gates.length}`
    );
  }
  if (write) writeOverride(GENERATED_OVERRIDES, d.region, { drift });
  writeFileSync(
    process.env["LIGNE"] ?? "/dev/null",
    JSON.stringify([
      { points: way.points(6), color: [230, 30, 30], r: 1 },
      { points: gates.map((g) => [g.x, g.y]), color: [20, 20, 20], r: 4 },
    ])
  );
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}
