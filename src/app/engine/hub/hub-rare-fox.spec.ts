import { PerspectiveCamera } from "three";
import {
  HubRareFox,
  RARE_FOX_AWAY,
  RARE_FOX_SPECIES,
  RareSpot,
  isRareFox,
  rareFoxHour,
  rareFoxOut,
  rareFoxSpot,
  rareFoxWeather,
} from "./hub-rare-fox";
import type { Island } from "./island";

const SPOTS: RareSpot[] = [
  [6871, 2479, 238],
  [7032, 2500, 72],
  [7034, 2435, 152],
];

/** An island with every region loaded, flat at 100 px, the fox's places laid */
function island(spots = SPOTS): Island {
  return {
    info: {
      region: 128,
      cell: 16,
      rareFauna: [{ species: RARE_FOX_SPECIES, spots }],
    },
    region: () => ({}),
    heightAt: () => 100,
  } as unknown as Island;
}

/** A camera at map (x, y), 20 px up, looking at map (tx, ty) */
function cameraAt(x: number, y: number, tx: number, ty: number) {
  const camera = new PerspectiveCamera(60, 2, 1, 5000);
  camera.up.set(0, 0, 1);
  camera.position.set(x, -y, 120);
  camera.lookAt(tx, -ty, 102);
  camera.updateMatrixWorld();
  return camera;
}

describe("the white fox (rare animal)", () => {
  it("comes out from 21 h to 5 h only", () => {
    expect(rareFoxHour(21)).toBe(true);
    expect(rareFoxHour(23.6)).toBe(true);
    expect(rareFoxHour(0)).toBe(true);
    expect(rareFoxHour(4.9)).toBe(true);
    expect(rareFoxHour(5)).toBe(false);
    expect(rareFoxHour(12)).toBe(false);
    expect(rareFoxHour(20.9)).toBe(false);
  });

  it("comes out in the mist only, at night", () => {
    expect(rareFoxWeather("fog")).toBe(true);
    expect(rareFoxWeather("fairy-mist")).toBe(true);
    expect(rareFoxWeather("starry-night")).toBe(false);
    expect(rareFoxWeather(null)).toBe(false);
    expect(rareFoxOut(23, "fog")).toBe(true);
    expect(rareFoxOut(12, "fog")).toBe(false);
    expect(rareFoxOut(23, "neutral")).toBe(false);
  });

  it("keeps its place all night, another one the next night", () => {
    const night = rareFoxSpot(3, 21);
    expect(rareFoxSpot(3, 23.5)).toBe(night);
    expect(rareFoxSpot(3, 28.9)).toBe(night);
    expect(rareFoxSpot(3, 45)).toBe((night + 1) % 3);
    expect(rareFoxSpot(0, 23)).toBe(-1);
  });

  it("is a prop of its own for the mirror's track", () => {
    expect(isRareFox("rarefox")).toBe(true);
    expect(isRareFox("fox")).toBe(false);
  });

  it("is not there with no place laid", () => {
    expect(HubRareFox.create(island([]))).toBeNull();
  });

  describe("on the island", () => {
    let fox: HubRareFox;
    const hours = 23;
    const spot = SPOTS[rareFoxSpot(SPOTS.length, hours)];
    const camera = cameraAt(spot[0] - 200, spot[1], spot[0], spot[1]);

    beforeEach(() => {
      fox = HubRareFox.create(island())!;
    });

    it("stays hidden by day or without the mist", () => {
      fox.update(0.1, 0, 0, 12, 12, "fog", camera);
      expect(fox.state).toBe("hidden");
      expect(fox.group.visible).toBe(false);
      fox.update(0.1, 0, 0, 23, hours, "neutral", camera);
      expect(fox.state).toBe("hidden");
    });

    it("comes out at night in the mist, at its place tonight, glowing", () => {
      // (le kart assez près pour qu'il soit dessiné)
      const near = [spot[0] - 200, spot[1]] as const;
      fox.update(0.1, ...near, 23, hours, "fog", camera);
      expect(fox.state).toBe("appearing");
      expect(fox.group.visible).toBe(true);
      expect(fox.group.position.x).toBe(spot[0]);
      expect(fox.group.position.y).toBe(-spot[1]);
      expect(fox.group.position.z).toBe(100);
      for (let k = 0; k < 20; k++) {
        fox.update(0.1, ...near, 23, hours, "fog", camera);
      }
      expect(fox.state).toBe("out");
      // (à l'autre bout de l'île : toujours là, mais pas dessiné)
      fox.update(0.1, 0, 0, 23, hours, "fog", camera);
      expect(fox.state).toBe("out");
      expect(fox.group.visible).toBe(false);
    });

    it("is found on screen within 250 px, not further, not off screen", () => {
      fox.update(0.1, 0, 0, 23, hours, "fog", camera);
      const sighting = fox.sighting(camera, spot[0] - 200, spot[1]);
      expect(sighting).toEqual(
        expect.objectContaining({
          species: RARE_FOX_SPECIES,
          key: RARE_FOX_SPECIES,
          at: expect.objectContaining({
            x: spot[0],
            y: spot[1],
            prop: "rarefox",
          }),
        })
      );
      expect(fox.sighting(camera, spot[0] - 300, spot[1])).toBeNull();
      const away = cameraAt(spot[0] - 200, spot[1], spot[0] - 400, spot[1]);
      expect(fox.sighting(away, spot[0] - 200, spot[1])).toBeNull();
    });

    it("fades out in a flash when the kart comes near, back 2 min later", () => {
      fox.update(0.1, 0, 0, 23, hours, "fog", camera);
      fox.update(0.1, spot[0] + 40, spot[1], 23, hours, "fog", camera);
      expect(fox.state).toBe("flash");
      expect(fox.sighting(camera, spot[0] - 200, spot[1])).toBeNull();
      for (let t = 0; t < RARE_FOX_AWAY - 5; t += 0.1) {
        fox.update(0.1, spot[0] - 500, spot[1], 23, hours, "fog", camera);
      }
      expect(fox.state).toBe("hidden");
      for (let t = 0; t < 6; t += 0.1) {
        fox.update(0.1, spot[0] - 500, spot[1], 23, hours, "fog", camera);
      }
      expect(fox.state).not.toBe("hidden");
    });

    it("does not come back if the night or the mist is over", () => {
      fox.update(0.1, 0, 0, 23, hours, "fog", camera);
      fox.update(0.1, spot[0], spot[1], 23, hours, "fog", camera);
      for (let t = 0; t < RARE_FOX_AWAY + 5; t += 0.1) {
        fox.update(0.1, spot[0] - 500, spot[1], 23, hours, "neutral", camera);
      }
      expect(fox.state).toBe("hidden");
    });

    it("fades away at dawn", () => {
      fox.update(0.1, 0, 0, 23, hours, "fog", camera);
      fox.update(0.1, 0, 0, 5.2, hours + 6, "fog", camera);
      expect(fox.state).toBe("fading");
      for (let k = 0; k < 20; k++) {
        fox.update(0.1, 0, 0, 5.2, hours + 6, "fog", camera);
      }
      expect(fox.state).toBe("hidden");
    });

    it("is light for the phones: under 500 triangles, 3 draws", () => {
      let triangles = 0;
      let draws = 0;
      fox.group.traverse((child) => {
        const geometry = (
          child as {
            geometry?: { attributes: { position: { count: number } } };
          }
        ).geometry;
        if (geometry) {
          draws++;
          triangles += geometry.attributes.position.count / 3;
        }
      });
      expect(draws).toBe(3);
      // (the fox made round for the drawn style, 3f: 108 → 234 triangles of it)
      expect(triangles).toBeLessThan(500);
    });
  });
});
