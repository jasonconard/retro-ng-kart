import { EN } from "../../../shared/i18n/en";
import { FR } from "../../../shared/i18n/fr";
import {
  PRELUDE_FIGHTS,
  bossInfo,
  decodeBossArenas,
} from "../boss/boss-catalog";
import {
  LEGACY_KEYS,
  LESSON_CHALLENGES,
  MISSILE_PERMIT,
  PRELUDE_COURSES,
  PRELUDE_OPEN_FIGHTS,
  PRELUDE_PLACES,
  PRELUDE_STORAGE_KEY,
  PreludeStep,
  decodePrelude,
  finishedPrelude,
  freshPrelude,
  initPrelude,
  insidePrelude,
  lessonOf,
  mentorLines,
  migratePrelude,
  preludeStep,
} from "./prelude-catalog";
import { GUARDIAN_HOPS, GUARDIAN_RAMPS } from "./prelude-ramps";

const reader =
  (keys: Record<string, string>) =>
  (key: string): string | null =>
    keys[key] ?? null;

describe("prelude-catalog: the prelude's save and its steps", () => {
  it("starts a new player at the first lesson, nothing done", () => {
    const [save, made] = migratePrelude(
      reader({ "retro-ng-kart.settings.v1": '{"muted":true}' })
    );
    expect(made).toBe(true);
    expect(save).toEqual(freshPrelude());
    expect(preludeStep(save)).toBe("drive");
  });

  it("counts the prelude done for a game of before it (any of its saves there)", () => {
    for (const key of LEGACY_KEYS) {
      const [save, made] = migratePrelude(reader({ [key]: '{"x":1}' }));
      expect(made, key).toBe(true);
      expect(save.done, key).toBe(true);
      expect(save.legacy, key).toBe(true);
      expect(save.permits).toContain(MISSILE_PERMIT);
      expect(preludeStep(save)).toBe("done");
    }
    // (an empty one does not count)
    expect(migratePrelude(reader({ [LEGACY_KEYS[0]]: "null" }))[0].done).toBe(
      false
    );
  });

  it("keeps its own save, remade when broken", () => {
    const mid = {
      ...freshPrelude(),
      lessons: { drive: true, jump: false, items: false },
    };
    const [save, made] = migratePrelude(
      reader({
        [PRELUDE_STORAGE_KEY]: JSON.stringify(mid),
        [LEGACY_KEYS[0]]: '{"x":1}',
      })
    );
    expect(made).toBe(false);
    expect(preludeStep(save)).toBe("jump");
    // (broken: as if not there, a game of before it then)
    const [again, remade] = migratePrelude(
      reader({ [PRELUDE_STORAGE_KEY]: "{oops", [LEGACY_KEYS[1]]: "{}" })
    );
    expect(remade).toBe(true);
    expect(again.done).toBe(true);
    expect(decodePrelude({ version: 2 })).toBeNull();
  });

  it("makes its save at the app's start, before the others write theirs", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    } as unknown as Storage;
    initPrelude(storage);
    expect(decodePrelude(JSON.parse(store.get(PRELUDE_STORAGE_KEY)!))).toEqual(
      freshPrelude()
    );
    // (the challenges' save written afterwards: still a new player)
    store.set(LEGACY_KEYS[1], '{"coins":0}');
    initPrelude(storage);
    expect(JSON.parse(store.get(PRELUDE_STORAGE_KEY)!).done).toBe(false);
  });

  it("proposes what is left to try, whatever the order it was done in", () => {
    const save = freshPrelude();
    save.lessons.items = true;
    expect(preludeStep(save)).toBe("drive");
    save.lessons.drive = true;
    expect(preludeStep(save)).toBe("jump");
    save.lessons.jump = true;
    expect(preludeStep(save)).toBe("guardian");
    save.guardian = true;
    expect(preludeStep(save)).toBe("done");
    // (gone out of the basin: what is not done is still proposed)
    expect(preludeStep({ ...freshPrelude(), done: true })).toBe("drive");
    expect(preludeStep(finishedPrelude())).toBe("done");
  });

  it("has its two fights open from the start", () => {
    expect(PRELUDE_OPEN_FIGHTS).toEqual(["prelude-range", "gardien"]);
  });

  it("gives the mentor lines in French and in English for each step", () => {
    for (const step of [
      "drive",
      "jump",
      "items",
      "guardian",
      "done",
    ] as PreludeStep[]) {
      const keys = mentorLines(step);
      expect(keys.length, step).toBeGreaterThan(0);
      for (const key of keys) {
        expect(FR[key].length, key).toBeLessThanOrEqual(110);
        expect(EN[key].length, key).toBeGreaterThan(0);
      }
    }
  });
});

describe("prelude-catalog: its places on the island", () => {
  it("has its start, mentor, lessons, arenas and door on its island", () => {
    const p = PRELUDE_PLACES;
    for (const [x, y] of [
      [p.spawn.x, p.spawn.y],
      [p.mentor.x, p.mentor.y],
      [p.range.x, p.range.y],
      [p.guardian.x, p.guardian.y],
      [p.gate.x, p.gate.y],
    ]) {
      expect(insidePrelude(x, y), `${x}, ${y}`).toBe(true);
    }
    // (its exit and belvedere on the big island, north of it)
    expect(insidePrelude(p.exit.x, p.exit.y)).toBe(false);
    expect(p.exit.y).toBeLessThan(p.box[1]);
    expect(p.length).toBeGreaterThan(1000);
  });

  it("makes its lessons challenges of no zone, their courses on its island", () => {
    expect(LESSON_CHALLENGES.map((c) => c.id)).toEqual([
      "drift-prelude",
      "jump-prelude",
    ]);
    expect(LESSON_CHALLENGES.map((c) => lessonOf(c.id))).toEqual([
      "drive",
      "jump",
    ]);
    const drift = PRELUDE_COURSES.drift!;
    expect(drift.gates.length).toBeGreaterThanOrEqual(5);
    for (const gate of drift.gates) {
      expect(insidePrelude(gate.x, gate.y)).toBe(true);
    }
    const jump = PRELUDE_COURSES.jump!;
    expect(jump.targets.length).toBe(3);
    // (easier medals than the zones' challenges)
    const lesson = LESSON_CHALLENGES[0];
    expect(lesson.medals[0]).toBeLessThan(60 * drift.gates.length);
  });

  it("keeps the arenas apart from the courses, their starts out of the fights", () => {
    const { range, guardian } = PRELUDE_PLACES;
    const { drift, jump } = PRELUDE_COURSES;
    const points = [
      drift!.start,
      ...drift!.gates,
      jump!.start,
      { x: jump!.ramp.b[0], y: jump!.ramp.b[1] },
      ...jump!.targets,
      PRELUDE_PLACES.spawn,
      PRELUDE_PLACES.gate,
    ];
    for (const { x, y } of points) {
      for (const arena of [range, guardian]) {
        expect(Math.hypot(x - arena.x, y - arena.y)).toBeGreaterThan(
          arena.radius + 40
        );
      }
    }
  });

  it("lays two ramps in the guardian's arena, facing its middle", () => {
    const { x, y, radius } = PRELUDE_PLACES.guardian;
    const ramps = Object.values(GUARDIAN_RAMPS).map((c) => c.jump!.ramp);
    expect(ramps.length).toBe(2);
    for (const ramp of ramps) {
      const foot = Math.hypot(ramp.a[0] - x, ramp.a[1] - y);
      const lip = Math.hypot(ramp.b[0] - x, ramp.b[1] - y);
      expect(foot).toBeLessThan(radius);
      expect(lip).toBeLessThan(foot);
      expect(ramp.b[2]).toBeGreaterThan(ramp.a[2]);
    }
  });

  it("rings the guardian's arena with small ramps, never far from one", () => {
    const { x, y, radius } = PRELUDE_PLACES.guardian;
    expect(GUARDIAN_HOPS.length).toBeGreaterThanOrEqual(8);
    const all = [
      ...GUARDIAN_HOPS,
      ...Object.values(GUARDIAN_RAMPS).map((c) => c.jump!.ramp),
    ];
    for (const ramp of GUARDIAN_HOPS) {
      // (low: stepped onto from behind, PLATFORM_STEP; inside the arena)
      expect(ramp.b[2] - ramp.a[2]).toBeLessThanOrEqual(6);
      expect(Math.hypot(ramp.b[0] - x, ramp.b[1] - y)).toBeLessThan(
        radius - 40
      );
    }
    // (no two ramps overlapping)
    const mid = (r: (typeof all)[number]) => [
      (r.a[0] + r.b[0]) / 2,
      (r.a[1] + r.b[1]) / 2,
    ];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const [ax, ay] = mid(all[i]);
        const [bx, by] = mid(all[j]);
        expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThan(50);
      }
    }
    // (anywhere on the arena's ring where the kart drives, a ramp within ~110 px)
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      for (const r of [60, 140, 200]) {
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        const near = Math.min(
          ...all.map((ramp) => {
            const [mx, my] = mid(ramp);
            return Math.hypot(mx - px, my - py);
          })
        );
        expect(near).toBeLessThan(115);
      }
    }
  });

  it("knows its two fights, their arenas read from the island", () => {
    expect(PRELUDE_FIGHTS.map((f) => f.id)).toEqual([
      "prelude-range",
      "gardien",
    ]);
    expect(bossInfo("gardien")?.zone).toBe("prelude");
    const arenas = decodeBossArenas([
      {
        id: "gardien",
        name: "x",
        zone: "prelude",
        x: 1,
        y: 2,
        radius: 250,
        direction: 0,
      },
      {
        id: "prelude-range",
        name: "x",
        zone: "prelude",
        x: 1,
        y: 2,
        radius: 200,
        direction: 90,
      },
    ]);
    expect(arenas.map((a) => a.id)).toEqual(["gardien", "prelude-range"]);
  });
});
