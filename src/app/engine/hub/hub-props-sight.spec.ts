import { Group, InstancedMesh, PerspectiveCamera, Vector3 } from "three";
import { HUB_PROFILES } from "./hub-profile";
import { detailFrom, SIGHT_STEP, ViewWedge } from "./hub-props-sight";
import { FIRST_CAPACITY, HubProps } from "./hub-props";
import type { Island, IslandProp } from "./island";

/** Une caméra de kart en (x, y) du monde, regardant vers `angle` (rad), un peu penchée */
function cameraAt(x: number, y: number, angle: number, tilt = 0.2) {
  const camera = new PerspectiveCamera(100, 16 / 9, 1, 5000);
  camera.up.set(0, 0, 1);
  camera.position.set(x, y, 40);
  camera.lookAt(
    x + Math.cos(angle) * 100,
    y + Math.sin(angle) * 100,
    40 - tilt * 100
  );
  camera.updateMatrixWorld();
  return camera;
}

/** Une île d'une région dont tous les décors sont des immeubles */
function street(places: readonly (readonly [number, number])[]): Island {
  const props = places.map(([x, y]) => ({
    type: 0,
    x,
    y,
    rotation: 0,
    scale: 1,
    hue: 1,
  })) as IslandProp[];
  return {
    info: { region: 512, cell: 16, propTypes: ["homeprop"] },
    region: (rx: number, ry: number) =>
      rx === 0 && ry === 0 ? { props } : null,
    ensureRegion: () => undefined,
    heightAt: () => 0,
    biomeIndexAt: () => 0,
  } as unknown as Island;
}

function shown(parent: Group) {
  return (parent.children as InstancedMesh[]).filter((mesh) => mesh.visible);
}
const drawn = (parent: Group) =>
  shown(parent).reduce((sum, mesh) => sum + mesh.count, 0);

describe("le champ de vision des bâtiments", () => {
  it("garde tout ce qu'une caméra montre, écarte ce qui est derrière", () => {
    const wedge = new ViewWedge();
    const point = new Vector3();
    for (const angle of [0, 1, 2.5, -2, Math.PI]) {
      const camera = cameraAt(1000, -2000, angle);
      wedge.follow(null);
      wedge.follow(camera);
      expect(wedge.whole).toBe(false);
      let hidden = 0;
      for (let k = 0; k < 2000; k++) {
        const x = 1000 + ((k * 37) % 1601) - 800;
        const y = -2000 + ((k * 91) % 1601) - 800;
        const z = (k * 13) % 300;
        point.set(x, y, z).project(camera);
        const seen =
          Math.abs(point.x) <= 1 &&
          Math.abs(point.y) <= 1 &&
          Math.abs(point.z) <= 1;
        if (seen) {
          expect(wedge.sees(x, y, 0)).toBe(true);
        }
        hidden += wedge.sees(x, y, 0) ? 0 : 1;
      }
      expect(hidden).toBeGreaterThan(500);
      const back = [Math.cos(angle) * -400, Math.sin(angle) * -400];
      expect(wedge.sees(1000 + back[0], -2000 + back[1], 40)).toBe(false);
    }
  });

  it("garde tout sans caméra, ou vue du ciel", () => {
    const wedge = new ViewWedge();
    expect(wedge.sees(1e5, 1e5, 0)).toBe(true);
    wedge.follow(cameraAt(0, 0, 0, 8));
    expect(wedge.whole).toBe(true);
  });

  it("ne demande à revoir que si la caméra a vraiment bougé", () => {
    const wedge = new ViewWedge();
    expect(wedge.follow(cameraAt(0, 0, 0))).toBe(true);
    expect(wedge.follow(cameraAt(SIGHT_STEP / 2, 0, 0.05))).toBe(false);
    expect(wedge.follow(cameraAt(SIGHT_STEP * 1.1, 0, 0))).toBe(true);
    expect(wedge.follow(cameraAt(SIGHT_STEP * 1.1, 0, 0.3))).toBe(true);
  });
});

describe("les bâtiments de la ville en roulant", () => {
  const triangles = (mesh: InstancedMesh) =>
    mesh.geometry.getAttribute("position").count / 3;

  it("prend le modèle détaillé avant d'arriver, sans attendre 300 px", () => {
    const parent = new Group();
    const props = new HubProps(street([[1000, 1000]]), parent, 2600);
    const from = 240;
    const start = 1000 - from - 130;
    props.update(start, 1000, true);
    props.sight(start, 1000, null);
    const simple = triangles(shown(parent)[0]);
    // (à moins de REPLACE_DISTANCE du placement : seule la vue y revient)
    const near = start + 180;
    props.update(near, 1000);
    props.sight(near, 1000, null);
    expect(shown(parent)).toHaveLength(1);
    expect(triangles(shown(parent)[0])).toBeGreaterThan(simple);
  });

  it("détaille chaque façade d'une rue bien avant qu'on y soit, à pleine vitesse", () => {
    for (let phase = 0; phase < 300; phase += 37) {
      const parent = new Group();
      const facade = 2000 + phase;
      const props = new HubProps(street([[facade, 1050]]), parent, 2600);
      props.update(1000, 1000, true);
      const simple = triangles(shown(parent)[0]);
      let at = -Infinity;
      // (12 px par image : plus vite que le 200cc et son turbo)
      for (let x = 1000; x < facade && at === -Infinity; x += 12) {
        props.update(x, 1000);
        props.sight(x, 1000, cameraAt(x - 60, -1000, 0));
        if (triangles(shown(parent)[0]) > simple) {
          at = facade - x;
        }
      }
      expect(at).toBeGreaterThan(170);
    }
  });

  it("n'envoie pas ce qui est derrière la caméra, et y revient en se tournant", () => {
    const parent = new Group();
    const props = new HubProps(
      street([
        [1400, 1000],
        [600, 1000],
      ]),
      parent,
      2600
    );
    props.update(1000, 1000, true);
    expect(drawn(parent)).toBe(2);
    props.sight(1000, 1000, cameraAt(1000, -1000, 0));
    expect(drawn(parent)).toBe(1);
    props.sight(1000, 1000, cameraAt(1000, -1000, Math.PI));
    expect(drawn(parent)).toBe(1);
    props.sight(1000, 1000, null);
    expect(drawn(parent)).toBe(2);
  });

  it("garde chaque bâtiment à sa place quand son maillage grandit", () => {
    const parent = new Group();
    const count = FIRST_CAPACITY * 2 + 5;
    const places = Array.from(
      { length: count },
      (_, k) => [1500 + (k % 12) * 60, 500 + Math.floor(k / 12) * 60] as const
    );
    const props = new HubProps(street(places), parent, 2600);
    props.update(100, 100, true);
    const [mesh] = shown(parent);
    expect(mesh.count).toBe(count);
    places.forEach(([x, y], k) => {
      expect(mesh.instanceMatrix.array[k * 16 + 12]).toBe(x);
      expect(mesh.instanceMatrix.array[k * 16 + 13]).toBe(-y);
    });
  });

  it("montre les grands détaillés de plus loin, jamais moins loin qu'avant", () => {
    expect(detailFrom(240, 1, 0)).toBe(240);
    expect(detailFrom(240, 1, 60)).toBeGreaterThan(240);
    expect(detailFrom(240, 1, 5000)).toBe(480);
    expect(HUB_PROFILES.ultra.detailScale).toBeGreaterThan(
      HUB_PROFILES.desktop.detailScale
    );
    for (const profile of Object.values(HUB_PROFILES)) {
      expect(profile.detailScale).toBeGreaterThanOrEqual(1);
    }
  });
});
