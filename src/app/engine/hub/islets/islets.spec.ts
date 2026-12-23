import {
  ATOLL,
  GALLEON,
  ISLETS,
  IsletGround,
  LIGHTHOUSE,
  TURTLE,
  capHeight,
  fromIslet,
  islet,
  lighthouseDecks,
  rampPoint,
  secretAt,
  toIslet,
} from "./islets";
import { PlatformSet, PLATFORM_STEP } from "../hub-platforms";

const SEA = -1;
const ground = () => new IsletGround(() => SEA);
const at = (
  id: (typeof ISLETS)[number]["id"],
  u: number,
  v: number,
  level: number,
  on = ground()
) => {
  const [x, y] = fromIslet(islet(id), u, v);
  return on.at(x, y, level);
};

/** Un chemin roulé pas à pas : pas de mur, jamais une marche raide */
function drive(
  id: (typeof ISLETS)[number]["id"],
  path: [number, number][],
  steep = 0.5
) {
  const on = ground();
  let h = SEA;
  let top = h;
  for (let k = 1; k < path.length; k++) {
    const [u0, v0] = path[k - 1];
    const [u1, v1] = path[k];
    const steps = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 2);
    for (let i = 1; i <= steps; i++) {
      const spot = at(
        id,
        u0 + ((u1 - u0) * i) / steps,
        v0 + ((v1 - v0) * i) / steps,
        h,
        on
      );
      expect(spot?.wall ?? false).toBe(false);
      const next = spot?.h ?? SEA;
      expect(next - h).toBeLessThan(2 * steep + 0.6);
      h = next;
      top = Math.max(top, h);
    }
  }
  return { h, top };
}

describe("les îlots secrets", () => {
  it("un repère qui revient, et rien hors de leur portée", () => {
    for (const one of ISLETS) {
      const [x, y] = fromIslet(one, 40, -25);
      const [u, v] = toIslet(one, x, y);
      expect(u).toBeCloseTo(40);
      expect(v).toBeCloseTo(-25);
      expect(ground().at(one.x + one.reach + 1, one.y, 0)).toBeNull();
      // (la portée couvre tout l'îlot : la mer tout autour)
      for (let a = 0; a < 360; a += 5) {
        const edge = at(
          one.id,
          Math.cos(a) * (one.reach - 2),
          Math.sin(a) * (one.reach - 2),
          0
        );
        expect(edge).toBeNull();
      }
    }
  });

  it("la tortue : on monte sur son dos de tous côtés, il respire", () => {
    for (let a = 0.6; a < 5.7; a += 0.5) {
      const { h } = drive("tortue", [
        [Math.cos(a) * 200, Math.sin(a) * 170],
        [0, -20],
      ]);
      expect(h).toBeGreaterThan(TURTLE.top - 4);
    }
    const on = ground();
    const rest = at("tortue", 0, 0, 30, on)!.h;
    on.time = TURTLE.breathTime / 4;
    expect(at("tortue", 0, 0, 30, on)!.h - rest).toBeCloseTo(TURTLE.breath);
    expect(at("tortue", TURTLE.head.u, 0, 0)?.wall).toBe(true);
  });

  it("le galion : par la proue, dans la cale, dehors par la brèche ou la dunette", () => {
    const out = drive("galion", [
      [-190, 14],
      [30, 14],
      [45, 90],
    ]);
    expect(out.h).toBe(SEA);
    const up = drive("galion", [
      [-190, -16],
      [160, -16],
    ]);
    expect(up.h).toBeCloseTo(GALLEON.poop);
    // (jusqu'au coffre, qui s'ouvre avant de le toucher)
    const { u, v } = GALLEON.chest;
    const by = u - GALLEON.chest.r - 8;
    // (de la rampe, au-dessus de la cache, il reste fermé)
    const [rx, ry] = fromIslet(islet("galion"), u, 0);
    expect(secretAt(rx, ry, 18, 1)).toBeNull();
    drive("galion", [
      [-190, 24],
      [40, 24],
      [by, v],
    ]);
    const [x, y] = fromIslet(islet("galion"), by, v);
    expect(secretAt(x, y, GALLEON.hold, 1)).toBe("coffre");
    // (sa coque arrête)
    expect(at("galion", 0, -57, 0)?.wall).toBe(true);
  });

  it("le phare : la rampe monte du rocher à la lampe sans marche ni plafond bas", () => {
    const { decks, platforms } = lighthouseDecks();
    const set = new PlatformSet(platforms, decks);
    let h: number = LIGHTHOUSE.ground;
    for (let k = 2; k <= 600; k++) {
      const [u, v] = rampPoint(k / 600);
      const [x, y] = fromIslet(islet("phare"), u, v);
      const floor = set.floor(x, y, h);
      expect(floor).not.toBeNull();
      expect(floor!.rim).toBe(false);
      expect(Math.abs(floor!.h - h)).toBeLessThan(1);
      h = floor!.h;
      expect(set.over(x, y, h) - h).toBeGreaterThan(PLATFORM_STEP * 3);
    }
    expect(h).toBeCloseTo(LIGHTHOUSE.gallery, 0);
    const one = islet("phare");
    expect(secretAt(one.x + 8, one.y, h, 1)).toBe("lumiere");
    expect(secretAt(one.x + 8, one.y, 14, 1)).toBeNull();
    drive("phare", [
      [180, -150],
      [0, -LIGHTHOUSE.ramp.r - 8],
    ]);
  });

  it("l'atoll : deux passes à flot, et des champignons à portée l'un de l'autre", () => {
    for (const gap of ATOLL.gaps) {
      for (let r = 60; r < 260; r += 4) {
        expect(
          at("atoll", Math.cos(gap) * r, Math.sin(gap) * r, SEA)
        ).toBeNull();
      }
    }
    const [a, , , middle] = ATOLL.caps;
    // (du sable sur le chapeau : pas de marche)
    const away = Math.hypot(a.u, a.v);
    drive("atoll", [
      [(a.u / away) * 250, (a.v / away) * 250],
      [a.u, a.v],
    ]);
    // (d'un bond vers le milieu, à fond : il retombe sur le grand)
    const one = islet("atoll");
    const gravity = 0.022;
    for (const speed of [0.9, 1.24, 1.75]) {
      const [x, y] = fromIslet(one, a.u, a.v);
      let h = capHeight(a, 0);
      let vz = ground().launchAt(x, y, h, speed);
      let d = away;
      while (vz > 0 || h > middle.top) {
        vz -= gravity;
        h += vz;
        d -= speed;
      }
      expect(Math.abs(d)).toBeLessThan(middle.r / 2);
    }
    expect(ground().launchAt(one.x, one.y, middle.top)).toBe(middle.launch);
    expect(ground().launchAt(one.x, one.y, 0)).toBe(0);
    expect(secretAt(one.x + 5, one.y, middle.top, 1)).toBe("rebond");
  });
});
