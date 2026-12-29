import { InstancedMesh, Object3D } from "three";
import { CHALLENGES, Challenge } from "./challenge-catalog";
import { courseLine } from "./course-line";
import type { ChallengeMarks } from "./challenge.service";
import { HubRouteArrows, SHOWN } from "./hub-route-arrows";
import { ARROW_GAP, nearestArrow, routeArrows } from "./route-arrows";

describe("hub-route-arrows : les flèches au sol d'un itinéraire", () => {
  const challenge = CHALLENGES.find((c) => c.kind === "route")!;
  const marks = (over: Partial<ChallengeMarks> = {}): ChallengeMarks => ({
    challenge,
    next: 0,
    ghost: null,
    theme: null,
    arrows: true,
    ...over,
  });
  /** Les flèches vues (leur taille au-dessus de zéro) : x, y de la carte, sens */
  const seen = (mesh: InstancedMesh) => {
    const m = mesh.instanceMatrix.array;
    return Array.from({ length: SHOWN }, (_, n) => n * 16)
      .filter((k) => Math.hypot(m[k + 4], m[k + 5]) > 0.01)
      .map((k) => ({
        x: m[k + 12],
        y: -m[k + 13],
        dx: m[k + 4],
        dy: -m[k + 5],
      }));
  };
  let arrows: HubRouteArrows;
  let root: Object3D;

  beforeEach(() => {
    root = new Object3D();
    arrows = new HubRouteArrows(
      root,
      () => Number.NaN,
      () => true
    );
  });

  it("un seul maillage, caché sans trajet ou le réglage éteint", () => {
    expect(root.children).toEqual([arrows.mesh]);
    const { x, y } = challenge.start!;
    arrows.update(x, y, null);
    expect(arrows.mesh.visible).toBe(false);
    const other = CHALLENGES.find((c) => c.kind === "jump") as Challenge;
    arrows.update(x, y, marks({ challenge: other }));
    expect(arrows.mesh.visible).toBe(false);
    arrows.update(x, y, marks());
    expect(arrows.mesh.visible).toBe(true);
    arrows.update(x, y, marks({ arrows: false }));
    expect(arrows.mesh.visible).toBe(false);
    arrows.dispose();
    expect(root.children).toHaveLength(0);
  });

  it("montre celles devant le kart seulement, tournées vers la suite", () => {
    const path = routeArrows(challenge.route!.points);
    for (const k of [10, 20, 30]) {
      const at = path[k];
      arrows.update(at.x, at.y, marks());
      const list = seen(arrows.mesh);
      expect(list.length).toBeGreaterThan(5);
      expect(list.length).toBeLessThanOrEqual(SHOWN);
      for (const [i, a] of list.entries()) {
        expect(Math.hypot(a.x - at.x, a.y - at.y)).toBeLessThanOrEqual(
          SHOWN * ARROW_GAP
        );
        const next = list[i + 1];
        if (next) {
          expect((next.x - a.x) * a.dx + (next.y - a.y) * a.dy).toBeGreaterThan(
            0
          );
        }
      }
    }
  });

  it("tous les défis à trajet ont leurs flèches, sauf dans la brume", () => {
    for (const one of CHALLENGES) {
      const line = courseLine(one);
      const fog = one.theme?.entry.mood === "fog";
      const wanted =
        !fog &&
        [
          "trial",
          "route",
          "drift",
          "duel",
          "delivery",
          "chase",
          "escape",
          "night",
        ].includes(one.kind);
      expect([one.id, !!line]).toEqual([one.id, wanted]);
      if (line && one.start) {
        expect(
          Math.hypot(line[0][0] - one.start.x, line[0][1] - one.start.y)
        ).toBeLessThan(80);
      }
    }
  });

  it("n'alloue pas de nouveau tableau d'une image à l'autre", () => {
    const array = arrows.mesh.instanceMatrix.array;
    const { x, y } = challenge.start!;
    for (let i = 0; i < 5; i++) {
      arrows.update(x + i, y, marks());
    }
    expect(arrows.mesh.instanceMatrix.array).toBe(array);
    expect(arrows.mesh.count).toBe(SHOWN);
  });

  it("retrouve le début du tracé quand le défi est repris de l'arrivée", () => {
    const path = routeArrows(challenge.route!.points);
    const { x, y } = challenge.start!;
    expect(nearestArrow(path, x, y, path.length - 1)).toBe(0);
  });
});
