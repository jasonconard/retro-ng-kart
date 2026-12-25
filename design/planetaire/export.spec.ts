import { type BufferGeometry, Mesh, Quaternion, Scene, Vector3 } from "three";
import { Orrery } from "./orrery";

/** Copié un instant dans src/app/engine/hub/orrery/ : les vraies géométries, pour design/cote-est/render.py */
it("dump", async () => {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as any;
  const dir = "/private/tmp/claude-501/s/909561854552/scratchpad/obs/r/";
  const dump = (scene: Scene) => {
    const p: number[] = [];
    const c: number[] = [];
    const v = new Vector3();
    scene.updateMatrixWorld(true);
    scene.traverseVisible((one) => {
      const mesh = one as Mesh;
      const g = mesh.geometry as BufferGeometry | undefined;
      if (!g || (mesh as any).isInstancedMesh) {
        return;
      }
      const [at, tint] = [g.getAttribute("position"), g.getAttribute("color")];
      for (let i = 0; i < at.count; i++) {
        v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
        p.push(+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2));
        c.push(...[tint.getX(i), tint.getY(i), tint.getZ(i)].map((x) => +x.toFixed(3)));
      }
    });
    return { p, c };
  };
  const [scene, far] = [new Scene(), new Scene()];
  const orrery = new Orrery();
  orrery.build(scene, far, 2600);
  orrery.round.count = 2;
  orrery.time = 9;
  orrery.render(0.1, 20_250, 1660, new Quaternion());
  fs.writeFileSync(`${dir}planetaire.json`, JSON.stringify(dump(scene)));
  orrery.render(0.1, 0, 0, new Quaternion());
  fs.writeFileSync(`${dir}planetaireloin.json`, JSON.stringify(dump(far)));
});
