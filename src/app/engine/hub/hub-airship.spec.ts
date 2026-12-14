import { PerspectiveCamera, Vector3 } from "three";
import {
  AIRSHIP_BIT,
  AIRSHIP_SEEN_REACH,
  AIRSHIP_SPECIES,
  HubAirship,
  airshipAt,
  isAirship,
} from "./hub-airship";
import { FaunaTracker } from "./hub-fauna-track";
import type { Landmark } from "./hub-landmarks";
import { GORGE_WORKS } from "./hub-props";
import { HUB_TIME } from "./hub-wind";
import { CARNET_SPECIES } from "./carnet/carnet-catalog";

/** The airship's landmark (as landmarks.json's: its foot, 150 % of the props' 1.5) */
const FOOT: Landmark = {
  type: 1,
  x: 19_784,
  y: 17_656,
  scale: 2.25,
  rotation: 0,
  hue: AIRSHIP_BIT,
  z: 100,
  biome: 0,
};
const flat: (x: number, y: number) => number = () => 100;

/** A camera at (x, y, z) (world) looking at `at` */
function cameraAt(x: number, y: number, z: number, at: Vector3) {
  const camera = new PerspectiveCamera(60, 16 / 9, 1, 8000);
  camera.up.set(0, 0, 1);
  camera.position.set(x, y, z);
  camera.lookAt(at);
  camera.updateMatrixWorld();
  return camera;
}

describe("hub: Gorge rouage's airship in the notebook", () => {
  const time = (t: number) => (HUB_TIME.uHubTime.value = t);
  afterEach(() => time(0));

  it("is the gorge's works' airship piece only", () => {
    expect(AIRSHIP_BIT).toBe(GORGE_WORKS.bits.airship);
    expect(isAirship("gorgeworks", AIRSHIP_BIT)).toBe(true);
    expect(isAirship("gorgeworks", GORGE_WORKS.bits.tower)).toBe(false);
    expect(isAirship("bat", AIRSHIP_BIT)).toBe(false);
    expect(HubAirship.find([FOOT], ["rock", "gorgeworks"])).not.toBeNull();
    expect(
      HubAirship.find([{ ...FOOT, hue: 1 }], ["rock", "gorgeworks"])
    ).toBeNull();
  });

  it("goes round its loop as its shader moves it (worksMaterial)", () => {
    const { a, b, z, period } = GORGE_WORKS.airship;
    const out = new Vector3();
    expect(airshipAt(0, out).toArray()).toEqual([a, 0, z]);
    airshipAt(period / 4, out);
    expect(out.x).toBeCloseTo(0, 6);
    expect(out.y).toBeCloseTo(b, 6);
    airshipAt(period, out);
    expect(out.x).toBeCloseTo(a, 6);
    // (in the world: its foot, its scale, world y = -map y, over its ground)
    const ship = HubAirship.find([FOOT], ["rock", "gorgeworks"])!;
    time(period / 4);
    ship.where(100, out);
    expect(out.x).toBeCloseTo(FOOT.x, 3);
    expect(out.y).toBeCloseTo(-FOOT.y + b * FOOT.scale, 3);
    expect(out.z).toBeCloseTo(99.5 + z * FOOT.scale, 3);
  });

  it("is found when the kart's camera sees it a moment, near enough, nothing between", () => {
    const ship = HubAirship.find([FOOT], ["rock", "gorgeworks"])!;
    time(0);
    const at = ship.where(100, new Vector3());
    // (from the gorge, 700 px south of it, looking up at it)
    const camera = cameraAt(at.x, at.y - 700, 140, at);
    expect(ship.sighting(camera, flat, false)).toBeNull();
    const seen = ship.sighting(camera, flat, false);
    expect(seen?.species).toBe(AIRSHIP_SPECIES);
    expect(seen?.at?.prop).toBe("gorgeworks");
    expect(seen?.at?.hue).toBe(AIRSHIP_BIT);
    expect(CARNET_SPECIES.find((s) => s.id === AIRSHIP_SPECIES)).toEqual(
      expect.objectContaining({ group: "gorge", curiosity: true })
    );
  });

  it("is not found looking away, too far, behind a cliff or from a tunnel", () => {
    const ship = HubAirship.find([FOOT], ["rock", "gorgeworks"])!;
    time(0);
    const at = ship.where(100, new Vector3());
    const twice = (
      camera: PerspectiveCamera,
      ground = flat,
      hidden = false
    ) => {
      ship.sighting(camera, ground, hidden);
      return ship.sighting(camera, ground, hidden);
    };
    const away = at.clone().add(new Vector3(0, -2000, 0));
    expect(twice(cameraAt(at.x, at.y - 700, 140, away))).toBeNull();
    const far = AIRSHIP_SEEN_REACH + 200;
    expect(twice(cameraAt(at.x, at.y - far, 140, at))).toBeNull();
    // (a cliff 300 px high halfway)
    const cliff = (_x: number, y: number) =>
      Math.abs(-y - (at.y - 350)) < 40 ? 400 : 100;
    expect(twice(cameraAt(at.x, at.y - 700, 140, at), cliff)).toBeNull();
    expect(twice(cameraAt(at.x, at.y - 700, 140, at), flat, true)).toBeNull();
  });

  it("is followed by the discovery's mirror round its loop", () => {
    const ship = HubAirship.find([FOOT], ["rock", "gorgeworks"])!;
    const tracker = new FaunaTracker();
    tracker.watch(ship.spot, 99.5, 0.3);
    const expected = new Vector3();
    for (const t of [0, 37, 120, 233]) {
      time(t);
      tracker.update(0, 0, FOOT.x, -FOOT.y, 0);
      ship.where(100, expected);
      expect(tracker.focus.x).toBeCloseTo(expected.x, 3);
      expect(tracker.focus.y).toBeCloseTo(expected.y, 3);
      expect(tracker.focus.z).toBeCloseTo(expected.z, 3);
      expect(tracker.focus.radius).toBeCloseTo(ship.radius, 6);
    }
  });
});
