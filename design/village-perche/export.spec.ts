import { type BufferGeometry, Mesh, Quaternion, Scene, Vector3 } from "three";
import { HubDecks } from "../hub-decks";
import { Canopy } from "./canopy";
import { canopyDecks } from "./canopy-layout";

/** Copié un instant dans src/app/engine/hub/canopy/ : les vraies géométries, pour render.py */
it("dump", async () => {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as any;
  const dir = "/private/tmp/claude-501/s/909561854552/scratchpad/perche/r/";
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
      const [at, tint, index] = [
        g.getAttribute("position"),
        g.getAttribute("color"),
        g.index,
      ];
      const n = index ? index.count : at.count;
      for (let k = 0; k < n; k++) {
        const i = index ? index.getX(k) : k;
        v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
        p.push(+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2));
        c.push(
          ...[
            tint?.getX(i) ?? 0.7,
            tint?.getY(i) ?? 0.6,
            tint?.getZ(i) ?? 0.4,
          ].map((x) => +x.toFixed(3)),
        );
      }
    });
    return { p, c };
  };
  const [scene, far] = [new Scene(), new Scene()];
  const canopy = new Canopy();
  canopy.build(scene, far, 2600);
  canopy.render(5, 13_500, 9300, new Quaternion());
  new HubDecks(scene, far, canopyDecks(), () => 0);
  fs.writeFileSync(`${dir}perche.json`, JSON.stringify(dump(scene)));
  const [other, away] = [new Scene(), new Scene()];
  const two = new Canopy();
  two.build(other, away, 2600);
  two.render(0.1, 0, 0, new Quaternion());
  fs.writeFileSync(`${dir}percheloin.json`, JSON.stringify(dump(away)));
});
