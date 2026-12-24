import type { Racer } from "../../models/racer";
import {
  GLIDE_FALL,
  GLIDE_PACE,
  Glider,
  HOLD_FREE,
  HOLD_PUSH,
  LIFT_FOOT,
  LIFT_HOLD,
  LIFT_SOFT,
  Updraft,
  draftAt,
  glideLevel,
  glideRoll,
  liftOf,
  skyIsletSurfaces,
} from "./glider";
import { SKY_ISLETS, UPDRAFTS } from "./glide-places";
import { aloftModel } from "../aloft/aloft-models";

const GRAVITY = 0.022;
const PACE = 1.4;
const DRAFT: Updraft = { id: "a", x: 0, y: 0, radius: 60, base: 0, top: 200 };

const kart = (o: Partial<Racer> = {}) =>
  ({
    x: 500,
    y: 0,
    h: 100,
    vz: 0,
    airborne: true,
    airTicks: 30,
    glideVz: null,
    wallHits: 0,
    fallStart: -1,
    ...o,
  }) as Racer;

/** Un tick du jeu : la voile, puis la hauteur (RacerService.updateHeight) */
function tick(
  glider: Glider,
  racer: Racer,
  held = true,
  o: { ground?: number; may?: boolean; dive?: boolean; turn?: number } = {}
) {
  const ground = o.ground ?? 0;
  const event = glider.tick(racer, {
    held,
    dive: o.dive ?? false,
    may: o.may ?? true,
    ground,
    turn: o.turn ?? 0,
  });
  if (racer.airborne) {
    racer.airTicks++;
    racer.vz = racer.glideVz ?? racer.vz - GRAVITY;
    racer.h += racer.vz;
    if (racer.h <= ground) {
      racer.h = ground;
      racer.airborne = false;
    }
  }
  return event;
}

describe("le planeur", () => {
  it("s'ouvre en l'air, la touche gardée, et descend doucement", () => {
    const glider = new Glider([]);
    const racer = kart();
    expect(tick(glider, racer)).toBe("opened");
    for (let k = 0; k < 200; k++) {
      tick(glider, racer);
    }
    expect(racer.vz).toBeCloseTo(-GLIDE_FALL, 2);
    expect(racer.h).toBeGreaterThan(55);
  });

  it("ne s'ouvre ni sans la capacité, ni sur un petit saut, ni au ras du sol", () => {
    for (const [racer, may] of [
      [kart(), false],
      [kart({ airTicks: 3 }), true],
      [kart({ h: 5 }), true],
      [kart({ vz: 0.5 }), true],
      [kart({ airborne: false }), true],
      [kart({ fallStart: 10 }), true],
    ] as const) {
      expect(tick(new Glider([]), racer, true, { may })).toBeNull();
      expect(racer.glideVz).toBeNull();
    }
  });

  it("se referme en lâchant la touche, se rouvre en la gardant", () => {
    const glider = new Glider([]);
    const racer = kart();
    tick(glider, racer);
    expect(tick(glider, racer, false)).toBe("closed");
    const before = racer.vz;
    tick(glider, racer, false);
    expect(racer.vz).toBeCloseTo(before - GRAVITY);
    expect(tick(glider, racer)).toBe("opened");
  });

  it("une paroi la referme jusqu'à ce que la touche soit relâchée", () => {
    const glider = new Glider([]);
    const racer = kart();
    tick(glider, racer);
    racer.wallHits++;
    expect(tick(glider, racer)).toBe("closed");
    expect(tick(glider, racer)).toBeNull();
    tick(glider, racer, false);
    expect(tick(glider, racer)).toBe("opened");
  });

  it("se pose, et redevient un kart comme les autres", () => {
    const glider = new Glider([]);
    const racer = kart({ h: 12 });
    let landed = 0;
    for (let k = 0; k < 200 && racer.airborne; k++) {
      tick(glider, racer);
      landed = k;
    }
    expect(racer.airborne).toBe(false);
    expect(landed).toBeLessThan(150);
    expect(tick(glider, racer)).toBe("closed");
    expect(racer.glideVz).toBeNull();
  });

  it("le frein pique vers le sol", () => {
    const [soft, dive] = [kart(), kart()];
    const [a, b] = [new Glider([]), new Glider([])];
    for (let k = 0; k < 100; k++) {
      tick(a, soft);
      tick(b, dive, true, { dive: true });
    }
    expect(dive.h).toBeLessThan(soft.h - 20);
  });

  it("un courant d'air le monte jusqu'à son sommet, et l'y tient", () => {
    const glider = new Glider([DRAFT]);
    const racer = kart({ x: 10, h: 60 });
    tick(glider, racer);
    for (let k = 0; k < 900; k++) {
      tick(glider, racer);
    }
    expect(racer.h).toBeGreaterThan(DRAFT.top - 8);
    expect(racer.h).toBeLessThan(DRAFT.top + 8);
    expect(liftOf(DRAFT, DRAFT.top)).toBe(0);
    expect(draftAt([DRAFT], 100, 0, 50)).toBeNull();
    expect(draftAt([DRAFT], 0, 0, DRAFT.top + LIFT_SOFT)).toBeNull();
  });

  it("au pied d'un courant, garder la touche fait décoller ; un saut non", () => {
    const glider = new Glider([DRAFT]);
    const racer = kart({ x: 0, h: 0, airborne: false });
    for (let k = 0; k < LIFT_HOLD - 1; k++) {
      expect(tick(glider, racer)).toBeNull();
    }
    expect(tick(glider, racer)).toBe("opened");
    for (let k = 0; k < 300; k++) {
      tick(glider, racer);
    }
    expect(racer.h).toBeGreaterThan(80);
  });

  /** Pris au pied, tout droit vers l'est à `speed` ; `turn` : le volant, à partir de `from` */
  function drift(
    o: { speed?: number; h?: number; turn?: number; dive?: boolean } = {},
    ticks = 300
  ) {
    const glider = new Glider([DRAFT]);
    const racer = kart({ x: 0, h: o.h ?? 5, rotation: 90, angle: Math.PI / 2 });
    const speed = o.speed ?? PACE * GLIDE_PACE;
    racer.speed = speed;
    let far = 0;
    let out = -1;
    for (let k = 0; k < ticks && out < 0; k++) {
      racer.x += Math.sin(racer.angle) * speed;
      racer.y += Math.cos(racer.angle) * speed;
      // (près du bord, il braque vers la sortie : il lui tourne un peu le dos d'abord)
      if (o.turn && k > 80) {
        const nose = k < 110 ? 90 - 60 * o.turn : racer.rotation + 1.7 * o.turn;
        racer.rotation = nose;
        racer.angle = (nose * Math.PI) / 180;
      }
      tick(glider, racer, true, {
        turn: k >= 110 ? (o.turn ?? 0) : 0,
        dive: (o.dive ?? false) && k > 100,
      });
      racer.x += glider.pull.x;
      racer.y += glider.pull.y;
      far = Math.max(far, Math.hypot(racer.x, racer.y));
      out = far > DRAFT.radius ? k : -1;
    }
    return { racer, far, out };
  }

  it("pris à son pied, un courant retient qui file tout droit, jusqu'en haut", () => {
    for (const speed of [0.6, PACE * GLIDE_PACE, PACE, 2.6]) {
      const { racer, far, out } = drift({ speed }, 280);
      expect(out).toBe(-1);
      expect(far).toBeLessThan(DRAFT.radius * 0.95);
      expect(racer.h).toBeGreaterThan(DRAFT.top * 0.7);
    }
    // (près de son sommet, il le lâche : on repart droit devant)
    const { racer, out } = drift({}, 900);
    expect(out).toBeGreaterThan(200);
    expect(racer.h).toBeGreaterThan(DRAFT.top - HOLD_FREE - 20);
  });

  it("n'empêche pas de sortir : braquer dehors, piquer, ou n'y faire que passer", () => {
    for (const turn of [1, -1]) {
      const { out } = drift({ turn });
      expect(out).toBeGreaterThan(110 + HOLD_PUSH);
      expect(out).toBeLessThan(200);
    }
    expect(drift({ dive: true }).out).toBeLessThan(150);
    // (entré à mi-hauteur : il le traverse comme avant)
    expect(drift({ h: 100 }).out).toBeLessThan(80);
  });

  it("ne pousse jamais vers le milieu : seulement ce qui l'emporte dehors", () => {
    const glider = new Glider([DRAFT]);
    const racer = kart({ x: 50, h: 5, rotation: 270, angle: -Math.PI / 2 });
    racer.speed = 1;
    tick(glider, racer);
    expect(glider.pull).toEqual({ x: 0, y: 0 });
    racer.angle = Math.PI / 2;
    tick(glider, racer);
    expect(glider.pull.x).toBeLessThan(-0.9);
    expect(glider.pull.x).toBeGreaterThanOrEqual(-1);
  });

  it("la touche qui a servi à lâcher la paroi n'ouvre pas la voile", () => {
    const glider = new Glider([]);
    const racer = kart();
    glider.spend();
    expect(tick(glider, racer)).toBeNull();
    tick(glider, racer, false);
    expect(tick(glider, racer)).toBe("opened");
  });

  it("la même allure dans toutes les cylindrées", () => {
    const max = 200;
    for (const cc of [180, 150, 130, 80]) {
      const slow = glideLevel(0, max, cc) / cc;
      expect(slow).toBeCloseTo((max * GLIDE_PACE) / 150);
      let level = max;
      for (let k = 0; k < 120; k++) {
        level = glideLevel(level, max, cc);
      }
      expect(level / cc).toBeCloseTo(Math.min(max / cc, max / 150));
    }
  });

  it("les lieux : chaque courant part du sol, chaque île s'atteint d'un courant", () => {
    expect(
      new Set([...UPDRAFTS, ...SKY_ISLETS].map((one) => one.id)).size
    ).toBe(UPDRAFTS.length + SKY_ISLETS.length);
    for (const draft of UPDRAFTS) {
      expect(draft.radius).toBeGreaterThanOrEqual(60);
      expect(draft.top - draft.base).toBeGreaterThan(LIFT_FOOT);
    }
    for (const islet of SKY_ISLETS) {
      const best = Math.max(
        ...UPDRAFTS.map((draft) => {
          const away =
            Math.hypot(draft.x - islet.x, draft.y - islet.y) -
            draft.radius -
            islet.radius;
          // (la hauteur qui reste au-dessus de l'île, plané droit vers elle)
          return (
            draft.top - LIFT_SOFT / 2 - (away / PACE) * GLIDE_FALL - islet.top
          );
        })
      );
      expect(best, islet.id).toBeGreaterThan(15);
    }
  });

  it("le dessus d'une île du ciel est rond et plat, son dessin au même endroit", () => {
    const [islet] = SKY_ISLETS;
    const [surface] = skyIsletSurfaces([islet]);
    const at = (x: number, y: number) =>
      surface.heights[
        Math.round((y - surface.y) / surface.cell) * surface.cols +
          Math.round((x - surface.x) / surface.cell)
      ];
    expect(at(islet.x, islet.y)).toBe(islet.top);
    expect(at(islet.x + islet.radius - 8, islet.y)).toBe(islet.top);
    expect(at(islet.x + islet.radius, islet.y + islet.radius)).toBeNull();
    const model = aloftModel(islet, 0, false);
    model.computeBoundingBox();
    expect(model.boundingBox!.max.x).toBeGreaterThan(islet.radius);
    expect(model.getAttribute("position").count / 3).toBeLessThan(1200);
  });

  it("se penche vers l'intérieur du virage, seulement sous la voile", () => {
    // (positif : son côté gauche monte, hub-kart3d.ts ; `lean` + : à gauche)
    expect(glideRoll(1, 1)).toBeLessThan(0);
    expect(glideRoll(-1, 1)).toBeGreaterThan(0);
    expect(glideRoll(1, 0)).toBeCloseTo(0);
  });
});
