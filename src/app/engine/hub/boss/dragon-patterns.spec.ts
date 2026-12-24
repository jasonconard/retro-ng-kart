import { HOP_CLEAR, HOP_TIME, SWITCH_TIME } from "./cloud-rails";
import {
  FIRST_BLOW,
  HAZARDS,
  Hazard,
  ORDERS,
  PATTERNS,
  REST,
  WINDOW,
  layPattern,
  windowBolts,
} from "./dragon-patterns";

/**
 * Aucun enchaînement n'est imparable : on explore tout ce qu'un kart peut faire, par pas de
 * STEP ms, chaque coup élargi de MARGIN ms de part et d'autre (une marge d'humain).
 */
const STEP = 20;
const MARGIN = 60;
const SWITCH = SWITCH_TIME / STEP;
const HOP = HOP_TIME / STEP;

/** Un état : rail d'où il vient, rail où il va, pas depuis le changement, depuis le saut */
type State = [from: number, rail: number, moved: number, hop: number];

const keyOf = ([from, rail, moved, hop]: State) =>
  from + 3 * rail + 9 * moved + 9 * (SWITCH + 1) * hop;

/** Les rails pris à `t` : à ne pas toucher, ou à sauter */
function takenAt(blows: readonly Hazard[], t: number, hoppable: boolean) {
  // (un saut tient moins longtemps qu'un rail quitté : une marge plus courte)
  const room = hoppable ? MARGIN / 2 : MARGIN;
  const taken = [false, false, false];
  for (const blow of blows) {
    if (
      HAZARDS[blow.kind].hop === hoppable &&
      t >= blow.from - room &&
      t < blow.to + room
    ) {
      for (const rail of blow.rails) {
        taken[rail] = true;
      }
    }
  }
  return taken;
}

/** Les états encore debout de `start` à `end` ; `begin` : les états au départ */
function survivors(
  blows: readonly Hazard[],
  begin: State[],
  start: number,
  end: number
): State[] {
  let states = begin;
  const seen = new Uint32Array(9 * (SWITCH + 1) * (HOP + 1));
  let step = 0;
  for (let t = start; t < end && states.length > 0; t += STEP) {
    step++;
    const hard = takenAt(blows, t, false);
    const low = takenAt(blows, t, true);
    const next: State[] = [];
    for (const [from, rail, moved, hop] of states) {
      const ways = moved >= SWITCH ? [0, -1, 1] : [0];
      const hops = hop >= HOP ? [false, true] : [false];
      for (const way of ways) {
        const to = rail + way;
        if (to < 0 || to > 2) {
          continue;
        }
        for (const jump of hops) {
          const s: State = [
            way === 0 ? from : rail,
            to,
            way === 0 ? Math.min(SWITCH, moved + 1) : 0,
            jump ? 0 : Math.min(HOP, hop + 1),
          ];
          const over = s[2] < SWITCH / 2 ? s[0] : s[1];
          const share = s[3] / HOP;
          const high =
            s[3] < HOP && share >= HOP_CLEAR[0] && share <= HOP_CLEAR[1];
          const key = keyOf(s);
          if (!hard[over] && (high || !low[over]) && seen[key] !== step) {
            seen[key] = step;
            next.push(s);
          }
        }
      }
    }
    states = next;
  }
  return states;
}

const still = (rail: number): State => [rail, rail, SWITCH, HOP];

describe("les enchaînements du Dragon azur", () => {
  it("laissent toujours un rail ou un saut, dans tous les ordres, d'où que l'on parte", () => {
    for (const [phase, patterns] of PATTERNS.entries()) {
      for (const [k, pattern] of patterns.entries()) {
        for (const order of ORDERS) {
          const blows = layPattern(pattern, order, 0);
          for (const rail of [0, 1, 2]) {
            const left = survivors(
              blows,
              [still(rail)],
              FIRST_BLOW - 500,
              pattern.length
            );
            expect(
              left.length,
              `phase ${phase + 1}, ${k + 1}, ${order.join("")}, rail ${rail}`
            ).toBeGreaterThan(0);
          }
        }
      }
    }
  }, 20_000);

  it.each([0, 1, 2, 3])(
    "à la suite l'un de l'autre aussi, l'ouverture entre les deux comprise (phase %i)",
    (phase) => {
      const patterns = PATTERNS[phase];
      for (const first of patterns) {
        for (const second of patterns) {
          for (const weak of [0, 1, 2]) {
            const between = first.length + WINDOW[phase] + REST;
            const blows = [
              ...layPattern(first, ORDERS[weak], 0),
              ...windowBolts(phase, weak, first.length, () => weak / 3),
              ...layPattern(second, ORDERS[5 - weak], between),
            ];
            const left = survivors(
              blows,
              [still(weak)],
              FIRST_BLOW - 500,
              between + second.length
            );
            expect(
              left.length,
              `phase ${phase + 1}, ${patterns.indexOf(first) + 1} puis ${patterns.indexOf(second) + 1}, rail ${weak}`
            ).toBeGreaterThan(0);
          }
        }
      }
    },
    20_000
  );

  it("la foudre et les coups qui ne se sautent pas laissent un rail à chaque instant", () => {
    for (const patterns of PATTERNS) {
      for (const pattern of patterns) {
        const blows = layPattern(pattern, [0, 1, 2], 0);
        for (let t = 0; t < pattern.length; t += 10) {
          const taken = new Set(
            blows
              .filter(
                (one) => !HAZARDS[one.kind].hop && t >= one.from && t < one.to
              )
              .flatMap((one) => one.rails)
          );
          expect(taken.size).toBeLessThan(3);
        }
      }
    }
  });

  it("commencent après FIRST_BLOW, finissent avant l'ouverture, s'annoncent à temps", () => {
    for (const patterns of PATTERNS) {
      for (const pattern of patterns) {
        for (const blow of layPattern(pattern, [0, 1, 2], 0)) {
          expect(blow.from).toBeGreaterThanOrEqual(FIRST_BLOW);
          expect(blow.to).toBeLessThanOrEqual(pattern.length + 1);
          expect(blow.from - blow.warnAt).toBeGreaterThanOrEqual(1100);
        }
      }
    }
  });

  it("l'ouverture : le rail d'en face reste sûr", () => {
    for (const phase of [0, 1, 2, 3]) {
      for (const rail of [0, 1, 2]) {
        for (const luck of [0.1, 0.9]) {
          for (const bolt of windowBolts(phase, rail, 0, () => luck)) {
            expect(bolt.rails).not.toContain(rail);
          }
        }
      }
    }
  });
});
