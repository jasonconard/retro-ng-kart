import { EN } from "../../../shared/i18n/en";
import { FR, type TextKey } from "../../../shared/i18n/fr";
import type { ThemeSample, ThemeStep } from "../challenges/theme-rules";
import { CROSSES } from "./fair-catalog";
import {
  CARPET,
  CarpetRules,
  STARTS,
  StartRules,
  TreasureRules,
} from "./fair-rules";

const DT = 1 / 60;
const sample = (more: Partial<ThemeSample> = {}): ThemeSample => ({
  x: 0,
  y: 0,
  h: 16,
  speed: 0,
  airborne: false,
  vz: 0,
  wallHits: 0,
  ...more,
});
const known = (key: string) => {
  expect(FR[key as TextKey], key).toBeTruthy();
  expect(EN[key as TextKey], key).toBeTruthy();
};

/** Les Feux joués : l'accélérateur tenu les `held` dernières secondes avant le GO */
function starts(held: number): { last: ThemeStep; rules: StartRules } {
  const rules = new StartRules();
  let left = 0;
  let last: ThemeStep = {};
  for (let k = 0; k < 60 * 40 && !last.done; k++) {
    left = rules.state.lights ? left + DT : 0;
    last = rules.step(sample({ throttle: left > 3 - held }), k * DT, DT);
    known(rules.state.line.key);
  }
  return { last, rules };
}

describe("fair-rules : les Feux de Rustine", () => {
  it("donne trois départs, puis finit", () => {
    const { last, rules } = starts(0);
    expect(rules.results).toEqual(["normal", "normal", "normal"]);
    expect(last.done).toMatchObject({ value: 30, learned: false });
    expect(rules.results.length).toBe(STARTS);
  });

  it("a un moment juste : trouvé, le turbo ; bien trop long, le moteur cale", () => {
    const all = Array.from({ length: 100 }, (_, k) => starts(k * 0.03));
    const best = Math.max(...all.map(({ last }) => last.done!.value!));
    expect(best).toBe(300);
    const turbo = all.find(({ rules }) => rules.results[0] === "turbo")!;
    expect(turbo.last.done!.learned).toBe(true);
    expect(all.some(({ rules }) => rules.results[0] === "good")).toBe(true);
    expect(all.at(-1)!.rules.results[0]).toBe("stall");
  });

  it("retient le kart jusqu'au GO, le lâche, puis le ramène", () => {
    const rules = new StartRules();
    expect(rules.state.hold).toBe(true);
    let again = 0;
    let given = false;
    for (let k = 0; k < 60 * 8; k++) {
      const step = rules.step(sample(), k * DT, DT);
      if (step.start) {
        given = true;
        expect(rules.state.hold).toBe(false);
      }
      again += step.again ? 1 : 0;
    }
    expect(given).toBe(true);
    expect(again).toBe(1);
  });
});

describe("fair-rules : le Tapis volant", () => {
  /** Le kart suit le tracé à `speed` px/s, décalé de `side` */
  function ride(speed: number, side = 0) {
    const rules = new CarpetRules();
    const { path } = rules;
    let at = 0;
    let done: ThemeStep["done"];
    let widest = 0;
    let drafts = 0;
    for (let k = 0; k < 60 * 130 && !done; k++) {
      at = Math.min(path.length, at + speed * DT);
      const pose = path.at(at);
      const a = (pose.rotation * Math.PI) / 180;
      const step = rules.step(
        sample({
          x: pose.x + Math.cos(a) * side,
          y: pose.y - Math.sin(a) * side,
          speed: speed / 60,
          angle: a,
        }),
        k * DT,
        DT
      );
      known(rules.state.line.key);
      drafts += step.drafted ? 1 : 0;
      done = step.done;
      if (k > 300 && at < path.length - 200) {
        widest = Math.max(widest, Math.abs(rules.hare - at));
      }
    }
    return { rules, done, widest, drafts };
  }

  it("laisse un kart qui suit prendre l'aspiration, à toute allure", () => {
    for (const speed of [105, 130, 158, 200]) {
      const { done, widest, drafts, rules } = ride(speed);
      expect(widest, `${speed}`).toBeLessThan(110);
      expect(drafts, `${speed}`).toBeGreaterThan(1);
      expect(rules.drafts).toBe(drafts);
      expect(done!.value).toBeGreaterThanOrEqual(drafts * CARPET.draft);
    }
  });

  it("compte une planche à chaque passage, et tamponne avec les deux gestes", () => {
    const { rules, done } = ride(150, 12);
    const other = ride(150, -12);
    expect(rules.pads + other.rules.pads).toBeGreaterThan(0);
    for (const one of [ride(150), { rules, done }, other]) {
      expect(one.done!.learned).toBe(
        one.rules.pads > 0 && one.rules.drafts > 0
      );
    }
  });

  it("s'arrête au bout de son temps, sans bouger", () => {
    const { done } = ride(0);
    expect(done).toMatchObject({ value: 0, learned: false });
  });
});

describe("fair-rules : la Chasse au trésor", () => {
  it("compte chaque croix une fois, dans n'importe quel ordre", () => {
    const rules = new TreasureRules();
    expect(rules.step(sample(), 1)).toEqual({});
    const [a, b, c] = CROSSES;
    const at = ([x, y]: readonly [number, number]) => sample({ x: x + 9, y });
    expect(rules.step(at(c), 10).gain).toBeTruthy();
    known(rules.state.line.key);
    expect(rules.step(at(c), 11)).toEqual({});
    expect(rules.step(at(a), 20).gain).toBeTruthy();
    known(rules.state.line.key);
    const { done } = rules.step(at(b), 42.26);
    expect(done).toMatchObject({ value: 42.3, learned: true });
    known(done!.detail[0]!.key);
  });
});
