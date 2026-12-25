import { type BufferGeometry, Mesh, Scene, Vector3 } from "three";
import { HubDecks } from "../hub-decks";
import { GOLF, golfDecks } from "./golf-layout";
import { GolfRound } from "./golf-round";
import { GolfView } from "./golf-view";

/** Copié un instant dans src/app/engine/hub/golf/ : les vraies géométries, pour render.py */
it("dump", async () => {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as any;
  const dir = "/private/tmp/claude-501/s/909561854552/scratchpad/golf/";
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
  const round = new GolfRound();
  round.done[0] = round.done[2] = true;
  const [scene, far] = [new Scene(), new Scene()];
  new GolfView(scene, far, 99_999, round).render(0.1, GOLF.x, GOLF.y, null, null);
  new HubDecks(scene, far, golfDecks(), () => 0, () => 0);
  fs.writeFileSync(`${dir}golf.json`, JSON.stringify(dump(scene)));
  const distant = new Scene();
  new GolfView(new Scene(), distant, 0, round).render(0.1, 0, 0, null, null);
  fs.writeFileSync(`${dir}golfloin.json`, JSON.stringify(dump(distant)));
});
