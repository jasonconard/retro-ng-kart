import { Group, Mesh, Object3D, Scene } from "three";
import info from "../../../assets/hub/island1/island.json";
import { HubMarkers } from "./hub-markers";
import type { Island } from "./island";

/** Les repères de l'île : son départ de course voulu, seul */
function markersOf(id: string): Scene {
  const near = new Scene();
  const site = info.sites.find((s) => s.id === id)!;
  const island = {
    info: { sites: [site] },
    ways: [],
    heightAt: () => 0,
  } as unknown as Island;
  new HubMarkers(island, near, new Scene());
  return near;
}

/** Les arches posées à (x, y) (leur maillage : piliers et linteau) */
function archesAt(scene: Scene, x: number, y: number): Object3D[] {
  return scene.children
    .filter((child) => child instanceof Group)
    .flatMap((group) => group.children)
    .filter(
      (arch) =>
        arch.position.x === x &&
        arch.position.y === -y &&
        arch.children.some((c) => c instanceof Mesh)
    );
}

describe("les arches de départ", () => {
  it.each(["alien-ship", "orbital-station"])(
    "%s : un départ en l'air garde son arche, sans colonne de lumière",
    (id) => {
      const site = info.sites.find((s) => s.id === id)!;
      const scene = markersOf(id);
      expect(archesAt(scene, site.x, site.y).length).toBe(1);
      // (discret : pas de colonne, un maillage posé à même la scène)
      expect(scene.children.some((c) => c instanceof Mesh)).toBe(false);
    }
  );
});
