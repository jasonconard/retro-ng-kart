import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  AntiGravity,
  AntiGravityRibbon,
  bendOnRibbon,
  prepareRibbon,
  quatRotate,
  rollAngle,
} from "./antigravity";
import { AntiGravityRig } from "./antigravity-rig";

/**
 * Les rubans (la Station orbitale) : la physique reste sur la bande plate, le dessin
 * l'enroule — un looping (le kart tête en bas à mi-chemin), une route tordue (un
 * tour complet autour d'un axe au-dessus de la route)
 */

/** Une bande droite vers l'est, à plat, de `length` px, au niveau `z` */
function strip(
  length: number,
  z: number,
  drift = 0
): [number, number, number][] {
  const points: [number, number, number][] = [];
  for (let x = 0; x <= length; x += 8) {
    points.push([1000 + x, 500 + (drift * x) / length, z]);
  }
  return points;
}

const roll = (angles: [number, number][]): AntiGravityRibbon => ({
  kind: "ribbon",
  points: strip(400, 100),
  half: 40,
  curb: 8,
  shape: { type: "roll", axis: 40, angles },
});

const loop = (): AntiGravityRibbon => ({
  kind: "ribbon",
  points: strip(620, 100, 230),
  half: 40,
  curb: 8,
  shape: { type: "loop", radius: 150 },
});

describe("Les rubans de l'anti-gravité (loopings, routes tordues)", () => {
  it("lit l'angle d'un roulis entre ses repères (en radians)", () => {
    const angles: [number, number][] = [
      [0, 0],
      [0.5, 180],
      [1, 360],
    ];
    expect(rollAngle(angles, 0)).toBeCloseTo(0);
    expect(rollAngle(angles, 0.25)).toBeCloseTo(Math.PI / 2);
    expect(rollAngle(angles, 1)).toBeCloseTo(Math.PI * 2);
  });

  it("pose le kart tête en bas au milieu d'une route tordue d'un demi-tour", () => {
    const track = new AntiGravity([
      roll([
        [0, 0],
        [0.5, 180],
        [1, 0],
      ]),
    ]);
    const pose = AntiGravity.blank();
    // (au début : à plat, rien de déplacé)
    expect(track.pose(1004, 500, pose, 100)).toBe(true);
    expect(pose.rigid).toBe(true);
    expect(pose.nz).toBeCloseTo(1, 1);
    // (au milieu : retourné autour de l'axe à 40 px au-dessus, donc 80 px plus haut)
    expect(track.pose(1200, 500, pose, 100)).toBe(true);
    expect(pose.nz).toBeLessThan(-0.95);
    expect(pose.lift).toBeGreaterThan(70);
    expect(pose.lift).toBeLessThan(90);
    // (hors de la bande, ou à un autre étage : pas sur le ruban)
    expect(track.pose(900, 500, pose, 100)).toBe(false);
    expect(track.pose(1200, 500, pose, 300)).toBe(false);
  });

  it("fait passer le kart par le dessus d'un looping, tête en bas", () => {
    const track = new AntiGravity([loop()]);
    const pose = AntiGravity.blank();
    let lowest = 1;
    let highest = 0;
    for (let x = 1008; x < 1612; x += 4) {
      const y = 500 + (230 * (x - 1000)) / 620;
      if (track.pose(x, y, pose, 100)) {
        lowest = Math.min(lowest, pose.nz);
        highest = Math.max(highest, pose.lift);
      }
    }
    // (au sommet : la normale vers le bas, deux rayons au-dessus de la bande)
    expect(lowest).toBeLessThan(-0.95);
    expect(highest).toBeGreaterThan(260);
    expect(highest).toBeLessThan(320);
  });

  it("courbe un sommet du tablier comme il pose le kart (le même point)", () => {
    const ribbon = roll([
      [0, 0],
      [0.5, 180],
      [1, 0],
    ]);
    const track = prepareRibbon(ribbon);
    const point = [1200, -500, 100];
    expect(bendOnRibbon(track, point)).toBe(true);
    const pose = AntiGravity.blank();
    new AntiGravity([ribbon]).pose(1200, 500, pose, 100);
    expect(point[2]).toBeCloseTo(100 + pose.lift, 0);
    // (hors du ruban : laissé tel quel)
    const away = [3000, -500, 100];
    expect(bendOnRibbon(track, away)).toBe(false);
    expect(away).toEqual([3000, -500, 100]);
  });

  it("tourne un vecteur par un quaternion", () => {
    const half = Math.SQRT1_2;
    // (un quart de tour autour de x : z devient -y)
    const v = quatRotate([half, 0, 0, half], [0, 0, 1]);
    expect(v[0]).toBeCloseTo(0);
    expect(v[1]).toBeCloseTo(-1);
    expect(v[2]).toBeCloseTo(0);
  });

  it("tourne la caméra avec la route sous elle, pas avec le kart (un virage qui se relève)", () => {
    // (0 à −100° en 120 px : la route derrière le kart bien moins relevée que sous lui)
    const rig = new AntiGravityRig(
      new AntiGravity([
        roll([
          [0, 0],
          [0.3, -100],
          [1, -100],
        ]),
      ])
    );
    const camera = new PerspectiveCamera();
    const target = new Vector3();
    const x = 1110;
    // (la caméra 40 px derrière le kart et 12 au-dessus, la cible 80 devant)
    camera.position.set(x - 40, -500, 112);
    target.set(x + 80, -500, 100);
    const kart = AntiGravity.blank();
    const behind = AntiGravity.blank();
    expect(rig.track.pose(x, 500, kart, 100)).toBe(true);
    expect(rig.track.pose(x - 40, 500, behind, 100)).toBe(true);
    rig.placeCamera(camera, target, x, 500, 100, kart, 16);
    // (son haut : la normale de la route sous elle, au-dessus de cette route)
    expect(camera.up.z).toBeCloseTo(behind.nz, 5);
    expect(camera.up.z).toBeGreaterThan(kart.nz + 0.3);
    const road = new Vector3(
      x - 40 + behind.shiftX,
      -500 - behind.shiftY,
      100 + behind.lift
    );
    const off = camera.position.clone().sub(road);
    expect(off.dot(new Vector3(behind.nx, behind.ny, behind.nz))).toBeCloseTo(
      12,
      0
    );
  });
});
