import { Object3D, PerspectiveCamera, Vector3 } from "three";
import { ClimbRig } from "./climb-rig";
import { CLIMB_WALLS } from "./climb-places";
import { CLIMB_OUT, wallPoint, wallSpot, wallTop } from "./climber";

describe("le kart couché sur la paroi (climb-rig)", () => {
  const wall = CLIMB_WALLS[0];

  /** Une image du jeu : le kart posé à plat, sa caméra derrière, puis la bascule */
  function frame(
    rig: ClimbRig,
    on: boolean,
    h: number,
    turn = 0,
    first = false
  ) {
    const at = wallSpot(wall, 0, on ? -4 : 12);
    const rotation = wall.way + turn;
    const a = (rotation * Math.PI) / 180;
    const obj = new Object3D();
    const camera = new PerspectiveCamera();
    const target = new Vector3();
    obj.position.set(at.x, -at.y, h);
    camera.position.set(
      at.x - Math.sin(a) * 10,
      -at.y + Math.cos(a) * 10,
      h + 8
    );
    target.set(at.x + Math.sin(a) * 80, -at.y - Math.cos(a) * 80, h + 2);
    camera.up.set(0, 0, 1);
    rig.place(
      wall,
      on,
      obj,
      camera,
      target,
      { ...at, h, rotation },
      wall.base,
      16,
      first
    );
    return { obj, camera, target };
  }

  it("le nez du kart vers le haut, ses roues contre la paroi", () => {
    const rig = new ClimbRig();
    let shown = frame(rig, true, wall.base + 40);
    for (let k = 0; k < 120; k++) {
      shown = frame(rig, true, wall.base + 40);
    }
    const a = (wall.way * Math.PI) / 180;
    const nose = new Vector3(Math.sin(a), -Math.cos(a), 0);
    expect(nose.applyQuaternion(shown.obj.quaternion).z).toBeGreaterThan(0.99);
    const roof = new Vector3(0, 0, 1).applyQuaternion(shown.obj.quaternion);
    const spot = shown.obj.position.clone().addScaledVector(roof, 5);
    const off = (p: Vector3) => wallPoint(wall, p.x, -p.y).d;
    expect(off(spot)).toBeLessThan(off(shown.obj.position) - 4);
    expect(off(shown.obj.position)).toBeCloseTo(CLIMB_OUT - 4, 0);
  });

  it("sa caméra glisse sans à-coup, jamais dans la paroi ni sous le sol", () => {
    for (const first of [false, true]) {
      for (const turn of [0, 60, -90, 180]) {
        const rig = new ClimbRig();
        let last: Vector3 | null = null;
        for (let k = 0; k < 400; k++) {
          const on = k > 5 && k < 250;
          const h = on
            ? wall.base + Math.min(wall.height, (k - 5) * 0.4)
            : k <= 5
              ? wall.base
              : wallTop(wall);
          const { camera, obj } = frame(rig, on, h, on ? turn : 0, first);
          const eye = camera.position;
          expect(Number.isFinite(eye.x + eye.y + eye.z)).toBe(true);
          expect(Number.isFinite(obj.position.length())).toBe(true);
          if (on) {
            const { d } = wallPoint(wall, eye.x, -eye.y);
            expect(d < 0 || eye.z > wallTop(wall)).toBe(true);
            expect(eye.z).toBeGreaterThan(wall.base);
          }
          if (last && k !== 6 && k !== 250) {
            expect(eye.distanceTo(last)).toBeLessThan(5);
          }
          last = eye.clone();
        }
      }
    }
  });
});
