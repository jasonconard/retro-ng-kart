import type { Racer } from "../models/racer";
import {
  FIGURE_FROM,
  FIGURE_STEPS,
  StickRing,
  airLeft,
  figureTime,
  figureTurn,
  landFigure,
  roomForFigure,
  startFigure,
  stepFigure,
} from "./figure";

const kart = (more: Partial<Racer> = {}) =>
  ({
    airborne: true,
    airTicks: 20,
    fallStart: -1,
    figure: 0,
    figures: 0,
    figureRow: 0,
    figureRest: 0,
    figureSide: 1,
    glideVz: null,
    vz: 0,
    h: 0,
    ...more,
  }) as Racer;

/** Un tour du stick en tant de pas, tant de degrés */
function ring(steps: number, degrees: number, push = 1): number[] {
  const seen = new StickRing();
  const said: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const a = ((degrees * k) / steps) * (Math.PI / 180);
    said.push(seen.tick(Math.cos(a) * push, Math.sin(a) * push));
  }
  return said.filter((one) => one !== 0);
}

describe("le rond du stick", () => {
  it("un tour d'un côté, un de l'autre", () => {
    expect(ring(24, 340)).toEqual([1]);
    expect(ring(24, -340)).toEqual([-1]);
    expect(ring(40, 720)).toEqual([1, 1]);
  });

  it("ni un demi-tour, ni un stick à peine poussé, ni un aller-retour", () => {
    expect(ring(20, 200)).toEqual([]);
    expect(ring(24, 340, 0.3)).toEqual([]);
    const seen = new StickRing();
    for (let k = 0; k < 40; k++) {
      expect(seen.tick(k % 8 < 4 ? 1 : -1, 0.05)).toBe(0);
    }
  });
});

describe("les figures", () => {
  it("jamais au sol, ni sur une simple bosse, ni deux à la fois", () => {
    expect(startFigure(kart({ airborne: false }), 1)).toBe(false);
    expect(startFigure(kart({ airTicks: FIGURE_FROM - 1 }), 1)).toBe(false);
    const racer = kart();
    expect(startFigure(racer, 1)).toBe(true);
    expect(startFigure(racer, 1)).toBe(false);
  });

  it("finie avant le sol : elle compte, et la suivante allonge le turbo", () => {
    const racer = kart();
    for (let n = 0; n < 2; n++) {
      startFigure(racer, -1);
      expect(racer.figureRoll).toBe(false);
      for (let k = 0; k < FIGURE_STEPS; k++) {
        stepFigure(racer);
      }
    }
    expect(racer.figures).toBe(2);
    expect(landFigure(racer)).toEqual({ won: 2, missed: false });
    expect(landFigure(racer)).toEqual({ won: 0, missed: false });
    expect(figureTime(2)).toBeGreaterThan(figureTime(1));
  });

  it("posé au milieu : ratée ; presque finie : elle compte", () => {
    const racer = kart();
    startFigure(racer, 1);
    for (let k = 0; k < FIGURE_STEPS / 2; k++) {
      stepFigure(racer);
    }
    expect(Math.abs(figureTurn(racer) - 180)).toBeLessThan(25);
    expect(landFigure(racer)).toEqual({ won: 0, missed: true });
    expect(racer.figures).toBe(0);
    racer.figure = 0.93;
    expect(landFigure(racer).won).toBe(1);
  });

  it("sous la voile ou en vol : un tonneau", () => {
    const racer = kart({ glideVz: -0.2 });
    startFigure(racer, 1);
    expect(racer.figureRoll).toBe(true);
  });

  it("un adversaire n'en tente que s'il a le temps de la finir", () => {
    expect(airLeft(0, 11)).toBeCloseTo(31.6, 0);
    expect(roomForFigure(kart({ h: 3 }), 0)).toBe(false);
    expect(roomForFigure(kart({ h: 12, vz: 0.6 }), 0)).toBe(true);
  });
});
