import { type BufferGeometry, Mesh, Scene, Vector3 } from "three";
import { HubDecks } from "../hub-decks";
import { ClimbView } from "../progression/climb-view";
import { BRUMEVASE, FROG_ROCK, brumevaseDecks } from "./brumevase-layout";
import { BrumevaseView } from "./brumevase-view";

/** Copié un instant dans src/app/engine/hub/brumevase/ : les vraies géométries, pour render.py */
it("dump", async () => {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as any;
  const dir = "/tmp/";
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
      const [at, tint, index] = [g.getAttribute("position"), g.getAttribute("color"), g.index];
      const n = index ? index.count : at.count;
      for (let k = 0; k < n; k++) {
        const i = index ? index.getX(k) : k;
        v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
        p.push(+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2));
        c.push(...[tint?.getX(i) ?? 0.7, tint?.getY(i) ?? 0.6, tint?.getZ(i) ?? 0.4].map((x) => +x.toFixed(3)));
      }
    });
    return { p, c };
  };
  const [scene, far] = [new Scene(), new Scene()];
  new BrumevaseView(scene, far, 99_999, () => false).render(2, BRUMEVASE.x, BRUMEVASE.y);
  new ClimbView(scene, far, 99_999, [FROG_ROCK], () => false).render(1, BRUMEVASE.x, BRUMEVASE.y);
  new HubDecks(scene, far, brumevaseDecks(), () => 0, () => 0);
  fs.writeFileSync(`${dir}brumevase.json`, JSON.stringify(dump(scene)));
  const distant = new Scene();
  new BrumevaseView(new Scene(), distant, 0, () => false).render(2, 0, 0);
  new HubDecks(new Scene(), distant, brumevaseDecks(), () => 0, () => 0);
  fs.writeFileSync(`${dir}brumeloin.json`, JSON.stringify(dump(distant)));
});
