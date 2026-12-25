import type { BossPrey } from "./boss-foe";
import {
  BLAST_RADIUS,
  Capitaine,
  CAPITAINE_HP,
  CAPITAINE_NOTCHES,
  CapitaineEvents,
  CHAIN,
  DAZED_TIME,
  ENDS,
  IMPACT_GAP,
  IMPACT_RADIUS,
  JUMP_CUE,
  LANE,
  LOADS,
  ORDER_TIME,
  SHUT_TIME,
} from "./capitaine";
import { sequence } from "./capitaine-sim";
import {
  CAPITAINE_ARENA,
  DECK_Z,
  deckZ,
  fromFrame,
  onShip,
  PORTS,
  shipPoint,
} from "./ghost-ship";

const STEP = 1000 / 60;
const FLOOR = CAPITAINE_ARENA.floor!;
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Le Capitaine et un kart que l'on pose où l'on veut */
function fight(seed = 5, phase = 0) {
  const foe = new Capitaine(CAPITAINE_ARENA, 0, sequence(seed));
  if (phase > 0) {
    foe.hp = Math.round(CAPITAINE_NOTCHES[phase - 1] * CAPITAINE_HP);
  }
  const game = {
    foe,
    now: 0,
    prey: {
      ...fromFrame(CAPITAINE_ARENA, 40, -200),
      vx: 0,
      vy: 0,
      airborne: false,
      heading: 0,
      h: FLOOR,
    } as BossPrey,
    /** Un pas ; ce qui s'est passé */
    step(): CapitaineEvents {
      game.now += STEP;
      return foe.tick(game.now, game.prey);
    },
    /** Jusqu'à ce que ce soit vrai (au plus `ms`) */
    until(test: (events: CapitaineEvents) => boolean, ms = 60_000) {
      for (const end = game.now + ms; game.now < end;) {
        const events = game.step();
        if (test(events)) {
          return events;
        }
      }
      throw new Error(`jamais arrivé (${foe.state})`);
    },
    /** Le kart posé là, roulant vers ce point */
    put(
      at: { x: number; y: number },
      to: { x: number; y: number } | null = null,
      z = 0
    ) {
      const d = to ? apart(at, to) || 1 : 1;
      game.prey = {
        ...game.prey,
        x: at.x,
        y: at.y,
        h: FLOOR + z,
        vx: to ? ((to.x - at.x) / d) * 2.2 : 0,
        vy: to ? ((to.y - at.y) / d) * 2.2 : 0,
      };
    },
    deck(s: number, t: number, to: { x: number; y: number } | null = null) {
      game.put(shipPoint(CAPITAINE_ARENA, s, t), to, deckZ(s));
    },
  };
  return game;
}
type Game = ReturnType<typeof fight>;

/** Un baril posé, poussé dans la batterie */
function sendOne(game: Game, port = 2) {
  const { foe } = game;
  game.until(() => foe.barrels.some((one) => one.state === "sit"));
  const one = foe.barrels.find((barrel) => barrel.state === "sit")!;
  const to = shipPoint(CAPITAINE_ARENA, PORTS[port], 66);
  game.put(one, to);
  expect(game.step().sent).not.toBeNull();
  game.put(fromFrame(CAPITAINE_ARENA, 40, -250));
  return game.until((events) => events.hulled !== null);
}

describe("le Capitaine fantôme (capitaine.ts)", () => {
  it("une bordée : annoncée, jamais toute la largeur, jamais dans sa coque", () => {
    for (let seed = 1; seed < 30; seed++) {
      const game = fight(seed);
      const { foe } = game;
      game.put(fromFrame(CAPITAINE_ARENA, -120 + seed * 9, -40 - seed * 5));
      game.until((events) => events.ordered);
      expect(foe.shots.length).toBeGreaterThan(1);
      for (const [k, shot] of foe.shots.entries()) {
        expect(shot.lands - game.now).toBeGreaterThan(ORDER_TIME);
        const { s, t } = onShip(CAPITAINE_ARENA, shot.to.x, shot.to.y);
        expect(t > 70 || s < 0).toBe(true);
        for (const other of foe.shots.slice(k + 1)) {
          // (entre deux cercles, un kart passe)
          expect(apart(shot.to, other.to)).toBeGreaterThan(
            2 * IMPACT_RADIUS + 26
          );
        }
      }
      expect(IMPACT_GAP - 2 * IMPACT_RADIUS).toBeGreaterThan(30);
    }
  });

  it("un kart qui ne bouge pas prend le boulet ; à côté, non", () => {
    const game = fight(3);
    game.until((events) => events.splashed !== null && events.rock);
    const other = fight(3);
    other.until((events) => events.ordered);
    const [shot] = other.foe.shots;
    other.put({ x: shot.to.x + IMPACT_RADIUS + 12, y: shot.to.y });
    expect(other.until((events) => events.splashed !== null).rock).toBe(false);
  });

  it("un baril poussé face au navire le blesse ; de travers, il saute pour rien", () => {
    const game = fight();
    const { foe } = game;
    expect(sendOne(game).scored).toBe(true);
    expect(foe.hp).toBe(CAPITAINE_HP - 1);

    game.until(() => foe.barrels.some((one) => one.state === "sit"));
    const one = foe.barrels.find((barrel) => barrel.state === "sit")!;
    const back = fromFrame(CAPITAINE_ARENA, 40, -900);
    game.put(one, back);
    game.step();
    expect(foe.bubble(game.now)).toContain("Raté");
    game.put(fromFrame(CAPITAINE_ARENA, 200, -200));
    game.until((events) => events.blasted !== null);
    expect(foe.hp).toBe(CAPITAINE_HP - 1);
  });

  it("à l'arrêt contre un baril, rien ne part ; il saute, et son souffle touche", () => {
    const game = fight();
    const { foe } = game;
    game.until(() => foe.barrels.some((one) => one.state === "sit"));
    const one = foe.barrels.find((barrel) => barrel.state === "sit")!;
    game.put({ x: one.x + 10, y: one.y });
    const events = game.until(
      (found) =>
        found.blasted !== null && apart(found.blasted, game.prey) < BLAST_RADIUS
    );
    expect(events.rock).toBe(true);
    expect(foe.hp).toBe(CAPITAINE_HP);
  });

  it("l'équipage : percuté il s'écroule ; deux boutefeux rendus, la grille s'ouvre", () => {
    const game = fight(5, 1);
    const { foe } = game;
    expect(foe.solid(...gate())).toBe(true);
    for (let load = 0; load < LOADS; load++) {
      game.put(fromFrame(CAPITAINE_ARENA, 40, -250));
      game.until(() =>
        foe.crew.some((one) => one.bearer && one.state === "walk")
      );
      const one = foe.crew.find(
        (sailor) => sailor.bearer && sailor.state === "walk"
      )!;
      const { s } = onShip(CAPITAINE_ARENA, one.x, one.y);
      game.put(one, shipPoint(CAPITAINE_ARENA, Math.max(180, s), 66));
      const events = game.step();
      expect(events.boned).not.toBeNull();
      expect(events.sent).not.toBeNull();
      game.put(fromFrame(CAPITAINE_ARENA, 40, -250));
      game.until((found) => found.hulled !== null);
    }
    game.until((events) => events.gateOpened);
    expect(foe.state).toBe("dazed");
    expect(foe.solid(...gate())).toBe(false);
    // (de la plage, on ne l'atteint pas : il faut monter)
    game.put({ x: foe.x, y: foe.y }, fromFrame(CAPITAINE_ARENA, 0, 0));
    game.now += 400;
    expect(game.step().scored).toBe(false);
    const { hp } = foe;
    for (let ram = 0; ram < 2; ram++) {
      game.now += SHUT_TIME;
      game.deck(foe.deck.s, foe.deck.t + 8, foe);
      game.until((events) => !!events.scored, 1000);
    }
    expect(foe.hp).toBe(hp - 2);
  });

  it("étourdi, personne ne vient : son souffle renvoie qui traîne, la grille se ferme", () => {
    const game = fight(8, 1);
    const { foe } = game;
    game.until((events) => events.phaseUp);
    tumble(game);
    game.now += DAZED_TIME;
    game.until((events) => events.gusted);
    game.deck(250, 0);
    const events = game.step();
    const pushed = onShip(
      CAPITAINE_ARENA,
      game.prey.x + events.push!.x,
      game.prey.y + events.push!.y
    );
    expect(pushed.s).toBeLessThan(249);
    expect(foe.shut).toBe(false);
    game.put(fromFrame(CAPITAINE_ARENA, 40, -200));
    game.until((found) => found.gateShut);
    // (jamais refermée sur un kart qui s'y trouve)
    const [x, y] = gate();
    expect(foe.solid(x + 1, y, { x, y })).toBe(false);
  });

  it("l'ancre : la chaîne se saute, prévenue ; dehors, elle ne touche pas", () => {
    const whirl = (away: number, jumps: boolean) => {
      const game = fight(4, 2);
      const { foe } = game;
      game.until(() => foe.state === "whirl");
      let hits = 0;
      let cues = 0;
      let cue = false;
      while (foe.state === "whirl") {
        const way = Math.atan2(
          CAPITAINE_ARENA.x - foe.x,
          CAPITAINE_ARENA.y - 60 - foe.y
        );
        game.put({
          x: foe.x + Math.sin(way) * away,
          y: foe.y + Math.cos(way) * away,
        });
        const events = game.step();
        cues += events.jump && !cue ? 1 : 0;
        cue = !!events.jump;
        game.prey.hopping = jumps && cue;
        // (les sabres des marins, à part)
        hits += events.rock && !events.slashed ? 1 : 0;
      }
      return { hits, cues };
    };
    expect(whirl(90, false).hits).toBeGreaterThan(1);
    expect(whirl(90, true).hits).toBe(0);
    expect(whirl(90, true).cues).toBeGreaterThan(1);
    expect(whirl(CHAIN + 24, false)).toEqual({ hits: 0, cues: 0 });
    expect(JUMP_CUE).toBeGreaterThan(400);
  });

  it("lancée, elle se plante : deux coups, pas trois, puis elle revient", () => {
    const game = fight(4, 2);
    const { foe } = game;
    game.put(fromFrame(CAPITAINE_ARENA, 60, -230));
    game.until((events) => events.planted !== null);
    const { hp } = foe;
    let hits = 0;
    while (foe.state === "planted") {
      game.put(
        {
          x: foe.x - Math.sin(foe.iron.way) * 16,
          y: foe.y - Math.cos(foe.iron.way) * 16,
        },
        foe
      );
      hits += game.step().scored ? 1 : 0;
    }
    expect(hits).toBe(2);
    expect(foe.hp).toBe(hp - 2);
    game.until((events) => events.yanked);
  });

  it("l'ancre, le duel : chaque coup qui compte se voit, un missile aussi, une seule fois", () => {
    for (const phase of [2, 3]) {
      const game = fight(4, phase);
      const { foe } = game;
      game.until((events) => events.phaseUp);
      for (let k = 0; k < 60 * 90 && !foe.weak(game.now); k++) {
        if (phase === 3) {
          game.deck(foe.deck.s > 260 ? 200 : 320, foe.run.t > 0 ? -40 : 40);
        } else {
          game.put(fromFrame(CAPITAINE_ARENA, 60, -230));
        }
        foe.hp = phase === 3 ? 6 : foe.hp;
        game.step();
      }
      const { hp } = foe;
      // (les objets avancent à leur heure, un rien avant le pas du combat)
      expect(foe.struckBy("missile", game.now + 5)).toBe(true);
      expect(foe.hp).toBe(hp - 1);
      expect(game.step().hurt, `phase ${phase + 1}`).not.toBeNull();
      expect(game.step().hurt).toBeNull();
    }
  });

  it("touché quand il se garde : il pare, on le sait, jamais en rafale", () => {
    const game = fight(4, 2);
    const { foe } = game;
    game.until((events) => events.phaseUp);
    game.until(() => foe.state === "fling");
    const { hp } = foe;
    let parries = 0;
    for (const end = game.now + 600; game.now < end;) {
      game.put({ x: foe.x - 15, y: foe.y }, foe);
      parries += game.step().parried ? 1 : 0;
    }
    expect(parries).toBe(1);
    expect(foe.hp).toBe(hp);
  });

  it("le duel : le sabre épargne toujours un couloir, la charge se plante", () => {
    const game = fight(11, 3);
    const { foe } = game;
    game.until((events) => events.phaseUp);
    expect(foe.solid(...gate())).toBe(false);
    let sabres = 0;
    let lodged = 0;
    for (let k = 0; k < 60 * 90 && (sabres < 4 || lodged < 2); k++) {
      const mine = foe.deck.s > 260 ? 200 : 320;
      if (foe.state === "sabre") {
        game.deck(mine, foe.sabre.free * LANE);
      } else if (foe.state === "dash" || foe.state === "charge") {
        game.deck(mine, foe.run.t > 0 ? -40 : 40);
      } else {
        game.deck(mine, 0);
      }
      foe.hp = 6;
      const barrel = foe.barrels.length > 0;
      const events = game.step();
      sabres += events.sabred ? 1 : 0;
      lodged += events.lodged ? 1 : 0;
      if (!barrel) {
        expect(events.rock || events.heavy).toBe(false);
      }
      expect(foe.z).toBeGreaterThan(DECK_Z - 1);
    }
    expect(sabres).toBeGreaterThanOrEqual(4);
    expect(lodged).toBeGreaterThanOrEqual(2);
  });

  it("le duel : un baril renvoyé, qu'il rend, qu'on lui rend encore, l'étourdit", () => {
    const game = fight(6, 3);
    const { foe } = game;
    let rallied = 0;
    let hp = 0;
    for (
      let k = 0;
      k < 60 * 120 && !(rallied && foe.state === "stunned");
      k++
    ) {
      const s = foe.deck.s > 260 ? ENDS.waist + 20 : ENDS.stern - 20;
      const roll = foe.barrels.find((one) => one.state === "roll");
      game.deck(s, roll ? onShip(CAPITAINE_ARENA, roll.x, roll.y).t : 40, foe);
      foe.hp = 6;
      ({ hp } = foe);
      const events = game.step();
      rallied += events.rallied ? 1 : 0;
    }
    expect(rallied).toBeGreaterThan(0);
    expect(foe.state).toBe("stunned");
    expect(foe.hp).toBe(hp - 1);
  });

  it("en pause, rien n'avance ; mort, plus rien ne touche", () => {
    const game = fight(2);
    const { foe } = game;
    game.until((events) => events.ordered);
    const left = foe.shots[0].lands - game.now;
    foe.shift(5000);
    game.now += 5000;
    expect(foe.shots[0].lands - game.now).toBeCloseTo(left);
    foe.hp = 0;
    expect(game.step().died).toBe(true);
    expect(foe.shots).toHaveLength(0);
    for (let k = 0; k < 300; k++) {
      const events = game.step();
      expect(events.rock || events.heavy).toBe(false);
    }
  });
});

function gate(): [number, number] {
  const { x, y } = shipPoint(CAPITAINE_ARENA, 32, 0);
  return [x, y];
}

/** Ses deux barils rendus, par le raccourci des boutefeux */
function tumble(game: Game) {
  const { foe } = game;
  while (foe.shut) {
    game.put(fromFrame(CAPITAINE_ARENA, 40, -250));
    game.until(
      () =>
        !foe.shut || foe.crew.some((one) => one.bearer && one.state === "walk")
    );
    const one = foe.crew.find(
      (sailor) => sailor.bearer && sailor.state === "walk"
    );
    if (one) {
      const { s } = onShip(CAPITAINE_ARENA, one.x, one.y);
      game.put(one, shipPoint(CAPITAINE_ARENA, Math.max(180, s), 66));
      game.step();
    }
  }
}
