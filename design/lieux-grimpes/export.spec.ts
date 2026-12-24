import { siteGeometry } from "./climb-site-models";
import { wallRock } from "./climb-models";
import { CLIMB_SITES, siteWalls } from "./climb-sites";
import { CLIMB_WALLS } from "./climb-places";
import { chestBox, chestLid } from "../islets/islet-models";
import { chestSpot } from "./climb-view";
import { wallTop } from "./climber";
import type { BufferGeometry } from "three";
it("dump", async () => {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as any;
  const dir = "/tmp/lieux-grimpes/";
  const g = (one: BufferGeometry) => ({
    p: [...one.getAttribute("position").array].map((v) => +v.toFixed(2)),
    c: [...one.getAttribute("color").array].map((v) => +v.toFixed(3)),
  });
  const out = CLIMB_SITES.map((site) => {
    const near = siteGeometry(site.id);
    const far = siteGeometry(site.id, true);
    console.log(site.id, "triangles", near.getAttribute("position").count / 3, far.getAttribute("position").count / 3);
    return {
      id: site.id, x: site.x, y: site.y, z: site.base, turn: site.way + 180, near: g(near), far: g(far),
      walls: siteWalls(site).map((w) => ({ x: w.x, y: w.y, z: w.base, turn: w.way + 180,
        g: g(wallRock(w, CLIMB_WALLS.findIndex((o) => o.id === w.id) + 1)),
        chest: w.treasure ? { ...chestSpot(w), z: wallTop(w) } : null })),
    };
  });
  fs.writeFileSync(dir + "sites.json", JSON.stringify({ out, chest: [g(chestBox()), g(chestLid())] }));
});
