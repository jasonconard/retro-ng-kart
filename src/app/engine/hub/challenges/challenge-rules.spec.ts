import {
  CourseGate,
  DriftCourse,
  JumpCourse,
  TrialCourse,
  crossedGate,
  forwardOf,
} from "./challenge-courses";
import {
  DRIFT_POINTS,
  DriftScorer,
  JumpScorer,
  KartSample,
  TrialProgress,
  driftTip,
  jumpTip,
} from "./challenge-rules";

/** Gates along +x every 200 px (heading 90: dx = sin 90 = 1) */
const gate = (x: number, y = 0): CourseGate => ({
  x,
  y,
  z: 0,
  rotation: 90,
  half: 30,
});
const drift: DriftCourse = {
  start: { x: -100, y: 0, rotation: 90 },
  gates: [gate(0), gate(200), gate(400)],
};

function kart(over: Partial<KartSample> = {}): KartSample {
  return {
    x: 0,
    y: 0,
    drifting: false,
    miniTurbos: 0,
    bonus: 1,
    airborne: false,
    trick: false,
    now: 0,
    ...over,
  };
}

/** The kart driven from x0 to x1 (along y), every 5 px, these flags on */
function drive(
  scorer: { step(s: KartSample): unknown },
  x0: number,
  x1: number,
  over: Partial<KartSample> = {},
  y = 0
) {
  const out: unknown[] = [];
  const step = x1 > x0 ? 5 : -5;
  for (let x = x0; step > 0 ? x <= x1 : x >= x1; x += step) {
    const result = scorer.step(kart({ ...over, x, y }));
    if (result) {
      out.push(result);
    }
  }
  return out;
}

describe("les portes", () => {
  it("se passent dans leur sens, entre leurs poteaux", () => {
    const g = gate(0);
    expect(crossedGate(g, -5, 0, 5, 0)).toBe(true);
    expect(crossedGate(g, 5, 0, -5, 0)).toBe(false);
    expect(crossedGate(g, -5, 40, 5, 40)).toBe(false);
    expect(crossedGate(g, -5, 29, 5, 29)).toBe(true);
    expect(forwardOf(90)[0]).toBeCloseTo(1);
  });
});

describe("le drift en portes", () => {
  it("ne rapporte rien à tourner en rond, même en dérapage", () => {
    const scorer = new DriftScorer(drift);
    // (des cercles en dérapage à côté de la première porte, 30 tours)
    for (let k = 0; k < 30 * 72; k++) {
      const a = (k / 72) * Math.PI * 2;
      scorer.step(
        kart({
          x: -120 + Math.cos(a) * 60,
          y: Math.sin(a) * 60,
          drifting: true,
          now: k * 16,
        })
      );
    }
    expect(scorer.score).toBe(0);
    expect(scorer.next).toBe(0);
  });

  it("ne compte que la porte suivante, dans l'ordre et en avançant", () => {
    const scorer = new DriftScorer(drift);
    // (la deuxième porte d'abord : rien)
    drive(scorer, 150, 250, { drifting: true }, 0);
    expect(scorer.next).toBe(0);
    // (la première à l'envers : rien)
    drive(scorer, 20, -20, { drifting: true });
    expect(scorer.next).toBe(0);
    drive(scorer, -20, 20, { drifting: true });
    expect(scorer.next).toBe(1);
    expect(scorer.score).toBe(DRIFT_POINTS.gate);
    // (la même porte à nouveau : rien)
    drive(scorer, -20, 20, { drifting: true });
    expect(scorer.score).toBe(DRIFT_POINTS.gate);
  });

  it("ne donne rien pour une porte passée sans dérapage, et casse la chaîne", () => {
    const scorer = new DriftScorer(drift);
    drive(scorer, -20, 20, { drifting: false, now: 10_000 });
    expect(scorer.next).toBe(1);
    expect(scorer.score).toBe(0);
    expect(scorer.chain).toBe(0);
  });

  it("compte les mini-turbos entre deux portes, enchaînés", () => {
    const scorer = new DriftScorer(drift);
    drive(scorer, -20, 20, { drifting: true, miniTurbos: 0 });
    // (un mini-turbo bleu lâché entre la 1re et la 2e porte)
    scorer.step(kart({ x: 100, miniTurbos: 1, bonus: 1.55 }));
    const second = drive(scorer, 180, 220, {
      drifting: true,
      miniTurbos: 1,
      bonus: 1.55,
    })[0] as { points: number; chain: number };
    expect(second.points).toBe(DRIFT_POINTS.gate + DRIFT_POINTS.blue);
    expect(second.chain).toBe(1);
    // (puis un rouge : la chaîne ×2)
    scorer.step(kart({ x: 300, miniTurbos: 2, bonus: 1.8 }));
    const third = drive(scorer, 380, 420, {
      drifting: true,
      miniTurbos: 2,
      bonus: 1.8,
    })[0] as { points: number; chain: number };
    expect(third.chain).toBe(2);
    expect(third.points).toBe(DRIFT_POINTS.gate + DRIFT_POINTS.red * 2);
    expect(scorer.done).toBe(true);
    // (le parcours fini : son bonus et le temps qui reste)
    expect(scorer.total(12.6)).toBe(
      scorer.score + DRIFT_POINTS.finish + 12 * DRIFT_POINTS.perSecond
    );
  });

  it("garde au plus deux mini-turbos par porte (pas de turbos en boucle)", () => {
    const scorer = new DriftScorer(drift);
    drive(scorer, -20, 20, { drifting: true });
    scorer.step(kart({ x: 100, miniTurbos: 9, bonus: 1.8 }));
    expect(scorer.bank.length).toBe(DRIFT_POINTS.bankMax);
  });

  it("compte un dérapage lâché juste avant la porte (le mini-turbo)", () => {
    const scorer = new DriftScorer(drift);
    scorer.step(kart({ x: -40, drifting: true, now: 1000 }));
    drive(scorer, -20, 20, { drifting: false, now: 1200 });
    expect(scorer.score).toBe(DRIFT_POINTS.gate);
  });
});

describe("le saut sur cibles", () => {
  const jump: JumpCourse = {
    start: { x: -400, y: 0, rotation: 90 },
    ramp: { a: [0, 0, 0], b: [64, 0, 20], half: 24 },
    targets: [
      { x: 136, y: 30, z: 0, r: 26, mult: 1 },
      { x: 172, y: -30, z: 0, r: 24, mult: 1.5 },
      { x: 212, y: 8, z: 0, r: 22, mult: 2 },
    ],
  };

  it("compte un vol parti du tremplin : centre de la plus loin, figure ×1,5", () => {
    const scorer = new JumpScorer(jump);
    scorer.step(kart({ x: 60 }));
    scorer.step(kart({ x: 66, airborne: true }));
    scorer.step(kart({ x: 120, airborne: true, trick: true }));
    const landing = scorer.step(kart({ x: 212, y: 8 }));
    expect(landing?.target).toBe(2);
    expect(landing?.points).toBe(300);
    expect(landing?.trick).toBe(true);
  });

  it("donne le bord, le milieu, rien hors des cibles", () => {
    const land = (x: number, y: number) => {
      const scorer = new JumpScorer(jump);
      scorer.step(kart({ x: 62 }));
      scorer.step(kart({ x: 66, airborne: true }));
      return scorer.step(kart({ x, y }))!.points;
    };
    expect(land(136 + 20, 30)).toBe(25);
    expect(land(136 + 12, 30)).toBe(50);
    expect(land(136, 30)).toBe(100);
    expect(land(300, 100)).toBe(0);
  });

  it("ne compte pas un vol parti d'ailleurs (une bosse)", () => {
    const scorer = new JumpScorer(jump);
    scorer.step(kart({ x: -200 }));
    scorer.step(kart({ x: -195, airborne: true }));
    expect(scorer.step(kart({ x: 136, y: 30 }))).toBeNull();
  });
});

describe("le contre-la-montre à portes obligatoires", () => {
  const trial: TrialCourse = {
    from: "A",
    to: "B",
    start: { x: -100, y: 0, rotation: 90 },
    gates: [gate(0), gate(400)],
    finish: gate(800),
    path: [
      [-100, 0],
      [800, 0],
    ],
    length: 900,
  };

  it("ne finit qu'une fois ses portes passées dans l'ordre", () => {
    const raw = new TrialProgress(trial);
    const progress = {
      step: (s: KartSample) => raw.step(s.x, s.y),
      get next() {
        return raw.next;
      },
      get gatesLeft() {
        return raw.gatesLeft;
      },
      get aim() {
        return raw.aim;
      },
    };
    // (un raccourci : la première porte évitée par le côté)
    drive(progress, -60, 380, {}, 200);
    expect(progress.next).toBe(0);
    // (l'arrivée atteinte sans les portes : rien)
    expect(drive(progress, 790, 810, {}, 0)).toEqual([]);
    // (les portes, puis l'arrivée)
    drive(progress, -20, 20);
    drive(progress, 380, 420);
    expect(progress.gatesLeft).toBe(0);
    expect(progress.aim).toBe(trial.finish);
    // (tout près de la ligne : pas encore)
    expect(drive(progress, 700, 796)).not.toContain("finish");
    expect(drive(progress, 796, 810)).toContain("finish");
  });
});

describe("the drift lesson", () => {
  it("gives its finish bonus by the gates drifted: none without a drift", () => {
    const lesson = { ...drift, lesson: true };
    const straight = new DriftScorer(lesson);
    drive(straight, -50, 450);
    expect(straight.done).toBe(true);
    expect(straight.total(30)).toBe(0);
    const once = new DriftScorer(lesson);
    drive(once, -50, 50, { drifting: true });
    drive(once, 55, 450, { now: 5000 });
    expect(once.drifted).toBe(1);
    expect(once.total(30)).toBe(100 + Math.round(500 / 3));
  });
});

describe("the drift lesson, forgiving", () => {
  it("takes a gate just beside its cones, leaves a missed one behind", () => {
    const strict = new DriftScorer(drift);
    drive(strict, -50, 50, { drifting: true }, 45);
    expect(strict.next).toBe(0);
    const lesson = new DriftScorer({ ...drift, lesson: true });
    drive(lesson, -50, 50, { drifting: true }, 45);
    expect(lesson.next).toBe(1);
    // (the second one missed by far, the third taken: done, two drifted)
    drive(lesson, 60, 250, { drifting: true }, 90);
    expect(lesson.next).toBe(1);
    drive(lesson, 260, 450, { drifting: true });
    expect(lesson.done).toBe(true);
    expect(lesson.drifted).toBe(2);
  });
});

describe("the tips said during a challenge", () => {
  it("tells the drift's gesture when it is time for it", () => {
    expect(driftTip(null, 600)).toBe("wait");
    expect(driftTip(null, 150)).toBe("drift");
    expect(driftTip(300, 150)).toBe("hold");
    expect(driftTip(1500, 600)).toBe("release");
  });

  it("says why a jump missed: too short, too far, wide; nothing on a target", () => {
    const course = {
      ramp: { a: [0, 0, 0], b: [0, 40, 12], half: 30 },
      targets: [
        { x: 0, y: 200, r: 30 },
        { x: 0, y: 300, r: 30 },
      ],
    } as unknown as JumpCourse;
    const at = (x: number, y: number, points = 0) =>
      jumpTip(course, { x, y, points });
    expect(at(0, 120)).toBe("faster");
    expect(at(10, 380)).toBe("slower");
    expect(at(80, 310)).toBe("aim");
    expect(at(0, 200, 50)).toBeNull();
  });
});
