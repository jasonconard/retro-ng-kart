import { Color, Object3D } from "three";
import { CHALLENGES } from "./challenge-catalog";
import type { ChallengeMarks } from "./challenge.service";
import { growsInCourse } from "./course-clearings";
import { FOGGY, WISP_EVERY, fogWay, isFoggy, wisps } from "./fog-way";
import { HubFogLights, inFog, veilSky } from "./hub-fog-lights";

describe("les lueurs dans la brume", () => {
  const foggy = CHALLENGES.filter((c) => isFoggy(c));
  const marks = (challenge = foggy[0], next = 0): ChallengeMarks => ({
    challenge,
    next,
    ghost: null,
    theme: null,
    arrows: true,
  });
  const parts = () => {
    const root = new Object3D();
    return { root, lights: new HubFogLights(root, () => 10) };
  };

  it("connaît les deux parcours dans la brume", () => {
    expect(new Set(foggy.map(({ id }) => id))).toEqual(FOGGY);
    expect(FOGGY).toEqual(new Set(["night-nord", "night-sud"]));
    expect(inFog(null)).toBe(false);
    expect(inFog(marks())).toBe(true);
  });

  it("montre deux feux devant et deux portes ; rien hors de la brume", () => {
    const { root, lights } = parts();
    const { route } = foggy[0].theme!.course;
    const [x, y] = route!.path[0];
    lights.update(0, x, y, null);
    expect(lights.mesh.visible).toBe(false);
    lights.update(0, x, y, marks(CHALLENGES.find((c) => c.kind === "duel")));
    expect(lights.mesh.visible).toBe(false);
    lights.update(0, x, y, marks());
    expect(lights.mesh.visible).toBe(true);
    // (deux feux, deux poteaux par porte)
    expect(lights.mesh.count).toBe(6);
    const all = wisps(fogWay(route!.path));
    const m = lights.mesh.instanceMatrix.array;
    expect(m[12]).toBeCloseTo(all[1].x, 1);
    expect(-m[13]).toBeCloseTo(all[1].y, 1);
    expect(m[16 + 12]).toBeCloseTo(all[2].x, 1);
    lights.dispose();
    expect(root.children).toHaveLength(0);
  });

  it("à la fin, il reste l'arrivée", () => {
    const { lights } = parts();
    const { route } = foggy[0].theme!.course;
    // (le kart avance : le chemin se retrouve de proche en proche)
    for (const [x, y] of route!.path) {
      lights.update(0, x, y, marks(foggy[0], route!.gates.length));
    }
    expect(lights.mesh.count).toBe(2);
  });

  it("rien ne pousse entre un feu et le suivant", () => {
    for (const { theme } of foggy) {
      const way = fogWay(theme!.course.route!.path);
      const lights = wisps(way);
      expect(lights.length).toBe(Math.ceil(way.length / WISP_EVERY));
      for (let k = 1; k < lights.length; k++) {
        const x = (lights[k - 1].x + lights[k].x) / 2;
        const y = (lights[k - 1].y + lights[k].y) / 2;
        expect(growsInCourse("pine", x, y)).toBe(true);
      }
    }
  });

  it("le ciel se ferme avec la brume, et reste le même sans elle", () => {
    const sky = () => ({
      skyTop: new Color(0, 0, 1),
      skyHorizon: new Color(1, 1, 1),
      sunVisible: 1,
      moonVisible: 1,
      stars: 1,
    });
    const clear = sky();
    veilSky(clear, 0);
    expect(clear).toEqual(sky());
    const closed = sky();
    veilSky(closed, 1);
    expect(closed.skyTop.r).toBe(1);
    expect([closed.sunVisible, closed.moonVisible, closed.stars]).toEqual([
      0, 0, 0,
    ]);
  });
});
