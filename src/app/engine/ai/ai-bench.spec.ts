import { TestBed } from "@angular/core/testing";
import { Driver } from "../models/driver";
import { DriverJson } from "../models/gameData";
import { MoveAction, Racer } from "../models/racer";
import { Difficulty, GameMode } from "../models/rules";
import { AudioService } from "../services/audio.service";
import { CircuitService } from "../services/circuit.service";
import { RacerService } from "../services/racer.service";
import { HubRacesFile, decodeRace } from "../hub/race/hub-race-data";
import { Actions } from "./ai-driver";
import {
  BENCH_STEP,
  BenchRow,
  KartReport,
  benchRace,
  benchRow,
  islandRace,
} from "./testing/ai-bench";
import { loadCircuit, node } from "./testing/circuit-files";

/**
 * The AIs' bench (testing/ai-bench.ts): races of AI karts alone, without a screen, on
 * the race circuits and at every engine class; a table of their lap times, walls hit,
 * trips off the road, falls and carries back. And the races laid on the island
 * (races.json), on flat ground.
 *
 * By default (the test suite): short races in 200cc and in 50cc, and what the AIs must
 * still manage there. The whole bench, with its table:
 *
 *   AI_BENCH=1 npx ng test --watch=false --include "**\/ai-bench.spec.ts"
 *
 * It writes tmp/ai-bench.md (the table) and tmp/ai-bench.json (every kart's figures,
 * and what went wrong where and when). Options (environment):
 * - AI_BENCH_CIRCUITS=tina,city (default: the 16 race circuits);
 * - AI_BENCH_CC=150,200 (default: 50,100,150,200);
 * - AI_BENCH_LAPS=3;
 * - AI_BENCH_SKILL=1.08: every AI at this skill (Rules.aiSkill: 0.92 an easy race,
 *   1.08 a boss; default: from 1 down to 0.88 along the grid);
 * - AI_BENCH_OUT=path/name (default: tmp/ai-bench): name.md, name.json;
 * - AI_BENCH_TRACE=Loki,20,30: that kart tick by tick from 20 to 30 s of each race
 *   (its place, speed, keys...), in name.trace.txt.
 */
const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env ?? {};
const FULL = !!env["AI_BENCH"];
const OUT = env["AI_BENCH_OUT"] ?? "tmp/ai-bench";
const RACES_FILE = "src/assets/hub/island1/races.json";

const CIRCUITS = [
  "frost-peak",
  "ninja-maze",
  "tina",
  "harbour",
  "city",
  "soup-forest",
  "valhalla",
  "volcano-jungle",
  "urban-tour",
  "alien-ship",
  "lava-works",
  "illusions",
  "gala",
  "toxic-lab",
  "orbital-station",
];
const CLASSES: Record<string, Difficulty> = {
  "50": Difficulty.cc50,
  "100": Difficulty.cc100,
  "150": Difficulty.cc150,
  "200": Difficulty.cc200,
};
/** The karts of the bench, in the grid's order (the first ones: the best AIs) */
const DRIVERS = [
  "loki",
  "tooney",
  "turbo-tina",
  "captain-bolt",
  "rex-rumble",
  "ninja-drift",
  "luna-star",
];

const list = (value: string | undefined, all: string[]) =>
  value ? value.split(",").map((item) => item.trim()) : all;

const fixed = (value: number, digits = 1) =>
  Number.isFinite(value) ? value.toFixed(digits) : "-";

const TABLE_HEAD = [
  "| circuit | lap (s) | best (s) | laps | walls | off road | off road (s) " +
    "| falls | carried | speed % | drifts | turbos | brake % | both % | drift % |",
  "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
];
const TABLE_NOTE =
  "Per kart and per lap: walls hit, trips off the road and seconds there, falls, " +
  "carries back by the magnet, drifts begun, mini-turbos. Speed: mean share of " +
  "the top speed. Brake, both pedals, drift: share of the time.";

function tableLine(name: string, row: BenchRow): string {
  return `| ${[
    name,
    fixed(row.lap),
    fixed(row.bestLap),
    `${row.lapsDone}/${row.lapsDue}`,
    fixed(row.wallHits, 2),
    fixed(row.offroads, 2),
    fixed(row.offroadTicks / 60, 2),
    fixed(row.falls, 2),
    fixed(row.carries, 2),
    fixed(row.speedShare * 100, 0),
    fixed(row.drifts, 2),
    fixed(row.miniTurbos, 2),
    fixed(row.brakeShare * 100, 0),
    fixed(row.bothShare * 100, 0),
    fixed(row.driftShare * 100, 0),
  ].join(" | ")} |`;
}

describe("the AIs' bench", () => {
  let racerService: RacerService;
  let circuitService: CircuitService;
  let drivers: Driver[];

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { playSound: () => undefined, stopSound: () => undefined },
        },
      ],
    });
    racerService = TestBed.inject(RacerService);
    circuitService = TestBed.inject(CircuitService);
    const { fs } = await node();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    const all = data.drivers.map((driver) => Driver.fromJson(driver));
    drivers = DRIVERS.map((id) => all.find((driver) => driver.id === id));
    // (the drifts and the boosts run on the clock: the race's, not the computer's)
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "performance"],
    });
    vi.advanceTimersByTime(1000);
  });

  afterEach(() => {
    vi.useRealTimers();
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
  });

  /** AI_BENCH_TRACE: a kart's name, from and to (s) */
  const [traced, traceFrom, traceTo] = (env["AI_BENCH_TRACE"] ?? "").split(",");
  const traces: string[] = [];
  const trace = (racer: Racer, actions: Actions, time: number) => {
    if (
      racer.name !== traced ||
      time < Number(traceFrom) * 1000 ||
      time > Number(traceTo) * 1000
    ) {
      return;
    }
    const keys = Object.entries(actions)
      .filter(([, on]) => on)
      .map(([key]) => MoveAction[Number(key)])
      .join("+");
    traces.push(
      [
        (time / 1000).toFixed(2),
        `x ${racer.x.toFixed(0)} y ${racer.y.toFixed(0)}`,
        `rot ${racer.rotation.toFixed(0)} v ${racer.speed.toFixed(2)}`,
        `i ${racer.ai.lineIndex} status ${racer.status} bonus ${racer.bonus}`,
        `wall ${racer.againstWall} drift ${racer.ai.drift ?? 0} ` +
          `ground ${racer.ground.toFixed(2)}`,
        keys,
      ].join(" | ")
    );
  };
  const options = (difficulty: Difficulty, laps: number) => ({
    difficulty,
    laps,
    advance: (ms: number) => vi.advanceTimersByTime(ms),
    aiSkill: env["AI_BENCH_SKILL"] ? Number(env["AI_BENCH_SKILL"]) : undefined,
    trace: traced ? trace : undefined,
  });

  const run = async (id: string, difficulty: Difficulty, laps: number) => {
    const circuit = await loadCircuit(id);
    traces.push(`# ${id} ${Difficulty[difficulty]}`);
    return benchRace(
      circuit,
      drivers,
      options(difficulty, laps),
      racerService,
      circuitService
    );
  };

  /** The races laid on the island (none on a checkout without its race data) */
  const islandCourses = async () => {
    const { fs } = await node();
    let file: HubRacesFile;
    try {
      file = JSON.parse(fs.readFileSync(RACES_FILE, "utf8")) as HubRacesFile;
    } catch {
      return [];
    }
    // (but a race on levels, its line through a seam: Gorge rouage's, driven on
    // its own bench with its wall, hub/race/gorge-bench.spec.ts; this one's ground
    // is flat)
    return (
      file.circuits
        .map((entry) => decodeRace(entry))
        // (a race on levels whose falls cost, the robot factory's deck over its
        // floor: on flat ground every kart fallen; island-races-bench.spec.ts)
        .filter(
          (course) =>
            !course.racingLine.seams?.length && !course.fallsToCheckpoint
        )
    );
  };

  const runIsland = async (difficulty: Difficulty, laps: number) => {
    const reports: Record<string, KartReport[]> = {};
    for (const course of await islandCourses()) {
      traces.push(`# island ${course.id} ${Difficulty[difficulty]}`);
      reports[course.id] = islandRace(
        course,
        drivers,
        {
          ...options(difficulty, laps),
          rules: {
            mode: GameMode.race,
            laps,
            difficulty,
            opponents: drivers.length,
            countdown: false,
          },
        },
        racerService
      );
    }
    return reports;
  };

  it.skipIf(FULL)(
    "in 200cc the AIs brake, drift and keep off the walls (Tina, Ninja Maze)",
    async () => {
      for (const id of ["tina", "ninja-maze"]) {
        const reports = await run(id, Difficulty.cc200, 2);
        const row = benchRow(reports, 2);
        expect(reports.every((report) => report.finished)).toBe(true);
        expect(row.carries + row.falls).toBe(0);
        // (before they braked: 0.4 a lap on Tina, 5.8 on Ninja Maze)
        expect(row.wallHits).toBeLessThan(0.3);
        expect(row.brakeShare).toBeGreaterThan(0.02);
        expect(row.miniTurbos).toBeGreaterThan(0.2);
      }
      // (a step of the bench is the game's)
      expect(BENCH_STEP).toBeCloseTo(1000 / 60);
    },
    60_000
  );

  it.skipIf(FULL)(
    "with their traps the AIs wait for them, then go: hardly slower (Ninja Maze, Alien Ship)",
    async () => {
      // (before they reckoned on a speed of 1.4 whatever theirs: on Ninja Maze, its
      // three blades, 77 s and 44 s slower than without the traps in 150cc and 200cc,
      // 32 and 23 touches, 12 and 5 carried back; Alien Ship, its lasers and crushers,
      // 21 s and 10 s slower. Today 8 s and 10 s, 3 and 7 touches, none carried back;
      // Alien Ship 3 s and 9 s)
      for (const [id, slower] of [
        ["ninja-maze", 20_000],
        ["alien-ship", 15_000],
      ] as const) {
        for (const difficulty of [Difficulty.cc150, Difficulty.cc200]) {
          const circuit = await loadCircuit(id);
          const trapped = benchRace(
            circuit,
            drivers,
            { ...options(difficulty, 2), traps: true },
            racerService,
            circuitService
          );
          const free = await run(id, difficulty, 2);
          const last = (reports: KartReport[]) =>
            Math.max(...reports.map((report) => report.time ?? Infinity));
          expect(trapped.every((report) => report.finished)).toBe(true);
          expect(trapped.reduce((sum, r) => sum + r.carries, 0)).toBe(0);
          expect(trapped.reduce((sum, r) => sum + r.trapHits, 0)).toBeLessThan(
            12
          );
          expect(last(trapped) - last(free)).toBeLessThan(slower);
        }
      }
    },
    120_000
  );

  it.skipIf(FULL)(
    "200cc's rubber band: the AIs finish closer to the player (Tina, Ninja Maze)",
    async () => {
      // (the fastest kart without the band stands for a good player: the others'
      // mean gap to it at the finish, without and with the band)
      const gaps = { loose: 0, pulled: 0 };
      for (const id of ["tina", "ninja-maze"]) {
        const circuit = await loadCircuit(id);
        const race = (stretch?: number) =>
          benchRace(
            circuit,
            drivers,
            { ...options(Difficulty.cc200, 2), stretch },
            racerService,
            circuitService
          );
        const gap = (reports: KartReport[], lead: number) =>
          reports
            .filter((_, i) => i !== lead)
            .reduce(
              (sum, report) =>
                sum + (report.time ?? Infinity) - reports[lead].time,
              0
            ) /
          (reports.length - 1);
        const loose = race();
        const times = loose.map((report) => report.time ?? Infinity);
        const lead = times.indexOf(Math.min(...times));
        const pulled = race(lead);
        expect(pulled.every((report) => report.finished)).toBe(true);
        expect(pulled.reduce((sum, r) => sum + r.carries, 0)).toBe(0);
        gaps.loose += gap(loose, lead) / 2;
        gaps.pulled += gap(pulled, lead) / 2;
      }
      // (measured: 7.8 s without the band, 5.8 s with it)
      expect(gaps.pulled).toBeLessThan(gaps.loose * 0.85);
    },
    90_000
  );

  it.skipIf(FULL)(
    "in 50cc the AIs lap as cleanly as before, without a drift (Tina)",
    async () => {
      const reports = await run("tina", Difficulty.cc50, 1);
      const row = benchRow(reports, 1);
      expect(reports.every((report) => report.finished)).toBe(true);
      expect(row.wallHits + row.carries + row.falls).toBe(0);
      expect(row.drifts).toBe(0);
    },
    60_000
  );

  it.skipIf(FULL)(
    "the island's races: the AIs lap them in 200cc, none carried back",
    async () => {
      const races = await runIsland(Difficulty.cc200, 2);
      for (const reports of Object.values(races)) {
        const row = benchRow(reports, 2);
        expect(reports.every((report) => report.finished)).toBe(true);
        expect(row.carries).toBe(0);
        // (they slow down for the corners: the brake, or braking as they turn, on
        // Circuit Tina's wide road)
        expect(row.brakeShare + row.bothShare).toBeGreaterThan(0.01);
      }
    },
    60_000
  );

  it.runIf(FULL)(
    "the whole bench",
    async () => {
      const { fs } = await node();
      const circuits = list(env["AI_BENCH_CIRCUITS"], CIRCUITS);
      const classes = list(env["AI_BENCH_CC"], Object.keys(CLASSES));
      const laps = Number(env["AI_BENCH_LAPS"] ?? 3);
      const lines: string[] = ["# AI bench", "", TABLE_NOTE];
      const all: Record<string, Record<string, KartReport[]>> = {};
      for (const cc of classes) {
        lines.push("", `## ${cc}cc`, "", ...TABLE_HEAD);
        const every: KartReport[] = [];
        all[cc] = {};
        for (const id of circuits) {
          const reports = await run(id, CLASSES[cc], laps);
          all[cc][id] = reports;
          every.push(...reports);
          lines.push(tableLine(id, benchRow(reports, laps)));
        }
        lines.push(tableLine("**all**", benchRow(every, laps)));
        const island = await runIsland(CLASSES[cc], laps);
        for (const [id, reports] of Object.entries(island)) {
          all[cc][`island:${id}`] = reports;
          lines.push(tableLine(`island: ${id}`, benchRow(reports, laps)));
        }
      }
      fs.mkdirSync(OUT.slice(0, Math.max(0, OUT.lastIndexOf("/"))) || ".", {
        recursive: true,
      });
      fs.writeFileSync(`${OUT}.md`, `${lines.join("\n")}\n`);
      fs.writeFileSync(`${OUT}.json`, JSON.stringify(all));
      if (traced) {
        fs.writeFileSync(`${OUT}.trace.txt`, traces.join("\n"));
      }
      expect(lines.length).toBeGreaterThan(0);
    },
    1_200_000
  );
});
