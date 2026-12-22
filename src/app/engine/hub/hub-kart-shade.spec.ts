import { Group, Mesh, Scene } from "three";
import { HubKart3d, HubKartLights } from "./hub-kart3d";

describe("HubKartLights (l'ombre au sol de chaque kart)", () => {
  function kartAt(scene: Scene, x: number, y: number): Mesh {
    const kart = new HubKart3d();
    const root = (kart as unknown as { root: Group }).root;
    root.position.set(x, y, 0);
    const part = new Mesh();
    root.add(part);
    scene.add(root);
    root.updateMatrixWorld(true);
    return part;
  }

  it("lit l'ombre à la place de chaque kart, pas à celle du joueur", () => {
    const scene = new Scene();
    const lights = new HubKartLights(scene);
    // (l'ombre : tout ce qui est à l'ouest de x = 0, carte)
    lights.setShadeSource((x) => (x < 0 ? 1 : 0));
    const inShade = kartAt(scene, -10, 5);
    const inSun = kartAt(scene, 10, 5);
    const other = new Mesh();
    scene.add(other);
    for (let frame = 0; frame < 60; frame++) {
      lights.update(inShade.position);
      lights.shadeOf(inShade);
      lights.shadeOf(inSun);
    }
    expect(lights.shadeOf(inShade)).toBeGreaterThan(0.99);
    expect(lights.shadeOf(inSun)).toBe(0);
    // (hors d'un kart : la lumière entière)
    expect(lights.shadeOf(other)).toBe(0);
    lights.dispose();
  });

  it("adoucit l'ombre d'une image à l'autre, une lecture par image", () => {
    const scene = new Scene();
    const lights = new HubKartLights(scene);
    let reads = 0;
    lights.setShadeSource(() => {
      reads++;
      return 1;
    });
    const part = kartAt(scene, 0, 0);
    lights.update(part.position);
    const first = lights.shadeOf(part);
    // (le rétroviseur : la même image, pas relue)
    expect(lights.shadeOf(part)).toBe(first);
    expect(reads).toBe(1);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(0.5);
    lights.dispose();
  });
});
