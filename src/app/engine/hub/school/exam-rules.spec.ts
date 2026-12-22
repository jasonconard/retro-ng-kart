import { describe, expect, it } from "vitest";
import type { ThemeSample, ThemeStep } from "../challenges/theme-rules";
import { ExamRules, EXAM_POINTS } from "./exam-rules";
import { ExamSpec, SCHOOL_SITE, examSpec } from "./exam-specs";
import { NO_BOOST, weaponBoost, NO_PERMITS } from "./weapon-school";

const C = SCHOOL_SITE;

/** Un examen sur mesure (le stand, une arme, des cibles) */
function spec(more: Partial<ExamSpec>): ExamSpec {
  return {
    id: "test",
    weapon: "missile",
    level: 1,
    rule: "any",
    window: 60,
    ammo: 5,
    start: { x: C.x, y: C.y, rotation: 90 },
    posts: [],
    crosses: [],
    movers: [],
    pursuers: [],
    turrets: [],
    bolts: null,
    ...more,
  };
}

/** Le kart au milieu du stand, face à l'est (angle π/2 : son sens (1, 0)) */
function at(x = C.x, y = C.y, more: Partial<ThemeSample> = {}): ThemeSample {
  return {
    x,
    y,
    h: 0,
    speed: 0,
    airborne: false,
    vz: 0,
    wallHits: 0,
    angle: Math.PI / 2,
    ...more,
  };
}

/** Des images de 1/60 s : la dernière étape, toutes les étapes */
function run(
  rules: ExamRules,
  from: number,
  seconds: number,
  s: (t: number) => ThemeSample
): { t: number; steps: ThemeStep[] } {
  const dt = 1 / 60;
  const steps: ThemeStep[] = [];
  let t = from;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    t += dt;
    const step = rules.step(s(t), t, dt);
    steps.push(step);
    if (step.done) {
      break;
    }
  }
  return { t, steps };
}

/** Un tir : la touche appuyée une image, lâchée la suivante (objet visé : au lâcher) */
function tap(rules: ExamRules, t: number, s: ThemeSample): number {
  rules.step({ ...s, fire: true }, t, 1 / 60);
  rules.step({ ...s, fire: false }, t + 1 / 60, 1 / 60);
  return t + 2 / 60;
}

describe("l'examen : le missile", () => {
  it("verrouillé sur la cible devant, il la suit et la fait tomber", () => {
    const rules = new ExamRules(
      spec({ posts: [{ x: C.x + 150, y: C.y + 40 }] })
    );
    const t = tap(rules, 0, at());
    expect(rules.state.exam!.shots.length).toBe(1);
    expect(rules.state.exam!.ammo).toBe(4);
    const { steps } = run(rules, t, 3, () => at());
    expect(rules.state.count).toEqual([1, 1]);
    const done = steps.at(-1)!.done!;
    // (tout réussi : le temps restant et les tirs gardés en plus)
    expect(done.value).toBeGreaterThan(EXAM_POINTS.target);
    expect(done.detail[0].key).toBe("ex.done.targets");
  });

  it("une cible derrière le kart n'est pas verrouillée : le missile file droit", () => {
    const rules = new ExamRules(spec({ posts: [{ x: C.x - 100, y: C.y }] }));
    expect(rules.lock(C.x, C.y, { x: 1, y: 0 })).toBeNull();
    expect(rules.lock(C.x, C.y, { x: -1, y: 0 })).not.toBeNull();
  });

  it("au majeur, un kart-cible esquive un missile tiré de loin (décroché, raté) ; tiré de près, il tombe", () => {
    const lock = examSpec("missile", 2).lock!;
    expect(lock.dodge).toBeDefined();
    // (un kart-cible qui file en travers à `d` px devant le kart)
    const crossing = (d: number) =>
      new ExamRules(
        spec({
          lock: { ...lock, range: 400 },
          movers: [
            { cx: C.x + d - 1000, cy: C.y, r: 1000, speed: 70, phase: 0 },
          ],
        })
      );
    const far = crossing(180);
    const t = tap(far, 0, at());
    run(far, t, 2, () => at());
    expect(far.state.count).toEqual([0, 1]);
    expect(far.dodgeCount).toBe(1);
    const near = crossing(80);
    run(near, tap(near, 0, at()), 2, () => at());
    expect(near.state.count).toEqual([1, 1]);
    expect(near.dodgeCount).toBe(0);
  });

  it("le permis le rend plus rapide (×1,25 au débutant)", () => {
    const base = new ExamRules(spec({}));
    const boosted = new ExamRules(
      spec({}),
      weaponBoost({ ...NO_PERMITS, missile: 1 })
    );
    expect(boosted.missileSpeed / base.missileSpeed).toBeCloseTo(1.25);
  });
});

describe("l'examen : les règles de tir", () => {
  it("« en roulant » : un tir à l'arrêt est refusé, rien de dépensé", () => {
    const rules = new ExamRules(
      spec({ rule: "moving", posts: [{ x: C.x + 100, y: C.y }] })
    );
    rules.step({ ...at(), fire: true }, 0.1, 1 / 60);
    const step = rules.step({ ...at(), fire: false }, 0.12, 1 / 60);
    expect(step.gain?.key).toBe("ex.refused.moving");
    expect(rules.state.exam!.ammo).toBe(5);
    // (en roulant : il part)
    tap(rules, 0.2, at(C.x, C.y, { speed: 1.2 }));
    expect(rules.state.exam!.ammo).toBe(4);
  });

  it("« en dérapage » : seulement en dérapant", () => {
    const rules = new ExamRules(spec({ rule: "drift", weapon: "shuriken" }));
    tap(rules, 0.1, at(C.x, C.y, { speed: 1.2 }));
    expect(rules.state.exam!.ammo).toBe(5);
    tap(rules, 0.2, at(C.x, C.y, { speed: 1.2, drifting: true }));
    expect(rules.state.exam!.ammo).toBe(4);
  });
});

describe("l'examen : le rocher et le shuriken", () => {
  it("le rocher tombe là où la visée le porte et son souffle prend la grappe", () => {
    // (une grappe à 144 px devant : la plus longue portée, la touche tenue 0,9 s)
    const cluster = [
      { x: C.x + 144, y: C.y },
      { x: C.x + 144, y: C.y + 30 },
    ];
    const throwAt = (rules: ExamRules) => {
      let t = 0;
      rules.step({ ...at(), fire: true }, t, 1 / 60);
      for (let i = 0; i < 60; i++) {
        t += 1 / 60;
        rules.step({ ...at(), fire: true }, t, 1 / 60);
      }
      rules.step({ ...at(), fire: false }, t + 1 / 60, 1 / 60);
      run(rules, t + 1 / 60, 1, () => at());
    };
    const base = new ExamRules(spec({ weapon: "rock", posts: cluster }));
    throwAt(base);
    // (34 px de souffle : la cible à 30 px tombe aussi)
    expect(base.state.count![0]).toBe(2);
    const far = [
      { x: C.x + 144, y: C.y },
      { x: C.x + 144, y: C.y + 46 },
    ];
    const plain = new ExamRules(spec({ weapon: "rock", posts: far }));
    throwAt(plain);
    expect(plain.state.count![0]).toBe(1);
    // (le souffle du maître, ×1,5 : 51 px, il prend les deux)
    const master = new ExamRules(
      spec({ weapon: "rock", posts: far }),
      weaponBoost({ ...NO_PERMITS, rock: 3 })
    );
    throwAt(master);
    expect(master.state.count![0]).toBe(2);
  });

  it("le shuriken file droit et s'arrête sur la première cible", () => {
    const rules = new ExamRules(
      spec({
        weapon: "shuriken",
        posts: [
          { x: C.x + 80, y: C.y },
          { x: C.x + 120, y: C.y },
        ],
      })
    );
    tap(rules, 0, at());
    run(rules, 0.05, 1.5, () => at());
    expect(rules.state.count).toEqual([1, 2]);
  });
});

describe("l'examen : l'huile", () => {
  it("une flaque posée sur une croix la compte", () => {
    // (le kart face à l'est : la flaque 14 px derrière lui)
    const rules = new ExamRules(
      spec({ weapon: "oil", crosses: [{ x: C.x - 14, y: C.y + 3 }] })
    );
    rules.step({ ...at(), fire: true }, 0.1, 1 / 60);
    const step = rules.step({ ...at(), fire: false }, 0.12, 1 / 60);
    expect(rules.state.count).toEqual([1, 1]);
    expect(step.done || rules.state.count![0] === 1).toBeTruthy();
  });

  it("un poursuivant glisse sur la flaque ; s'il rattrape le kart, il le touche", () => {
    const rules = new ExamRules(
      spec({
        weapon: "oil",
        ammo: 3,
        pursuers: [
          { delay: 0, pace: 0.9, from: 0 },
          { delay: 0, pace: 0.9, from: Math.PI },
        ],
      })
    );
    // (le kart immobile au milieu : une flaque devant l'est, puis on attend)
    const east = at(C.x, C.y, { angle: -Math.PI / 2 });
    rules.step({ ...east, fire: true }, 0.01, 1 / 60);
    rules.step({ ...east, fire: false }, 0.02, 1 / 60);
    const { steps } = run(rules, 0.02, 6, () => east);
    const view = rules.state.exam!;
    expect(view.pursuers.map((p) => p.state).sort()).toEqual([
      "caught",
      "down",
    ]);
    expect(steps.some((s) => s.hit)).toBe(true);
  });
});

describe("l'examen : le bouclier", () => {
  it("un tir paré par le bouclier, un autre esquivé, un pris", () => {
    const rules = new ExamRules(
      spec({
        weapon: "shield",
        ammo: 2,
        turrets: [{ x: C.x + 140, y: C.y }],
        bolts: { count: 3, first: 0.5, every: 2, speed: 140 },
      })
    );
    // (1er tir : le bouclier levé juste avant)
    let t = 0;
    const still = at();
    const r1 = run(rules, t, 0.6, () => still);
    t = r1.t;
    t = tap(rules, t, still);
    const r2 = run(rules, t, 1.6, () => still);
    expect(r2.steps.some((s) => s.gain?.key === "ex.gain.blocked")).toBe(true);
    t = r2.t;
    // (2e tir : le kart s'en va loin de sa trajectoire)
    const away = at(C.x - 60, C.y + 120);
    const r3 = run(rules, t, 2.2, (time) => (time < 2.6 ? still : away));
    t = r3.t;
    // (3e tir : sans bouclier, encaissé)
    const r4 = run(rules, t, 4, () => at(C.x - 60, C.y + 120));
    const all = [...r3.steps, ...r4.steps];
    expect(all.some((s) => s.gain?.key === "ex.gain.dodged")).toBe(true);
    expect(all.some((s) => s.hit)).toBe(true);
    const done = r4.steps.at(-1)!.done!;
    expect(done.value).toBe(200);
  });

  it("le bouclier d'entraînement : 2,5 s, ×2 au maître", () => {
    expect(new ExamRules(spec({ weapon: "shield" })).shieldTime).toBe(2.5);
    expect(
      new ExamRules(
        spec({ weapon: "shield" }),
        weaponBoost({ ...NO_PERMITS, shield: 3 })
      ).shieldTime
    ).toBe(5);
  });
});

describe("l'examen : la fin", () => {
  it("sorti du stand : fini avec les points déjà faits", () => {
    const rules = new ExamRules(spec({ posts: [{ x: C.x + 100, y: C.y }] }));
    const step = rules.step(at(C.x + C.out + 10, C.y), 1, 1 / 60);
    expect(step.done?.detail.some((d) => d.key === "ex.done.out")).toBe(true);
    expect(step.done?.value).toBe(0);
  });

  it("plus de munitions et plus rien en vol : fini", () => {
    const rules = new ExamRules(
      spec({ weapon: "shuriken", ammo: 1, posts: [{ x: C.x, y: C.y - 200 }] })
    );
    tap(rules, 0, at());
    const { steps } = run(rules, 0.05, 3, () => at());
    expect(steps.at(-1)!.done?.detail.at(-1)?.key).toBe("ex.done.empty");
  });

  it("le temps écoulé : fini", () => {
    const rules = new ExamRules(
      spec({ window: 1, posts: [{ x: C.x, y: C.y - 200 }] })
    );
    const { steps } = run(rules, 0, 2, () => at());
    expect(steps.at(-1)!.done).toBeTruthy();
  });

  it("les vrais examens se lancent tous (les règles de chacun)", () => {
    for (const weapon of [
      "missile",
      "rock",
      "shuriken",
      "oil",
      "shield",
    ] as const) {
      for (const level of [1, 2, 3] as const) {
        const rules = new ExamRules(examSpec(weapon, level), NO_BOOST);
        const s = examSpec(weapon, level).start;
        const step = rules.step(at(s.x, s.y), 0.1, 1 / 60);
        expect(step.done).toBeUndefined();
        expect(rules.state.exam).toBeTruthy();
      }
    }
  });
});

describe("l'examen : l'aide de visée du shuriken", () => {
  it("un tir à ~5° d'une cible fixe la prend droit ; à 15°, il passe à côté", () => {
    // (le kart face à l'est ; la cible 200 px devant, 17 px à droite : ~4,9°)
    const near = new ExamRules(
      spec({ weapon: "shuriken", posts: [{ x: C.x + 200, y: C.y + 17 }] })
    );
    tap(near, 0, at());
    run(near, 0.05, 1.5, () => at());
    expect(near.state.count).toEqual([1, 1]);
    const far = new ExamRules(
      spec({ weapon: "shuriken", posts: [{ x: C.x + 200, y: C.y + 54 }] })
    );
    tap(far, 0, at());
    run(far, 0.05, 1.5, () => at());
    expect(far.state.count).toEqual([0, 1]);
  });

  it("mène une cible mobile le long de son cercle (le maître, en dérapage)", () => {
    // (une cible sur un cercle de 100 px à 50 px/s ; le kart vise là où elle est)
    const rules = new ExamRules(
      spec({
        weapon: "shuriken",
        rule: "drift",
        movers: [{ cx: C.x + 200, cy: C.y, r: 100, speed: 50, phase: Math.PI }],
      })
    );
    const s = () => at(C.x, C.y, { drifting: true });
    tap(rules, 0, s());
    run(rules, 0.05, 1.5, s);
    expect(rules.state.count).toEqual([1, 1]);
  });
});
