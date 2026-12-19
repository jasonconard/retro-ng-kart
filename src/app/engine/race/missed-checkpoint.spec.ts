import { RacingLine, computeRacingLine } from "../ai/racing-line";
import { loadCircuit, node } from "../ai/testing/circuit-files";
import { HubRacesFile, crosses, decodeRace } from "../hub/race/hub-race-data";
import { Checkpoint } from "../models/checkpoint";
import { Driver } from "../models/driver";
import { Racer } from "../models/racer";
import { MISSED_NEAR, MissedCheckpoints, wrongGate } from "./missed-checkpoint";

const RACES_FILE = "src/assets/hub/island1/races.json";
/** The 16 races on their maps */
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
  "robot-factory",
  "toxic-lab",
  "orbital-station",
];

/**
 * A ring on flat ground: 8 checkpoints (spokes from the radius 150 to 250 round
 * (500, 500)), a line every 5 px on the radius 200, driven by growing angles; the
 * line's point 0 is on the last checkpoint (the finish line)
 */
const CENTRE = 500;
const RADIUS = 200;
const GATES = 8;
const POINTS = 240;

function ring(): { line: RacingLine; checkpoints: Checkpoint[] } {
  const at = (angle: number, radius: number) => ({
    x: CENTRE + Math.cos(angle) * radius,
    y: CENTRE + Math.sin(angle) * radius,
  });
  // (checkpoint i at the angle of the line's point (i + 1) * 30; the last one at 0)
  const checkpoints = Array.from({ length: GATES }, (_, i) => {
    const angle = (((i + 1) % GATES) / GATES) * Math.PI * 2;
    return { a: at(angle, RADIUS - 50), b: at(angle, RADIUS + 50) };
  });
  const points = Array.from({ length: POINTS }, (_, i) =>
    at((i / POINTS) * Math.PI * 2, RADIUS)
  );
  return {
    checkpoints,
    line: {
      points,
      clearance: points.map(() => 50),
      checkpointIndexes: checkpoints.map(
        (_, i) => (((i + 1) % GATES) * POINTS) / GATES
      ),
    },
  };
}

/** A kart (the player's: no AI) whose next checkpoint is `next` */
function kart(checkpoints: Checkpoint[], next: number, ai = false): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3 } } as Driver,
    rotation: 0,
  });
  racer.checkpoint = checkpoints[next];
  racer.nbCheckpoint = next;
  if (ai) {
    racer.ai = { lineIndex: 0 } as Racer["ai"];
  }
  return racer;
}

/**
 * The kart moved to (x, y) as the races do (RacerService.manageCheckpoints: its next
 * checkpoint's line driven through validates it), then asked the rule
 */
function move(
  rule: MissedCheckpoints,
  gates: readonly Checkpoint[],
  checkpoints: Checkpoint[],
  racer: Racer,
  x: number,
  y: number
): boolean {
  const before = rule.next(racer);
  racer.prevX = racer.x;
  racer.prevY = racer.y;
  if (
    before >= 0 &&
    crosses(racer.x, racer.y, x, y, gates[before].a, gates[before].b)
  ) {
    racer.nbCheckpoint++;
    racer.checkpoint = checkpoints[(before + 1) % checkpoints.length];
  }
  racer.x = x;
  racer.y = y;
  return rule.missed(racer, before);
}

describe("a missed checkpoint: the races' rule", () => {
  const onRing = (index: number, radius = RADIUS) => {
    const angle = (index / POINTS) * Math.PI * 2;
    return {
      x: CENTRE + Math.cos(angle) * radius,
      y: CENTRE + Math.sin(angle) * radius,
    };
  };
  const put = (racer: Racer, index: number, radius = RADIUS) => {
    const { x, y } = onRing(index, radius);
    racer.x = racer.prevX = x;
    racer.y = racer.prevY = y;
  };

  it("a lap driven through every checkpoint: nothing missed", () => {
    const { line, checkpoints } = ring();
    const rule = new MissedCheckpoints(line, checkpoints);
    // (from the grid, behind the finish line: its next checkpoint the last one)
    const racer = kart(checkpoints, GATES - 1);
    racer.nbCheckpoint = -1;
    put(racer, POINTS - 12, RADIUS + 30);
    for (let i = POINTS - 11; i <= POINTS * 2 + 20; i++) {
      // (wide, then tight: anywhere on the road)
      const { x, y } = onRing(i, RADIUS + 40 * Math.sin(i / 9));
      expect(move(rule, checkpoints, checkpoints, racer, x, y)).toBe(false);
    }
    // (the finish line, a lap, the finish line again)
    expect(racer.nbCheckpoint).toBe(GATES);
  });

  it("another checkpoint driven through (one or more skipped): missed", () => {
    const { line, checkpoints } = ring();
    const rule = new MissedCheckpoints(line, checkpoints);
    for (const skipped of [1, 2, 3]) {
      // (its next checkpoint the 2nd; cut across to just before a later one)
      const racer = kart(checkpoints, 2);
      put(racer, 80);
      const gate = ((2 + skipped + 1) * POINTS) / GATES;
      put(racer, gate - 3, RADIUS + 20);
      const { x, y } = onRing(gate + 3, RADIUS + 20);
      expect(move(rule, checkpoints, checkpoints, racer, x, y)).toBe(true);
      // (back just past the last one it validated, the 1st: heading on along the ring)
      const back = rule.respawn(racer);
      expect(back.index).toBe(62);
      expect(Math.hypot(back.x - onRing(62).x, back.y - onRing(62).y)).toBe(0);
      const along =
        (Math.atan2(-Math.sin(1.65), Math.cos(1.65)) * 180) / Math.PI;
      expect(
        Math.abs(((back.rotation - along + 540) % 360) - 180)
      ).toBeLessThan(15);
      expect(racer.checkpoint).toBe(checkpoints[2]);
    }
  });

  it("backing up through the last one validated, the finish line at the start: not missed", () => {
    const { line, checkpoints } = ring();
    const rule = new MissedCheckpoints(line, checkpoints);
    const racer = kart(checkpoints, 2);
    put(racer, 65);
    // (back over the 1st checkpoint, at the line's point 60, and forward again)
    for (const index of [63, 58, 55, 58, 63, 70]) {
      const { x, y } = onRing(index);
      expect(move(rule, checkpoints, checkpoints, racer, x, y)).toBe(false);
    }
    expect(racer.checkpoint).toBe(checkpoints[2]);
    // (...further back, through the one before: the wrong way round)
    put(racer, 33);
    const wrong = onRing(27);
    expect(move(rule, checkpoints, checkpoints, racer, wrong.x, wrong.y)).toBe(
      true
    );
    // (the start: on the grid, the finish line driven through, backed over, again)
    const starter = kart(checkpoints, GATES - 1);
    starter.nbCheckpoint = -1;
    put(starter, POINTS - 6);
    for (const index of [POINTS + 3, POINTS - 3, POINTS + 4, POINTS + 9]) {
      const { x, y } = onRing(index);
      expect(move(rule, checkpoints, checkpoints, starter, x, y)).toBe(false);
    }
    expect(starter.checkpoint).toBe(checkpoints[0]);
  });

  it("a checkpoint driven through twice, a kart standing still: not missed", () => {
    const { line, checkpoints } = ring();
    const rule = new MissedCheckpoints(line, checkpoints);
    const racer = kart(checkpoints, 2);
    put(racer, 85);
    for (const index of [92, 88, 93, 93, 96]) {
      const { x, y } = onRing(index);
      expect(move(rule, checkpoints, checkpoints, racer, x, y)).toBe(false);
    }
    expect(racer.checkpoint).toBe(checkpoints[3]);
  });

  it("a track with levels: a line of another level is not driven through, a kart is followed on its own", () => {
    const { line, checkpoints } = ring();
    // (the ring on two levels: its second half 100 px over its first; the 6th
    // checkpoint up there, the others' lines for every kart as before)
    const gates = checkpoints.map((gate, i) =>
      i === 5 ? { ...gate, h: 100 } : { ...gate }
    );
    const heights = line.points.map((_, i) => (i < POINTS / 2 ? 0 : 100));
    const rule = new MissedCheckpoints({ ...line, heights }, gates);
    const at = (angle: number) => ({
      x: CENTRE + Math.cos(angle) * RADIUS,
      y: CENTRE + Math.sin(angle) * RADIUS,
    });
    const sixth = (6 / GATES) * Math.PI * 2;
    const from = at(sixth - 0.03);
    const to = at(sixth + 0.03);
    // (under it, on the low level: not driven through, whatever the kart's next one)
    expect(wrongGate(gates, 2, from.x, from.y, to.x, to.y, 0)).toBe(-1);
    expect(wrongGate(gates, 2, from.x, from.y, to.x, to.y, 100)).toBe(5);
    expect(wrongGate(gates, 2, from.x, from.y, to.x, to.y, 130)).toBe(5);
    expect(wrongGate(gates, 2, from.x, from.y, to.x, to.y, 141)).toBe(-1);
    // (a kart without a height, a map: every line, as before)
    expect(wrongGate(gates, 2, from.x, from.y, to.x, to.y)).toBe(5);
    // (a kart on the low level under the high half, its next checkpoint the 3rd:
    // the points over it are not its own, nothing missed however far it drives)
    const racer = kart(gates, 2);
    racer.h = 0;
    const start = at(0.3);
    racer.x = racer.prevX = start.x;
    racer.y = racer.prevY = start.y;
    rule.placed(racer, Math.round((0.3 / (Math.PI * 2)) * POINTS));
    let missed = false;
    for (let angle = 0.3; angle < 0.7; angle += 0.02) {
      const point = at(angle);
      missed ||= move(rule, gates, gates, racer, point.x, point.y);
    }
    expect(missed).toBe(false);
    // (put under the high half's line, well past its next checkpoint by the map:
    // no point of its level there, it is not followed onto the level over it)
    const under = at(sixth);
    racer.x = racer.prevX = under.x - 1;
    racer.y = racer.prevY = under.y;
    rule.placed(racer);
    expect(move(rule, gates, gates, racer, under.x, under.y)).toBe(false);
    // (the same kart up there: well past its 3rd checkpoint, missed)
    racer.h = 100;
    rule.placed(racer);
    expect(move(rule, gates, gates, racer, under.x + 1, under.y)).toBe(true);
  });

  it("two lines touching, both driven through by one move: the next one validated, not missed", () => {
    const { line, checkpoints } = ring();
    // (the 3rd checkpoint's line drawn from before the 2nd one's, across it: a fan)
    const gates = checkpoints.map((gate) => ({ ...gate }));
    const polar = (angle: number, radius: number) => ({
      x: CENTRE + Math.cos(angle) * radius,
      y: CENTRE + Math.sin(angle) * radius,
    });
    const second = (3 / GATES) * Math.PI * 2;
    gates[3] = { a: polar(second - 0.2, 190), b: gates[3].b };
    const rule = new MissedCheckpoints(line, gates);
    const racer = kart(gates, 2);
    const from = polar(second - 0.03, 175);
    const to = polar(second + 0.03, 195);
    racer.x = racer.prevX = from.x;
    racer.y = racer.prevY = from.y;
    // (where they cross: both driven through by this step)
    expect(wrongGate(gates, 2, from.x, from.y, to.x, to.y)).toBe(3);
    expect(move(rule, gates, gates, racer, to.x, to.y)).toBe(false);
    expect(racer.checkpoint).toBe(gates[3]);
    // (the same step by a kart whose next checkpoint is another one: missed)
    const other = kart(gates, 6);
    other.x = other.prevX = from.x;
    other.y = other.prevY = from.y;
    expect(move(rule, gates, gates, other, to.x, to.y)).toBe(true);
  });

  it("round a checkpoint's end and on along the road: missed, within reach of the line only", () => {
    const { line, checkpoints } = ring();
    const rule = new MissedCheckpoints(line, checkpoints);
    // (the 2nd checkpoint's line ends at the radius 250: round it at 256)
    const racer = kart(checkpoints, 2);
    put(racer, 80, RADIUS + 56);
    let missedAt = -1;
    for (let i = 81; i <= 120 && missedAt < 0; i++) {
      const { x, y } = onRing(i, RADIUS + 56);
      if (move(rule, checkpoints, checkpoints, racer, x, y)) {
        missedAt = i;
      }
    }
    // (12 points of the line past it)
    expect(missedAt).toBe(102);
    // (far from the line: off the road, that rule's business)
    const far = kart(checkpoints, 2);
    put(far, 80, RADIUS + MISSED_NEAR + 20);
    for (let i = 81; i <= 110; i++) {
      const { x, y } = onRing(i, RADIUS + MISSED_NEAR + 20);
      expect(move(rule, checkpoints, checkpoints, far, x, y)).toBe(false);
    }
  });

  it("another stretch of the lap passing close is not the kart's: only its line driven through tells", () => {
    // (the ring's line doubled back at half the radius: an inner road 100 px inside)
    const { line, checkpoints } = ring();
    const inner = Array.from({ length: POINTS }, (_, i) => {
      const angle = (-i / POINTS) * Math.PI * 2;
      return {
        x: CENTRE + Math.cos(angle) * (RADIUS - 100),
        y: CENTRE + Math.sin(angle) * (RADIUS - 100),
      };
    });
    const far = { a: { x: 0, y: 0 }, b: { x: 0, y: 10 } };
    const double: RacingLine = {
      points: [...line.points, ...inner],
      clearance: [...line.clearance, ...line.clearance],
      checkpointIndexes: [...line.checkpointIndexes.slice(0, -1), 300, 0],
    };
    const all = [...checkpoints.slice(0, -1), far, checkpoints.at(-1)];
    const rule = new MissedCheckpoints(double, all);
    // (driven on the inside of the outer road, nearer the inner road's line)
    const racer = kart(all, 2);
    put(racer, 62, RADIUS - 62);
    for (let i = 63; i < 88; i++) {
      const { x, y } = onRing(i, RADIUS - 62);
      expect(move(rule, all, all, racer, x, y)).toBe(false);
    }
  });

  it("an AI: by its own point of the line, and by the lines it drives through", () => {
    const { line, checkpoints } = ring();
    const rule = new MissedCheckpoints(line, checkpoints);
    const racer = kart(checkpoints, 2, true);
    put(racer, 80);
    racer.ai.lineIndex = 80;
    const step = onRing(81);
    expect(move(rule, checkpoints, checkpoints, racer, step.x, step.y)).toBe(
      false
    );
    // (knocked past its checkpoint without driving through it)
    racer.ai.lineIndex = 104;
    expect(rule.missed(racer, 2)).toBe(true);
    racer.ai.lineIndex = 82;
    put(racer, 117);
    const through = onRing(123);
    expect(
      move(rule, checkpoints, checkpoints, racer, through.x, through.y)
    ).toBe(true);
  });

  it("no checkpoint to drive through (the island driven freely): nothing", () => {
    const { line, checkpoints } = ring();
    const rule = new MissedCheckpoints(line, checkpoints);
    const racer = kart(checkpoints, 2);
    racer.checkpoint = null;
    put(racer, 117);
    const { x, y } = onRing(123);
    expect(move(rule, checkpoints, checkpoints, racer, x, y)).toBe(false);
    expect(rule.respawn(racer)).toBeNull();
  });

  /**
   * A lap of `line` driven as a kart without an AI, `aside` of the road's width off
   * the line (-1..1), from the grid; returns where it was taken for having missed a
   * checkpoint. `past`: the points driven on past the finish line (more on the inside
   * of a tight turn just after it, where the points off the line bunch up).
   */
  function lap(
    line: RacingLine,
    checkpoints: Checkpoint[],
    aside: number,
    past = 8
  ): string[] {
    const gates = line.sealedCheckpoints ?? checkpoints;
    const rule = new MissedCheckpoints(line, checkpoints);
    const points = line.points;
    const count = points.length;
    const at = (i: number) => {
      const p = points[((i % count) + count) % count];
      const q = points[(((i + 1) % count) + count) % count];
      const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const room =
        Math.min(
          line.roadClearance?.[((i % count) + count) % count] ?? Infinity,
          line.clearance[((i % count) + count) % count] ?? 0,
          40
        ) * aside;
      return {
        x: p.x - ((q.y - p.y) / length) * room,
        y: p.y + ((q.x - p.x) / length) * room,
      };
    };
    const racer = kart(checkpoints, checkpoints.length - 1);
    racer.nbCheckpoint = -1;
    const start = at(-8);
    racer.x = racer.prevX = start.x;
    racer.y = racer.prevY = start.y;
    const problems: string[] = [];
    for (let i = -7; i <= count + past; i++) {
      const { x, y } = at(i);
      // (on a track with levels, at its line's height there: Lava Works' landing
      // over its spiral's lower turns drives over their lines, not through them)
      racer.h = line.heights?.[((i % count) + count) % count] ?? Number.NaN;
      if (move(rule, gates, checkpoints, racer, x, y)) {
        problems.push(`point ${i} (${Math.round(x)}, ${Math.round(y)})`);
        break;
      }
    }
    if (problems.length === 0 && racer.nbCheckpoint < checkpoints.length) {
      problems.push(`${racer.nbCheckpoint} checkpoints of the lap validated`);
    }
    return problems;
  }

  /**
   * Each checkpoint skipped in turn: the kart taken from before it to past it without
   * driving through it (down a bank, across a lawn), then on along the road: it must
   * be told missed before or as it drives through the next one
   */
  function cuts(line: RacingLine, checkpoints: Checkpoint[]): string[] {
    const gates = line.sealedCheckpoints ?? checkpoints;
    const points = line.points;
    const count = points.length;
    const indexes = line.checkpointIndexes;
    const problems: string[] = [];
    for (let k = 0; k < checkpoints.length; k++) {
      const rule = new MissedCheckpoints(line, checkpoints);
      const racer = kart(checkpoints, k);
      const n = checkpoints.length;
      const from = indexes[(k + n - 1) % n];
      const after = indexes[(k + 1) % n];
      const before = points[(from + 3) % count];
      racer.x = racer.prevX = before.x;
      racer.y = racer.prevY = before.y;
      rule.missed(racer, k);
      // (put down a little before the next checkpoint, then through it)
      const landing = points[(after - 6 + count) % count];
      racer.x = racer.prevX = landing.x;
      racer.y = racer.prevY = landing.y;
      let told = false;
      for (let i = -5; i <= 8 && !told; i++) {
        const p = points[(after + i + count) % count];
        told = move(rule, gates, checkpoints, racer, p.x, p.y);
      }
      const back = rule.respawn(racer);
      if (!told) {
        problems.push(`checkpoint ${k} skipped, not told`);
      } else if (
        back?.index !== (from + 2) % count ||
        racer.checkpoint !== checkpoints[k]
      ) {
        problems.push(`checkpoint ${k}: back at ${back?.index}, not ${from}`);
      }
    }
    return problems;
  }

  it("the 16 circuits: a lap on the road misses nothing, a checkpoint skipped is told", async () => {
    const problems: string[] = [];
    for (const id of CIRCUITS) {
      const circuit = await loadCircuit(id);
      const line = computeRacingLine(circuit.mapGrounds, circuit.checkpoints);
      for (const aside of [0, 0.5, -0.5]) {
        problems.push(
          ...lap(line, circuit.checkpoints, aside).map(
            (problem) => `${id} (${aside}): ${problem}`
          )
        );
      }
      problems.push(
        ...cuts(line, circuit.checkpoints).map((problem) => `${id}: ${problem}`)
      );
    }
    expect(problems).toEqual([]);
  }, 120_000);

  it("Frost Peak's hairpins (checkpoints 4 and 6) and Retro City's corner (checkpoint 1): driven in order anywhere across the road, their lines over one stretch only", async () => {
    const problems: string[] = [];
    for (const [id, gates] of [
      ["frost-peak", [4, 6]],
      ["city", [1]],
    ] as const) {
      const circuit = await loadCircuit(id);
      const line = computeRacingLine(circuit.mapGrounds, circuit.checkpoints);
      // (up to the inside edge of the hairpin, of the corner: round the old lines' end)
      for (const aside of [-0.95, -0.85, -0.7, -0.5, 0, 0.5, 0.7, 0.85, 0.95]) {
        problems.push(
          ...lap(line, circuit.checkpoints, aside, 20).map(
            (problem) => `${id} (${aside}): ${problem}`
          )
        );
      }
      // (its line drawn on past its ends, as the races validate it: over its own
      // stretch of the lap, not the leg before the hairpin nor the path after the corner;
      // Frost Peak's 6th, slanted, ran along the leg before: an AI hugging the tongue
      // went by it)
      for (const gate of gates) {
        const sealed = line.sealedCheckpoints?.[gate];
        const points = line.points;
        const over = points.filter((p, i) => {
          const q = points[(i + 1) % points.length];
          return !!sealed && crosses(p.x, p.y, q.x, q.y, sealed.a, sealed.b);
        }).length;
        if (over !== 1) {
          problems.push(
            `${id}: checkpoint ${gate} over ${over} stretches of the lap`
          );
        }
      }
    }
    expect(problems).toEqual([]);
  }, 60_000);

  it("the island's races (Valhalla's two levels): a lap misses nothing, a checkpoint skipped is told", async () => {
    const { fs } = await node();
    const file = JSON.parse(
      fs.readFileSync(RACES_FILE, "utf8")
    ) as HubRacesFile;
    const problems: string[] = [];
    expect(file.circuits.length).toBeGreaterThan(0);
    for (const entry of file.circuits) {
      const course = decodeRace(entry);
      const line = course.racingLine;
      for (const aside of [0, 0.5, -0.5]) {
        problems.push(
          ...lap(line, course.checkpoints, aside).map(
            (problem) => `${course.id} (${aside}): ${problem}`
          )
        );
      }
      problems.push(
        ...cuts(line, course.checkpoints).map(
          (problem) => `${course.id}: ${problem}`
        )
      );
    }
    expect(problems).toEqual([]);
  });
});
