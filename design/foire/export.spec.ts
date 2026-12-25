import { type BufferGeometry, Mesh, Scene, Vector3 } from "three";
import { FAIR } from "./fair-layout";
import { FairRides } from "./fair-rides";
import { FairView } from "./fair-view";
import { Quilles } from "./quilles";

/** Copié un instant dans src/app/engine/hub/fair/ : les vraies géométries, pour render.py */
it("dump", async () => {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as any;
  const dir = (globalThis as any).process?.env["S"] + "/";
  const dump = (scene: Scene) => {
    const [p, c]: number[][] = [[], []];
    const v = new Vector3();
    scene.updateMatrixWorld(true);
    scene.traverseVisible((one) => {
      const mesh = one as Mesh;
      const g = mesh.geometry as BufferGeometry | undefined;
      if (!g) {
        return;
      }
      const [at, tint] = [g.getAttribute("position"), g.getAttribute("color")];
      for (let k = 0; k < at.count; k++) {
        v.fromBufferAttribute(at, k).applyMatrix4(mesh.matrixWorld);
        p.push(+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2));
        c.push(
          ...[tint.getX(k), tint.getY(k), tint.getZ(k)].map(
            (x) => +x.toFixed(3)
          )
        );
      }
    });
    return { p, c };
  };
  const [scene, far] = [new Scene(), new Scene()];
  const rides = new FairRides();
  rides.wheel = rides.wheelBefore = 0.1;
  const view = new FairView(scene, far, 99_999, rides, new Quilles());
  view.render(2, 1, FAIR.x, FAIR.y);
  // (les fleurs de tous les champs)
  scene.traverse((one) => (one.visible = true));
  fs.writeFileSync(`${dir}foire.json`, JSON.stringify(dump(scene)));
  view.render(2, 1, FAIR.x + 200_000, FAIR.y);
  fs.writeFileSync(`${dir}foireloin.json`, JSON.stringify(dump(far)));
});
