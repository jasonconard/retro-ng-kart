import { Scene } from "three";
import { MoveAction, Racer } from "../models/racer";
import { ArenaHost } from "./arena-mode";
import { DestructionMode, ROUNDS } from "./destruction";
import { ROUND_POINTS, SPIN_POINTS, WRECK_POINTS } from "./wreck-rules";

const STEP = 1000 / 60;
const TOP = 200 / 150;

const kart = (name: string, x: number, ai = true) =>
  ({
    name,
    x,
    y: 0,
    h: 0,
    angle: 0,
    rotation: 0,
    speed: 0,
    accelerationLevel: 0,
    difficulty: 150,
    ai: ai ? { recoverTicks: 0 } : null,
    hitHalfLength: 5,
    hitHalfWidth: 3,
    driver: { id: name, stats: { weight: 3 } },
  }) as unknown as Racer;

describe("Destruction : la partie", () => {
  let racers: Racer[];
  let mode: DestructionMode;
  let now: number;
  let replaced: Racer[];

  beforeEach(() => {
    racers = [kart("moi", 0, false), kart("a", 100), kart("b", 200)];
    replaced = [];
    now = 1000;
    mode = new DestructionMode({
      scene: new Scene(),
      racers,
      player: racers[0],
      active: () => racers,
      heightAt: () => 0,
      open: () => true,
      arena: { x: 0, y: 0, radius: 280 },
      sound: () => undefined,
      replace: (racer: Racer) => replaced.push(racer),
    } as unknown as ArenaHost);
    mode.tick(now);
  });

  afterEach(() => mode.dispose());

  const run = (ms: number) => {
    for (const end = now + ms; now < end;) {
      now += STEP;
      mode.tick(now);
    }
  };
  /** `by` fonce dans `to` : dans le flanc, ou sur son coin arrière */
  const ram = (by: Racer, to: Racer, corner = false) => {
    Object.assign(to, { x: 0, y: 0, angle: Math.PI / 2, speed: 0 });
    // (le milieu du joueur est dessiné un peu en arrière de sa place)
    const back = by.ai ? 0 : 2;
    Object.assign(by, {
      x: corner ? -3.5 : 0,
      y: -5 + back,
      angle: 0,
      speed: TOP,
    });
    now += 1000;
    mode.contact(by, to, now);
  };
  /** Tous les autres en épave : du coffre, dans leur avant */
  const wreckAll = (by: Racer, others: Racer[]) => {
    for (const racer of others) {
      for (let i = 0; i < 5; i++) {
        Object.assign(racer, { x: 0, y: 0, angle: Math.PI, speed: 0 });
        Object.assign(by, { x: 0, y: -8, angle: Math.PI, speed: -TOP });
        now += 1000;
        mode.contact(by, racer, now);
      }
    }
  };
  const points = (racer: Racer) =>
    mode.hud(now).scores.find((row) => row.name === racer.name)!.points;

  it("un tête-à-queue rapporte à celui qui l'a donné, une fois fini", () => {
    ram(racers[0], racers[1], true);
    const hit = points(racers[0]);
    expect(hit).toBeGreaterThan(0);
    expect(hit).toBeLessThan(SPIN_POINTS[90]);
    // (en rotation : plus de volant)
    expect(
      mode.steer(racers[1], { [MoveAction.go_forward]: true }, now)[
        MoveAction.go_forward
      ]
    ).toBeFalsy();
    run(1500);
    expect(points(racers[0])).toBeGreaterThanOrEqual(hit + SPIN_POINTS[90]);
    expect(points(racers[1])).toBe(0);
  });

  it("l'avant crevé, il chauffe, devient une épave et ne bouge plus", () => {
    const [me, foe] = racers;
    wreckAll(me, [foe]);
    const before = points(me);
    run(12_000);
    expect(mode.hud(now).scores.find((s) => s.name === "a")?.out).toBe(true);
    expect(points(me)).toBeGreaterThanOrEqual(before + WRECK_POINTS);
    expect(mode.holds(foe)).toBe(true);
    // (une épave tapée ne rapporte plus rien)
    const then = points(me);
    ram(me, foe);
    expect(points(me)).toBe(then);
  });

  it("le dernier qui roule gagne la manche, tous repartent à neuf ; trois manches", () => {
    const [me, a, b] = racers;
    for (let round = 1; round <= ROUNDS; round++) {
      expect(mode.hud(now).round).toBe(round);
      wreckAll(me, [a, b]);
      // (9 s de surchauffe, 4 s de résultat)
      run(14_000);
      const hud = mode.hud(now);
      if (round < ROUNDS) {
        expect(hud.wear.front).toBe(0);
        expect(hud.left).toBe(3);
        run(6000);
      }
    }
    expect(replaced).toHaveLength(racers.length * (ROUNDS - 1));
    expect(mode.over()).toBe(true);
    const outcome = mode.outcome();
    expect(outcome.ranking[0]).toBe(me);
    expect(outcome.facts?.get(me)?.rounds).toBe(3);
    expect(points(me)).toBeGreaterThan(3 * ROUND_POINTS);
  });

  it("le joueur hors course : la caméra suit un survivant, il peut terminer la manche", () => {
    const [me, a, b] = racers;
    expect(mode.watched(now)).toBeNull();
    mode.skip(now);
    expect(mode.hud(now).phase).toBe("fight");
    wreckAll(a, [me]);
    run(14_000);
    expect(mode.hud(now).wrecked).toBe(true);
    expect([a, b]).toContain(mode.watched(now));
    expect(mode.hud(now).skip).toBe(true);
    mode.skip(now);
    // (b n'a rien reçu : le moins abîmé gagne)
    expect(mode.hud(now)).toMatchObject({
      phase: "end",
      winner: { name: "b" },
    });
  });

  it("cinquante secondes passées, la zone se resserre ; dehors le moteur chauffe", () => {
    run(40_000);
    expect(mode.minimapMarkers()).toHaveLength(0);
    racers[0].x = 270;
    run(25_000);
    expect(mode.minimapMarkers()).toHaveLength(1);
    const hud = mode.hud(now);
    expect(hud.outside || hud.wrecked).toBe(true);
    // (elle finit toujours)
    run(50_000);
    expect(mode.hud(now).round > 1 || mode.hud(now).phase === "end").toBe(true);
  });

  it("une pause ne fait pas avancer la manche", () => {
    run(5000);
    const left = mode.hud(now).timeLeft;
    mode.shift(now, 60_000);
    now += 60_000;
    expect(mode.hud(now).timeLeft).toBe(left);
  });
});
