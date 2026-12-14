import { Vector3 } from "three";
import { CARNET_PLACES } from "./carnet/carnet-catalog";
import { mirrorAngle, mirrorView } from "./hub-mirror";
import { PLACE_RISE, PLACE_VIEWS, placeFocus } from "./hub-place-view";
import type { IslandSite } from "./island";
import type { IslandTunnel } from "./hub-tunnels";

const spot = (id: string, point = 0) => {
  const place = CARNET_PLACES.find((p) => p.id === id)!;
  const { x, y } = place.points[point];
  return { id, point, x, y, radius: place.radius };
};

const site = (id: string, x: number, y: number, h: number): IslandSite => ({
  id,
  name: id,
  kind: "place",
  x,
  y,
  h,
});

/** The mine's trunk (Gorge rouage, gorge_mine.py): its mouth at a, shut at b */
const TRUNK: IslandTunnel = {
  a: [19_676, 17_242, 102],
  b: [20_090, 17_242, 102],
  half: 26,
  width: 40,
  open: true,
  roof: 40,
  shut: [false, true],
};

describe("Rétroviseur des lieux découverts", () => {
  it("tunes only the notebook's places", () => {
    const ids = new Set(CARNET_PLACES.map((p) => p.id));
    for (const id of Object.keys(PLACE_VIEWS)) {
      expect(ids.has(id)).toBe(true);
    }
  });

  it("aims at the place's point, over its ground, framed by its size", () => {
    const small = placeFocus(spot("belvedere-lacets"), [], [], () => 270);
    const large = placeFocus(spot("canyon-rouge"), [], [], () => 50);
    expect(small.x).toBe(20_850);
    expect(small.y).toBe(-17_408);
    expect(small.z).toBeGreaterThan(270);
    expect(small.rise).toBe(PLACE_RISE);
    expect(small.sight).toBe(true);
    expect(large.radius).toBeGreaterThan(small.radius);
  });

  it("reads a site's height at its point (a deck up a tower), a tuned aim", () => {
    const sites = [site("rooftop-arena", 4777, 10_400, 575)];
    const street = placeFocus(spot("toit-neon", 1), sites, [], () => 10);
    expect(street.x).toBe(4777);
    expect(street.z).toBeGreaterThan(575);
  });

  it("looks from inside a tunnel at its mouth (the mine), never at a shut end", () => {
    const mine = placeFocus(spot("veine-rousse"), [], [TRUNK], () => 0);
    expect(mine.eye).toBeTruthy();
    // (in the trunk, past its mouth, its aim further in, both over its floor)
    expect(mine.eye!.x).toBeGreaterThan(TRUNK.a[0]);
    expect(mine.x).toBeGreaterThan(mine.eye!.x);
    expect(mine.eye!.z).toBeGreaterThan(102);
    expect(mine.eye!.z).toBeLessThan(102 + 40);
    const shut = { ...TRUNK, shut: [true, true] as [boolean, boolean] };
    expect(placeFocus(spot("veine-rousse"), [], [shut], () => 0).eye).toBe(
      undefined
    );
  });

  it("keeps a place in sight over a ridge between, from its clearest side", () => {
    const focus = placeFocus(spot("village"), [], [], () => 0);
    const position = new Vector3();
    const target = new Vector3();
    const flat = mirrorView(focus, 0, () => 0, position, target);
    const lowZ = position.z;
    // (a ridge 200 high east of it, between it and the camera)
    const ridge = (x: number) => (x > focus.x + 60 ? 200 : 0);
    const over = mirrorView(focus, 0, (x) => ridge(x), position, target);
    expect(position.z).toBeGreaterThan(lowZ);
    expect(over).toBeGreaterThan(flat);
    // (its first angle turned away from the ridge: not east of it)
    const angle = mirrorAngle(focus, 0, (x) => ridge(x));
    expect(Math.cos(angle)).toBeLessThan(0.5);
  });

  it("stands still in its tunnel, gliding a little towards its aim", () => {
    const mine = placeFocus(spot("veine-rousse"), [], [TRUNK], () => 0);
    const position = new Vector3();
    const target = new Vector3();
    mirrorView(mine, 0, () => 999, position, target, 0);
    expect(position.x).toBeCloseTo(mine.eye!.x);
    expect(position.z).toBeCloseTo(mine.eye!.z);
    const start = position.x;
    mirrorView(mine, 2, () => 999, position, target, 1);
    expect(position.x).toBeGreaterThan(start);
    expect(position.x).toBeLessThan(target.x);
  });
});
