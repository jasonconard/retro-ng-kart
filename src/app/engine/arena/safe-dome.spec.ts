import { BufferAttribute, Object3D } from "three";
import { SAFE_DOME_PROFILE, SafeDome } from "./safe-dome";

describe("SafeDome", () => {
  /** Each column's floor (over or under the middle's ground) */
  function floors(dome: SafeDome): number[] {
    const floor = dome.mesh.geometry.getAttribute("aFloor") as BufferAttribute;
    const rows = SAFE_DOME_PROFILE.length;
    const out: number[] = [];
    for (let k = 0; k < floor.count; k += rows) {
      out.push(floor.getX(k));
    }
    return out;
  }

  it("stands on the floor under each column, its lowest round its foot", () => {
    // (a bowl round (100, 200): 30 at its middle, a px lower every 4 px out; a
    // ditch to the east, its foot down in it there)
    const heightAt = (x: number, y: number) =>
      30 - Math.hypot(x - 100, y - 200) / 4 - (x > 170 ? 12 : 0);
    const dome = new SafeDome(new Object3D(), heightAt);
    dome.render(0, 100, 200, 30, 80, 0);
    const at80 = floors(dome);
    // (east, x = 180: the ditch; west: only the bowl's slope, -20 at 80 px)
    expect(at80[0]).toBeCloseTo(-32, 0);
    expect(at80[36]).toBeCloseTo(-20, 0);
    // Shrunk: laid again on the floor where it stands now
    dome.render(16, 100, 200, 30, 40, 0);
    expect(floors(dome)[36]).toBeCloseTo(-10, 0);
  });

  it("without a floor given: flat, at the middle's height", () => {
    const dome = new SafeDome(new Object3D());
    dome.render(0, 100, 200, 30, 80, 0);
    expect(new Set(floors(dome))).toEqual(new Set([0]));
  });
});
