import { GRAVITY } from "../../models/racer";
import type { IslandProp } from "../island";
import { BOUNCY_CAPS, capLaunch, capTop } from "./cap-bounce";

const giant = BOUNCY_CAPS["glowgiant"];
const prop = (more: Partial<IslandProp> = {}): IslandProp => ({
  type: 0,
  x: 1000,
  y: 500,
  scale: 1.5,
  rotation: 0,
  ...more,
});

/** Un kart lâché de `from` px au-dessus du sol, à `out` px du milieu du chapeau */
function drop(from: number, out: number, ticks = 900) {
  const at = prop();
  const x = at.x + giant.lean * at.scale + out;
  const kart = { h: from, prevH: from, airborne: true, vz: 0 };
  let bounces = 0;
  let most = 0;
  let last = 0;
  for (let k = 0; k < ticks && kart.airborne; k++) {
    const fell = kart.vz;
    kart.prevH = kart.h;
    kart.vz -= GRAVITY;
    kart.h += kart.vz;
    if (kart.h <= 0) {
      kart.h = 0;
      kart.airborne = false;
    }
    const top = capTop(giant, at, x, at.y);
    const launch = capLaunch(giant, kart, top, fell);
    if (launch > 0) {
      bounces++;
      kart.h = top;
      kart.vz = last = launch;
      kart.airborne = true;
    }
    if (bounces > 0) {
      most = Math.max(most, kart.h);
    }
  }
  return { bounces, most, last, landed: !kart.airborne };
}

describe("les chapeaux qui font rebondir", () => {
  it("renvoient en l'air un kart tombé dessus, plus haut s'il vient de haut", () => {
    const near = drop(100, 10);
    const far = drop(400, 10);
    expect(near.bounces).toBeGreaterThan(1);
    expect(far.most).toBeGreaterThan(near.most);
    // (jamais aussi haut que d'où il vient, une fois passée la petite relance)
    expect(far.most).toBeLessThan(200);
  });

  it("laissent passer à côté du chapeau, et dessous", () => {
    expect(drop(300, 40).bounces).toBe(0);
    expect(drop(300, 40).landed).toBe(true);
    // (un saut sous le chapeau : il monte puis redescend, jamais au-dessus)
    expect(drop(40, 10).bounces).toBe(0);
    const top = capTop(giant, prop(), 1006, 500);
    const rising = { h: top + 1, prevH: top - 1, airborne: true };
    expect(capLaunch(giant, rising, top, 1)).toBe(0);
  });

  it("ne laissent jamais le kart posé sur le bout du tronc", () => {
    const top = capTop(giant, prop(), 1000, 500);
    const kart = { h: top + 1, prevH: top + 3, airborne: false };
    expect(capLaunch(giant, kart, top, -2)).toBeGreaterThan(1);
  });

  it("suivent le penché du champignon, tourné comme son dessin", () => {
    // (un quart de tour : vers le nord du monde, le haut de la carte)
    const turned = prop({ rotation: Math.PI / 2 });
    const edge = (giant.cap + giant.lean) * 1.5 - 1;
    expect(capTop(giant, turned, 1000, 500 - edge)).not.toBeNaN();
    expect(capTop(giant, turned, 1000, 500 + edge)).toBeNaN();
  });
});
