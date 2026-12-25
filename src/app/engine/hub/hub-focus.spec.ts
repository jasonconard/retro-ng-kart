import { PerspectiveCamera, Vector3 } from "three";
import { HubFocus, focusFov, focusLift } from "./hub-focus";

describe("Le focus sur une découverte", () => {
  const flat = () => 0;
  const crab = { x: 200, y: 0, z: 4, radius: 6 };
  /** The chase camera, looking along +y */
  const chase = () => {
    const camera = new PerspectiveCamera(60, 2, 1, 1000);
    camera.up.set(0, 0, 1);
    camera.position.set(0, -40, 20);
    camera.lookAt(0, 100, 0);
    return camera;
  };
  const run = (focus: HubFocus, frames: number, target: typeof crab | null) => {
    let camera = chase();
    for (let k = 0; k < frames; k++) {
      camera = chase();
      focus.apply(camera, target, 0, 0, 0, 16, flat);
    }
    return camera;
  };

  it("ne touche à rien tant qu'on n'appuie pas", () => {
    const focus = new HubFocus();
    const camera = run(focus, 30, crab);
    expect(camera.position.toArray()).toEqual([0, -40, 20]);
    expect(camera.fov).toBe(60);
    expect(focus.active).toBe(false);
  });

  it("maintenu : la caméra regarde l'animal et zoome", () => {
    const focus = new HubFocus();
    focus.held = true;
    const camera = run(focus, 40, crab);
    const look = camera.getWorldDirection(new Vector3());
    const to = new Vector3(crab.x, crab.y, crab.z)
      .sub(camera.position)
      .normalize();
    expect(look.dot(to)).toBeGreaterThan(0.9999);
    expect(camera.fov).toBeLessThan(15);
  });

  it("relâché, ou l'animal parti : elle revient derrière le kart", () => {
    const focus = new HubFocus();
    focus.held = true;
    run(focus, 40, crab);
    run(focus, 5, null);
    expect(focus.active).toBe(true);
    const camera = run(focus, 30, null);
    expect(focus.active).toBe(false);
    expect(camera.position.toArray()).toEqual([0, -40, 20]);
  });

  it("n'élargit jamais la vue, ne zoome pas sans limite", () => {
    expect(focusFov(300, 50, 60)).toBe(60);
    expect(focusFov(0.5, 900, 60)).toBe(9);
  });

  it("monte juste assez pour voir par-dessus une colline", () => {
    const eye = new Vector3(0, 0, 20);
    const hill = (x: number) => (x > 80 && x < 120 ? 60 : 0);
    expect(focusLift(eye, crab, flat)).toBe(0);
    const lift = focusLift(eye, crab, hill);
    expect(lift).toBeGreaterThan(40);
    eye.z += lift;
    expect(focusLift(eye, crab, hill)).toBeCloseTo(0, 5);
  });
});
