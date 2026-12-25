import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { HOME_FOV, HomeCamera, plotRing } from "./home-camera";
import { PLOTS, plotMiddle } from "./plot";

/** Le bureau, un téléphone debout (panneau en bas), couché (colonne à droite) */
const VIEWS = [
  {
    aspect: 16 / 9,
    free: { left: 0.01, top: 0.14, right: 0.77, bottom: 0.98 },
  },
  {
    aspect: 390 / 844,
    free: { left: 0.01, top: 0.14, right: 0.99, bottom: 0.45 },
  },
  {
    aspect: 844 / 390,
    free: { left: 0.01, top: 0.3, right: 0.62, bottom: 0.98 },
  },
];

describe("la caméra de l'accueil de l'archipel", () => {
  it.each(VIEWS)(
    "cadre les cinq emplacements dans la part libre ($aspect)",
    ({ aspect, free }) => {
      const view = new HomeCamera();
      view.frame(free, aspect);
      const at = { x: 0, y: 0 };
      let [x0, x1, y0, y1] = [1, 0, 1, 0];
      for (const k of PLOTS.keys()) {
        for (const point of plotRing(k, 130)) {
          view.seen(point.x, point.y, at);
          [x0, x1] = [Math.min(x0, at.x), Math.max(x1, at.x)];
          [y0, y1] = [Math.min(y0, at.y), Math.max(y1, at.y)];
        }
      }
      expect(x0).toBeGreaterThan(free.left - 0.005);
      expect(x1).toBeLessThan(free.right + 0.005);
      expect(y0).toBeGreaterThan(free.top - 0.005);
      expect(y1).toBeLessThan(free.bottom + 0.005);
      // (la part libre bien remplie, dans un sens au moins)
      const filled = Math.max(
        (x1 - x0) / (free.right - free.left),
        (y1 - y0) / (free.bottom - free.top)
      );
      expect(filled).toBeGreaterThan(0.97);
    }
  );

  it("place les étiquettes où la caméra de three.js les voit", () => {
    const [{ aspect, free }] = VIEWS;
    const view = new HomeCamera();
    view.frame(free, aspect);
    const camera = new PerspectiveCamera(HOME_FOV, aspect, 10, 100_000);
    const eye = view.eye({ x: 0, y: 0, z: 0 });
    camera.up.set(0, 0, 1);
    camera.position.set(eye.x, -eye.y, eye.z);
    camera.lookAt(view.x, -view.y, 0);
    camera.updateMatrixWorld();
    const at = { x: 0, y: 0 };
    for (const k of PLOTS.keys()) {
      const { x, y } = plotMiddle(k);
      view.seen(x, y, at);
      const seen = new Vector3(x, -y, 0).project(camera);
      expect(at.x).toBeCloseTo((seen.x + 1) / 2, 4);
      expect(at.y).toBeCloseTo((1 - seen.y) / 2, 4);
    }
  });
});
