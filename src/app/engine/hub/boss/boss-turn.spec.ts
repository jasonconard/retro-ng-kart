import { AnimationMixer, Object3D, Vector3 } from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { node } from "../../ai/testing/circuit-files";
import { StepTurner, TURN_FROM } from "./boss-turn";

async function wukong(): Promise<GLTF> {
  const { fs } = await node();
  const raw = fs.readFileSync(
    "src/assets/models/boss-wukong-far.glb"
  ) as unknown as Uint8Array;
  const bytes = new Uint8Array(raw.length);
  bytes.set(raw);
  return new Promise((done, failed) => {
    new GLTFLoader().parse(bytes.buffer, "", done, failed);
  });
}

async function standing() {
  const { scene, animations } = await wukong();
  const holder = new Object3D();
  const upright = new Object3D();
  upright.rotation.x = Math.PI / 2;
  upright.add(scene);
  holder.add(upright);
  const mixer = new AnimationMixer(scene);
  const idle = animations.find(({ name }) => name === "attente")!;
  mixer.clipAction(idle).play();
  mixer.update(0);
  const turner = StepTurner.of(scene, mixer, animations, idle)!;
  const feet = ["footL", "footR"].map((name) => scene.getObjectByName(name)!);
  const head = scene.getObjectByName("head")!;
  const step = (want: number) => {
    holder.rotation.z = turner.step(1 / 60, holder.rotation.z, want);
    holder.updateMatrixWorld(true);
    return feet.map((foot) => foot.getWorldPosition(new Vector3()));
  };
  return { holder, turner, step, head };
}

describe("Wukong se tourne à petits pas", () => {
  it.each([1.04, -1.04, 2.9])(
    "de %d rad : un pied au moins reste planté, et il finit face au kart",
    async (want) => {
      const { holder, turner, step } = await standing();
      let last = step(0);
      let [worst, highest] = [0, 0];
      for (let i = 0; i < 300; i++) {
        const now = step(want);
        if (turner.stepping) {
          const [a, b] = now.map((p, k) =>
            Math.hypot(p.x - last[k].x, p.y - last[k].y)
          );
          worst = Math.max(worst, Math.min(a, b));
          highest = Math.max(highest, Math.abs(now[0].z - now[1].z));
        }
        last = now;
      }
      // (m par image : 5 m de haut, il glissait de 3 à 6 cm)
      expect(worst).toBeLessThan(0.02);
      expect(highest).toBeGreaterThan(0.1);
      expect(turner.stepping).toBe(false);
      expect(Math.abs(want - holder.rotation.z)).toBeLessThan(TURN_FROM);
    }
  );

  it("un petit écart : la tête suffit, les pieds ne bougent pas", async () => {
    const { holder, turner, step, head } = await standing();
    const facing = () =>
      new Vector3(0, 0, 1).transformDirection(head.matrixWorld);
    const other = await standing();
    for (let i = 0; i < 60; i++) {
      step(0.35);
      other.step(0);
    }
    expect(turner.stepping).toBe(false);
    expect(holder.rotation.z).toBe(0);
    const still = new Vector3(0, 0, 1).transformDirection(
      other.head.matrixWorld
    );
    expect(facing().angleTo(still)).toBeGreaterThan(0.2);
  });
});
