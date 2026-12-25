import { type BufferGeometry, Mesh, Scene, Vector3 } from "three";
import { HubDecks } from "../hub-decks";
import { ClimbView } from "../progression/climb-view";
import { CANYON_WALLS, canyonDecks } from "./canyon-layout";
import { CanyonView } from "./canyon-view";
import { GROTTO, GROTTO_WALLS } from "../grotto/grotto-layout";
import { GrottoView } from "../grotto/grotto-view";

/** Copié un instant dans src/app/engine/hub/canyon/ : les vraies géométries, pour render.py */
it("dump", async () => {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as any;
  const dir = (globalThis as any).process?.env["S"] ?? "/tmp/canyon-grotte/";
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
        // (une nappe trop transparente : pas pour ce rendu opaque)
        if (tint?.itemSize === 4 && tint.getW(k - (k % 3)) < 0.4) {
          continue;
        }
        const i = index ? index.getX(k) : k;
        v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
        p.push(+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2));
        c.push(...[tint?.getX(i) ?? 0.7, tint?.getY(i) ?? 0.6, tint?.getZ(i) ?? 0.4].map((x) => +x.toFixed(3)));
      }
    });
    return { p, c };
  };
  const [scene, far] = [new Scene(), new Scene()];
  const view = new CanyonView(scene, far, 99_999, () => false);
  view.render(2, 22_000, 11_900);
  new ClimbView(scene, far, 99_999, CANYON_WALLS, () => false).render(1, 22_000, 11_900);
  new HubDecks(scene, far, canyonDecks(), () => 0, () => 0);
  fs.writeFileSync(`${dir}canyon.json`, JSON.stringify(dump(scene)));
  const [cave, away] = [new Scene(), new Scene()];
  new GrottoView(cave, away, 99_999).render(2, GROTTO.x, GROTTO.y, 0, 0);
  new ClimbView(cave, away, 99_999, GROTTO_WALLS, () => false).render(1, GROTTO.x, GROTTO.y);
  fs.writeFileSync(`${dir}grotte.json`, JSON.stringify(dump(cave)));
  const distant = new Scene();
  new GrottoView(new Scene(), distant, 0).render(2, 0, 0, 0, 0);
  fs.writeFileSync(`${dir}grotteloin.json`, JSON.stringify(dump(distant)));
});
