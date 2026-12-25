import { type BufferGeometry, Mesh, Scene, Vector3 } from "three";
import { ClimbView } from "../progression/climb-view";
import { Bells } from "./bells";
import { BELLS, SACRED_ROCK } from "./torii-layout";
import { ToriiView } from "./torii-view";

/** Copié un instant dans src/app/engine/hub/torii/ : les vraies géométries, pour render.py */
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
      if (!g || (mesh as any).isInstancedMesh) {
        return;
      }
      const [at, tint] = [g.getAttribute("position"), g.getAttribute("color")];
      for (let k = 0; k < at.count; k++) {
        v.fromBufferAttribute(at, k).applyMatrix4(mesh.matrixWorld);
        p.push(+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2));
        c.push(
          ...[tint.getX(k), tint.getY(k), tint.getZ(k)].map(
            (x) => +x.toFixed(3),
          ),
        );
      }
    });
    return { p, c };
  };
  const [scene, far] = [new Scene(), new Scene()];
  new ToriiView(scene, far, 99_999, new Bells(BELLS)).render(2, 8400, 1700);
  new ClimbView(scene, far, 99_999, [SACRED_ROCK], () => false).render(
    1,
    8400,
    1700,
  );
  fs.writeFileSync(`${dir}toriis.json`, JSON.stringify(dump(scene)));
  const distant = new Scene();
  new ToriiView(new Scene(), distant, 0, new Bells(BELLS)).render(2, 0, 0);
  fs.writeFileSync(`${dir}toriisloin.json`, JSON.stringify(dump(distant)));
});
