import { BuildCamera, onPlane } from "./build-camera";

const BASE = { x: 1000, y: 2000, h: 12, coast: 0 };
const eyeOf = (camera: BuildCamera) => camera.eye(BASE, { x: 0, y: 0, z: 0 });

describe("la caméra de la construction", () => {
  it("regarde le nord depuis le sud, au-dessus de l'île", () => {
    const camera = new BuildCamera();
    const eye = eyeOf(camera);
    expect(eye.x).toBeCloseTo(BASE.x, 6);
    expect(eye.y).toBeGreaterThan(BASE.y + 500);
    expect(eye.z).toBeGreaterThan(1000);
  });

  it("se déplace dans le sens de l'image, quel que soit son cap", () => {
    const camera = new BuildCamera();
    const { y } = camera;
    camera.pan(100, 0);
    expect([camera.x, camera.y]).toEqual([100, expect.closeTo(y)]);
    camera.pan(0, 100);
    expect(camera.y).toBeCloseTo(y - 100);
    // (vers l'est : la droite de l'image est au sud)
    camera.home();
    camera.turn(-90);
    expect(camera.yaw).toBe(90);
    camera.pan(100, 0);
    expect(camera.x).toBeCloseTo(0);
    expect(camera.y).toBeCloseTo(y + 100);
  });

  it("garde l'île sous elle, sans passer dessous ni s'en éloigner", () => {
    const camera = new BuildCamera();
    camera.pan(9999, -9999);
    expect(Math.abs(camera.x)).toBeLessThanOrEqual(900);
    expect(Math.abs(camera.y)).toBeLessThanOrEqual(900);
    camera.turn(0, 500);
    expect(camera.pitch).toBeLessThan(90);
    camera.turn(0, -500);
    expect(eyeOf(camera).z).toBeGreaterThan(BASE.h + 100);
    camera.zoom(0.001);
    expect(camera.distance).toBe(380);
    camera.zoom(1e6);
    expect(camera.distance).toBe(2300);
    camera.home();
    expect(camera.distance).toBe(new BuildCamera().distance);
  });

  it("vise le sol à la hauteur demandée", () => {
    const eye = { x: 0, y: 0, z: 100 };
    expect(onPlane(eye, { x: 1, y: 0, z: -1 }, 0)).toEqual({ x: 100, y: 0 });
    expect(onPlane(eye, { x: 1, y: 0, z: -1 }, 60)).toEqual({ x: 40, y: 0 });
    expect(onPlane(eye, { x: 1, y: 0, z: 0 }, 0)).toBeNull();
    expect(onPlane(eye, { x: 1, y: 0, z: -1 }, 200)).toBeNull();
  });
});
