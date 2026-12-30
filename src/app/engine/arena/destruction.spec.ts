import { type InstancedMesh, Scene } from "three";
import { MoveAction, Racer } from "../models/racer";
import { ArenaHost, ArenaSyncLink } from "./arena-mode";
import { DestructionMode, ROUNDS } from "./destruction";
import { ROUND_POINTS, SPIN_POINTS, WRECK_POINTS, Wear } from "./wreck-rules";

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
  let scene: Scene;

  beforeEach(() => {
    racers = [kart("moi", 0, false), kart("a", 100), kart("b", 200)];
    replaced = [];
    now = 1000;
    scene = new Scene();
    mode = new DestructionMode({
      scene,
      racers,
      player: racers[0],
      active: () => racers,
      heightAt: () => 0,
      open: () => true,
      arena: { x: 0, y: 0, radius: 280 },
      sound: () => undefined,
      replace: (racer: Racer) => replaced.push(racer),
      push: (racer: Racer, dx: number, dy: number) => {
        racer.x += dx;
        racer.y += dy;
      },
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

  it("un choc le fait glisser loin, celui qui fonce reste ; des éclats, puis plus rien", () => {
    const [me, foe] = racers;
    const sparks = scene.children.find(
      (one) => (one as InstancedMesh).geometry?.type === "BoxGeometry"
    )!;
    mode.render(now);
    expect(sparks.visible).toBe(false);
    ram(me, foe);
    mode.render(now + 50);
    expect(sparks.visible).toBe(true);
    const from = me.y;
    run(1500);
    expect(foe.y).toBeGreaterThan(40);
    expect(foe.y).toBeLessThan(60);
    expect(me.y).toBeCloseTo(from, 1);
    run(1500);
    mode.render(now);
    expect(sparks.visible).toBe(false);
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

describe("Destruction : le kart suivi, hors course", () => {
  let racers: Racer[];
  let mode: DestructionMode;
  let now: number;
  const wreckIt = (racer: Racer) => {
    const cars = (mode as unknown as { cars: { racer: Racer; wear: Wear }[] })
      .cars;
    cars.find((car) => car.racer === racer)!.wear.heat = 1;
  };
  const run = (ms: number, actions = {}) => {
    for (const end = now + ms; now < end;) {
      now += STEP;
      mode.steer(racers[0], actions, now);
      mode.tick(now);
    }
  };

  beforeEach(() => {
    racers = ["moi", "a", "b", "c"].map((name, i) => kart(name, i * 60, i > 0));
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
    } as unknown as ArenaHost);
    mode.tick(now);
  });
  afterEach(() => mode.dispose());

  it("gauche, droite : le précédent, le suivant, parmi ceux qui roulent", () => {
    const [me, a, b, c] = racers;
    mode.watchOther(1, now);
    expect(mode.watched(now)).toBeNull();
    // (le volant tenu depuis avant : pas un appui)
    wreckIt(me);
    run(2000, { [MoveAction.turn_right]: true });
    expect(mode.watched(now)).toBe(a);
    run(100);
    run(200, { [MoveAction.turn_right]: true });
    expect(mode.watched(now)).toBe(b);
    run(100);
    run(200, { [MoveAction.turn_left]: true });
    run(100);
    run(200, { [MoveAction.turn_left]: true });
    expect(mode.watched(now)).toBe(c);
    mode.watchOther(1, now);
    expect(mode.watched(now)).toBe(a);
    expect(mode.hud(now)).toMatchObject({ watched: "a", others: true });
  });

  it("le kart suivi casse : son épave un instant, puis le suivant tout seul", () => {
    const [me, a, b, c] = racers;
    wreckIt(me);
    run(2000);
    expect(mode.watched(now)).toBe(a);
    wreckIt(a);
    run(500);
    expect(mode.watched(now)).toBe(a);
    run(600);
    expect(mode.watched(now)).toBe(b);
    // (on saute les épaves)
    mode.watchOther(-1, now);
    expect(mode.watched(now)).toBe(c);
    // (un kart de joueur roule encore : la manche est à lui)
    expect(mode.hud(now).skip).toBe(true);
    c.ai = null;
    expect(mode.hud(now).skip).toBe(false);
    mode.skip(now);
    expect(mode.hud(now).phase).toBe("fight");
    c.ai = b.ai;
  });

  it("des karts partis pour de bon : la manche finit sans eux", () => {
    const [, , , c] = racers;
    racers.splice(1, 3);
    run(100);
    expect(mode.hud(now)).toMatchObject({
      phase: "end",
      winner: { isPlayer: true },
    });
    expect(mode.outcome().ranking).not.toContain(c);
    run(40_000);
    expect(mode.over()).toBe(true);
  });
});

/**
 * L'hôte (« h ») et un invité (« i »), chacun ses karts ; « a » est un adversaire,
 * conduit chez l'hôte
 */
describe("Destruction : en ligne, l'état dit et suivi", () => {
  const NAMES = ["h", "i", "a"];
  let now: number;
  let host: Side;
  let guest: Side;
  interface Side {
    mode: DestructionMode;
    kart(id: string): Racer;
    link: ArenaSyncLink;
    replaced: string[];
    sounds: string[];
    wrecks: string[];
  }

  function side(me: string): Side {
    const order = NAMES.map((name, i) => kart(name, i * 100, false));
    const byId = (id: string) => order.find((racer) => racer.name === id);
    const player = byId(me)!;
    if (me === "h") {
      byId("a")!.ai = { recoverTicks: 0 } as unknown as Racer["ai"];
    }
    const mine = me === "h" ? ["h", "a"] : ["i"];
    const made = {
      kart: (id: string) => byId(id)!,
      link: { id: (racer: Racer) => racer.name, racer: byId },
      replaced: [] as string[],
      sounds: [] as string[],
      wrecks: [] as string[],
    };
    const mode = new DestructionMode({
      scene: new Scene(),
      racers: [player, ...order.filter((racer) => racer !== player)],
      order,
      player,
      follower: me !== "h",
      remote: (racer: Racer) => !mine.includes(racer.name),
      heightAt: () => 0,
      open: () => true,
      arena: { x: 0, y: 0, radius: 280 },
      elapsed: (at: number) => at - 1000,
      sound: (kind: string) => made.sounds.push(kind),
      wrecked: (racer: Racer) => made.wrecks.push(racer.name),
      replace: (racer: Racer) => made.replaced.push(racer.name),
    } as unknown as ArenaHost);
    return { ...made, mode };
  }

  beforeEach(() => {
    now = 1000;
    host = side("h");
    guest = side("i");
    host.mode.tick(now);
    guest.mode.tick(now);
  });
  afterEach(() => {
    host.mode.dispose();
    guest.mode.dispose();
  });

  const tell = () =>
    JSON.parse(JSON.stringify(host.mode.snapshot(host.link, now))) as {
      r: unknown;
      k: unknown[][];
    } & Record<string, unknown>;
  const follow = (state: unknown = tell()) =>
    guest.mode.follow(state, guest.link, now);
  const run = (ms: number) => {
    for (const end = now + ms; now < end;) {
      now += STEP;
      host.mode.tick(now);
      follow();
      guest.mode.tick(now);
    }
  };
  const wear = (s: Side, id: string) =>
    (s.mode as unknown as { cars: { racer: Racer; wear: Wear }[] }).cars.find(
      (car) => car.racer.name === id
    )!.wear;
  /** « a » fonce dans le coin arrière de l'invité, chez l'hôte */
  const ramGuest = () => {
    Object.assign(host.kart("i"), { x: 0, y: 0, angle: Math.PI / 2, speed: 0 });
    // (le milieu d'un joueur est dessiné un peu en arrière de sa place)
    Object.assign(host.kart("a"), { x: -5.5, y: -5, angle: 0, speed: TOP });
    host.mode.contact(host.kart("a"), host.kart("i"), now);
    Object.assign(host.kart("a"), { x: 200, speed: 0 });
  };

  it("les dégâts, les points, les épaves, la manche : les mêmes chez l'invité", () => {
    ramGuest();
    run(1500);
    const shown = (s: Side) => {
      const { scores, round, phase, left, timeLeft } = s.mode.hud(now);
      return {
        round,
        phase,
        left,
        timeLeft,
        scores: scores.map(({ name, points, out }) => ({ name, points, out })),
      };
    };
    expect(shown(guest)).toEqual(shown(host));
    for (const id of NAMES) {
      for (const [zone, worn] of Object.entries(wear(host, id))) {
        expect(wear(guest, id)[zone as keyof Wear]).toBeCloseTo(worn, 2);
      }
    }
    // (sur SON kart)
    const { back, left, right } = guest.mode.hud(now).wear;
    expect(back + left + right).toBeGreaterThan(0);
    // L'invité en épave : dit une fois, son moteur coupé, il regarde
    wear(host, "i").heat = 1;
    run(2500);
    expect(guest.wrecks).toEqual(["i"]);
    expect(guest.mode.hud(now)).toMatchObject({
      wrecked: true,
      lastWreck: "i",
      skip: false,
    });
    expect(guest.mode.holds(guest.kart("i"))).toBe(true);
    expect(guest.mode.watched(now)?.name).toBe("a");
    expect(shown(guest)).toEqual(shown(host));
  });

  it("le tête-à-queue : décidé par l'hôte, tourné chez l'invité seulement", () => {
    const { rotation } = host.kart("i");
    ramGuest();
    expect(host.mode.news()).toBe(true);
    expect(host.mode.news()).toBe(false);
    follow();
    guest.mode.tick(now);
    host.mode.tick(now);
    expect(guest.kart("i").rotation).not.toBe(0);
    expect(host.kart("i").rotation).toBe(rotation);
    expect(
      guest.mode.steer(guest.kart("i"), { [MoveAction.go_forward]: true }, now)[
        MoveAction.go_forward
      ]
    ).toBeFalsy();
    // (redit : pas relancé ; fini en même temps, compté par l'hôte)
    run(1500);
    const { rotation: end } = guest.kart("i");
    expect(host.mode.hud(now).scores[0].points).toBeGreaterThanOrEqual(
      SPIN_POINTS[90]
    );
    Object.assign(wear(guest, "i"), { left: 0, right: 0 });
    run(500);
    expect(Math.abs(guest.kart("i").rotation - end)).toBeLessThan(5);
    // (un choc de l'invité chez lui ne décide rien)
    const before = JSON.stringify(guest.mode.hud(now).scores);
    Object.assign(guest.kart("i"), { x: 0, y: -5, angle: 0, speed: TOP });
    Object.assign(guest.kart("a"), { x: 0, y: 0, angle: 1.5, speed: 0 });
    guest.mode.contact(guest.kart("i"), guest.kart("a"), now);
    expect(JSON.stringify(guest.mode.hud(now).scores)).toBe(before);
  });

  it("l'invité presque au contact chez l'hôte : le choc compte", () => {
    Object.assign(host.kart("i"), { x: 0, y: -18, angle: 0, speed: TOP });
    Object.assign(host.kart("a"), { x: 0, y: 0, angle: Math.PI / 2, speed: 0 });
    run(50);
    const points = guest.mode.hud(now).points;
    expect(points).toBeGreaterThan(0);
    // (vu, montré, une seule fois)
    expect(guest.mode.hud(now).gain).toMatchObject({ kind: "hit", points });
    run(100);
    expect(guest.mode.hud(now).points).toBe(points);
  });

  it("la manche suivante : chacun remet ses karts à leur place, l'invité le sien", () => {
    wear(host, "h").heat = 1;
    wear(host, "a").heat = 1;
    run(3000);
    expect(guest.mode.hud(now)).toMatchObject({
      phase: "end",
      winner: { name: "i", isPlayer: true },
    });
    expect(guest.sounds).toEqual(["good"]);
    run(2000);
    expect(host.replaced).toEqual(["h", "a"]);
    expect(guest.replaced).toEqual(["i"]);
    expect(guest.mode.hud(now)).toMatchObject({
      round: 2,
      phase: "ready",
      left: 3,
      wrecked: false,
    });
    // (poussé avant le départ : il reste à sa place)
    guest.kart("i").x += 4;
    run(50);
    expect(guest.kart("i").x).toBe(100);
    // Il part à l'heure, même sans nouvelle
    const until = now + 3500;
    while (now < until) {
      now += STEP;
      guest.mode.tick(now);
    }
    expect(guest.mode.hud(now).phase).toBe("fight");
    // ... et ne décide jamais de la fin
    for (const id of NAMES) {
      wear(guest, id).heat = 1;
    }
    guest.mode.tick(now);
    expect(guest.mode.hud(now)).toMatchObject({ phase: "fight", left: 3 });
  });

  it("revenu en pleine manche : l'état de l'hôte, son kart laissé où il est", () => {
    const away = tell();
    wear(host, "h").heat = 1;
    wear(host, "a").heat = 1;
    for (const end = now + 9000; now < end;) {
      now += STEP;
      host.mode.tick(now);
    }
    expect(host.mode.hud(now)).toMatchObject({ round: 2, phase: "fight" });
    follow();
    expect(guest.mode.hud(now)).toMatchObject({ round: 2, phase: "fight" });
    expect(guest.replaced).toEqual([]);
    // (une vieille nouvelle : ignorée)
    follow(away);
    expect(guest.mode.hud(now).round).toBe(2);
  });

  it("l'invité parti : l'ordinateur prend son kart, la manche va au bout", () => {
    host.kart("i").ai = { recoverTicks: 0 } as unknown as Racer["ai"];
    wear(host, "h").heat = 1;
    run(80_000);
    expect(
      host.mode.hud(now).round > 1 || host.mode.hud(now).phase === "end"
    ).toBe(true);
  });

  it("une valeur cassée est ignorée", () => {
    ramGuest();
    follow();
    const good = JSON.stringify(guest.mode.hud(now));
    const state = tell();
    for (const broken of [
      null,
      3,
      "x",
      [],
      {},
      { ...state, r: 9 },
      { ...state, r: 1.5 },
      { ...state, r: "2" },
      { ...state, p: "pause" },
      { ...state, s: null },
      { ...state, s: -5 },
      { ...state, k: "tous" },
      { ...state, k: [null, 4, [], ["i"]] },
      ...[1, 5, 6, 7, 11].map((at) => ({
        ...state,
        k: state.k.map((car) => car.map((v, i) => (i === at ? "?" : v))),
      })),
      { ...state, k: state.k.map((car) => ["inconnu", ...car.slice(1)]) },
      {
        ...state,
        k: state.k.map((car) => [
          ...car.slice(0, 13),
          ["x", 20],
          [99, "jackpot", 1e9],
        ]),
      },
    ]) {
      expect(() => follow(broken)).not.toThrow();
      expect(JSON.stringify(guest.mode.hud(now))).toBe(good);
    }
  });
});
