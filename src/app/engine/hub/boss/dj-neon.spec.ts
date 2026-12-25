import {
  DjNeon,
  LASER_GAPS,
  LASER_TIME,
  NEON_HP,
  NEON_NOTCHES,
  NEON_PHASES,
  NeonEvents,
  NeonPhase,
  VINYL_LANE,
} from "./dj-neon";
import { sequence } from "./dj-neon-sim";
import type { BossPrey } from "./boss-foe";
import { NEON_ARENA, TILES, tileAt } from "./neon-stage";

const STEP = 1000 / 60;
const { x: X, y: Y } = NEON_ARENA;

describe("DJ Néon", () => {
  let foe: DjNeon;
  let now: number;
  const seen: NeonEvents[] = [];

  const at = (
    x: number,
    y: number,
    more: Partial<BossPrey> = {}
  ): BossPrey => ({
    x: X + x,
    y: Y + y,
    vx: 0,
    vy: 0,
    airborne: false,
    z: 0,
    heading: Math.PI / 2,
    ...more,
  });
  const tick = (prey: BossPrey) => {
    now += STEP;
    const events = foe.tick(now, prey);
    seen.push(events);
    return events;
  };
  /** Jusqu'à ce que `done` soit vrai, le kart là où `prey` dit */
  const until = (done: () => boolean, prey: () => BossPrey, most = 60 * 90) => {
    for (let k = 0; k < most && !done(); k++) {
      tick(prey());
    }
    expect(done()).toBe(true);
  };
  /** Le kart sur une dorée s'il y en a, sinon à l'abri */
  const groovy = () => {
    const { floor } = foe;
    const k = floor?.gold[0] ?? floor?.red.findIndex((on) => !on) ?? 3;
    return at(TILES[k].x, TILES[k].y);
  };
  const cut = () => until(() => foe.state === "cut", groovy);
  const blur = () => {
    cut();
    until(
      () => foe.state === "blur",
      () => {
        const plug = foe.speakers.find((one) => one.plug)?.plug;
        return plug ? at(plug.x, plug.y, { vx: 2 }) : groovy();
      }
    );
  };

  beforeEach(() => {
    now = 0;
    seen.length = 0;
    foe = new DjNeon(NEON_ARENA, 0, sequence(11));
  });

  it("intouchable à sa platine : ni le kart, ni un missile", () => {
    for (let k = 0; k < 200; k++) {
      tick(at(45, 0, { vx: 2 }));
    }
    expect(foe.hp).toBe(NEON_HP);
    expect(foe.weak()).toBe(false);
    expect(foe.target()).toBeNull();
    expect(foe.reached(X, Y, 20)).toBe(false);
    expect(foe.struckBy()).toBe(false);
  });

  it("les dalles : annoncées une mesure entière, elles claquent sur le temps fort", () => {
    until(
      () => !!foe.floor,
      () => at(160, 0)
    );
    const floor = foe.floor!;
    expect(floor.red[tileAt(160, 0)]).toBe(true);
    const from = now;
    until(
      () => seen.at(-1)!.zapped,
      () => at(160, 0)
    );
    expect(now - from).toBeGreaterThan(4 * foe.beat.beat - 2 * STEP);
    expect(Math.abs(now - foe.beat.when(floor.at))).toBeLessThan(STEP + 1);
    expect(seen.at(-1)!.rock).toBe(true);
    // (une dalle sûre : rien ; un kart en l'air non plus)
    const safe = TILES[floor.red.findIndex((on) => !on)];
    expect(tick(at(safe.x, safe.y)).rock).toBe(false);
    expect(tick(at(160, 0, { airborne: true })).rock).toBe(false);
    expect(tick(at(160, 0)).rock).toBe(true);
  });

  it("les dorées volent le rythme ; assez, et les prises tombent", () => {
    cut();
    expect(seen.filter((one) => one.gold)).toHaveLength(NEON_PHASES[0].need);
    expect(foe.speakers.filter((one) => one.plug)).toHaveLength(2);
    expect(foe.weak()).toBe(true);
    // (à l'arrêt dessus : rien ne s'arrache)
    const plug = foe.speakers.find((one) => one.plug)!.plug!;
    expect(tick(at(plug.x, plug.y)).unplugged).toBeNull();
    expect(tick(at(plug.x, plug.y, { vx: 2 })).unplugged).toEqual(plug);
  });

  it("trop lent : il rebranche ; les enceintes muettes le restent, une dorée suffit", () => {
    cut();
    const { plug } = foe.speakers.find((one) => one.plug)!;
    tick(at(plug!.x, plug!.y, { vx: 2 }));
    until(
      () => seen.at(-1)!.rewired,
      () => at(TILES[3].x, TILES[3].y)
    );
    expect(foe.needed).toBe(1);
    expect(foe.speakers.filter((one) => one.mute)).toHaveLength(1);
    cut();
    expect(foe.speakers.filter((one) => one.plug)).toHaveLength(1);
  });

  it("brouillé : deux coups, il saute ailleurs entre les deux, puis change de morceau", () => {
    blur();
    const first = { x: foe.x, y: foe.y };
    expect(Math.hypot(first.x, first.y)).toBeGreaterThan(100);
    const chase = () => at(foe.x, foe.y, { vx: 2 });
    until(() => foe.hp === NEON_HP - 1, chase);
    expect(foe.state).toBe("blur");
    expect(Math.hypot(foe.x - first.x, foe.y - first.y)).toBeGreaterThan(80);
    until(() => foe.hp === NEON_HP - 2, chase);
    // (la phase est finie : il change de morceau)
    expect(foe.state).toBe("switch");
    expect([foe.x, foe.y]).toEqual([0, 0]);
    expect(foe.speakers.every((one) => !one.mute && !one.plug)).toBe(true);
    for (let k = 0; k < 60; k++) {
      tick(chase());
    }
    expect(foe.hp).toBe(NEON_HP - 2);
  });

  it("deux coups par phase, pas un de plus : quatre phases, huit coups", () => {
    expect(NEON_HP).toBe(8);
    const chase = () => at(foe.x, foe.y, { vx: 2 });
    for (const phase of [0, 1, 2, 3]) {
      expect(foe.phaseShown).toBe(phase);
      blur();
      seen.length = 0;
      until(() => foe.state !== "blur", chase);
      expect(seen.filter((one) => one.hurt)).toHaveLength(2);
    }
    expect(foe.hp).toBe(0);
  });

  it("un missile arrache une prise, et le touche quand il est brouillé", () => {
    cut();
    const plug = foe.speakers.find((one) => one.plug)!.plug!;
    expect(foe.reached(X + plug.x, Y + plug.y, 6)).toBe(true);
    expect(foe.struckBy()).toBe(true);
    expect(tick(groovy()).unplugged).toEqual(plug);
    blur();
    until(
      () => foe.weak(),
      () => at(-foe.x, -foe.y)
    );
    expect(foe.reached(X + foe.x, Y + foe.y, 6)).toBe(true);
    foe.struckBy();
    tick(at(-foe.x, -foe.y));
    expect(foe.hp).toBe(NEON_HP - 1);
  });

  it("chaque phase a son tempo, plus vif ; elle commence sur une mesure de répit", () => {
    const tempos = NEON_PHASES.map(({ bpm }: NeonPhase) => bpm);
    expect([...tempos].sort((a, b) => a - b)).toEqual(tempos);
    for (const phase of [1, 2, 3]) {
      foe.hp = Math.round(foe.notches[phase - 1] * NEON_HP);
      foe.restart(now);
      expect(foe.phaseShown).toBe(phase);
      expect(foe.beat.bpm).toBe(tempos[phase]);
      const from = now;
      until(
        () => !!foe.floor,
        () => at(160, 0)
      );
      expect(now - from).toBeGreaterThan(6 * foe.beat.beat);
    }
  });

  it("le vinyle : sa ligne annoncée une mesure, il ne prend qu'elle", () => {
    foe.hp = NEON_NOTCHES[0] * NEON_HP;
    foe.restart(now);
    const calm = () => {
      // (sans ça, des dorées manquées appellent d'autres vinyles)
      (foe as unknown as { lost: number }).lost = 0;
      return at(150, 90);
    };
    until(() => foe.vinyls.length > 0, calm);
    const [vinyl] = foe.vinyls;
    const from = now;
    const lane = (off: number) =>
      vinyl.axis === "x" ? at(60, vinyl.lane + off) : at(vinyl.lane + off, 60);
    let hits = 0;
    until(
      () => {
        hits += seen.at(-1)!.knock ? 1 : 0;
        return foe.vinyls.length === 0;
      },
      () => (calm(), lane(0))
    );
    expect(hits).toBeGreaterThan(3);
    expect(now - from).toBeGreaterThan(8 * foe.beat.beat);
    // (à côté de sa ligne : jamais)
    foe.restart(now);
    until(() => foe.vinyls.length > 0, calm);
    const [next] = foe.vinyls;
    until(
      () => {
        expect(seen.at(-1)!.knock).toBeFalsy();
        return foe.vinyls.length === 0;
      },
      () => {
        calm();
        const beside = next.lane + VINYL_LANE + 2;
        return next.axis === "x" ? at(60, beside) : at(beside, 60);
      }
    );
  });

  describe("les lasers", () => {
    beforeEach(() => {
      foe.hp = NEON_NOTCHES[1] * NEON_HP;
      foe.restart(now);
    });
    const watch = (r: number, hop = false) => {
      until(
        () => !!foe.lasers,
        () => at(r, 0)
      );
      let rocks = 0;
      let cues = 0;
      let jumped = -Infinity;
      const from = now;
      until(
        () => {
          const last = seen.at(-1)!;
          rocks += last.rock && !foe.burnt ? 1 : 0;
          cues += last.jump ? 1 : 0;
          if (last.jump && now - jumped > 700) {
            jumped = now;
          }
          return !foe.lasers;
        },
        () => at(r, 0, { hopping: hop && now - jumped < 171 })
      );
      return { rocks, cues, lasted: (now - from) / foe.beat.beat };
    };

    it("un kart au sol, hors d'un trou : touché ; « SAUTE ! » l'a prévenu", () => {
      const { rocks, cues, lasted } = watch(172);
      expect(rocks).toBeGreaterThan(0);
      expect(cues).toBeGreaterThan(10);
      expect(lasted).toBeGreaterThan(LASER_TIME + 3);
    });

    it("un saut à « SAUTE ! » passe par-dessus, près de la platine comme au bord", () => {
      for (const r of [60, 172, 280]) {
        expect(watch(r, true).rocks).toBe(0);
        until(
          () => !foe.lasers && !foe.floor,
          () => at(r, 0)
        );
      }
    });

    it("dans l'anneau vert, rien : ni l'un, ni l'autre", () => {
      until(
        () => !!foe.lasers,
        () => at(172, 0)
      );
      const { gap } = foe.lasers!;
      const r = (LASER_GAPS[gap][0] + LASER_GAPS[gap][1]) / 2;
      until(
        () => {
          expect(seen.at(-1)!.jump).toBeFalsy();
          expect(seen.at(-1)!.rock && !foe.burnt).toBe(false);
          return !foe.lasers;
        },
        () => at(r, 0)
      );
    });

    it("deux trous possibles, larges, qui ne se recouvrent pas", () => {
      const [a, b] = LASER_GAPS;
      expect(a[1]).toBeLessThan(b[0]);
      for (const [from, to] of LASER_GAPS) {
        expect(to - from).toBeGreaterThan(60);
      }
    });
  });

  it("une pause ne change rien à la suite", () => {
    until(
      () => !!foe.floor,
      () => at(160, 0)
    );
    const left = foe.beat.when(foe.floor!.at) - now;
    now += 5000;
    foe.shift(5000);
    expect(foe.beat.when(foe.floor!.at) - now).toBeCloseTo(left);
  });
});
