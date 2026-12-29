import { AnimationClip, Mesh, MeshBasicMaterial } from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { node } from "../../ai/testing/circuit-files";
import { allThemes } from "../challenges/theme-courses";
import { actAt } from "../challenges/lantern-thief";
import {
  type KartParts,
  RollingKart,
  WHEEL_RADIUS,
  buildKart,
  mountOf,
} from "./champion-karts";
import { FOLK_SPECIES, type FolkSpecies } from "./folk-models";
import { Puppet } from "./puppet";

async function model(name: string): Promise<GLTF> {
  const { fs } = await node();
  const raw = fs.readFileSync(
    `src/assets/models/${name}.glb`
  ) as unknown as Uint8Array;
  const bytes = new Uint8Array(raw.length);
  bytes.set(raw);
  return new Promise((done, failed) => {
    new GLTFLoader().parse(bytes.buffer, "", done, failed);
  });
}

const COAT = { body: "#204080", dark: "#102040", hat: "#e0b020" };
const kart = async (id: string, species: FolkSpecies = "human") => {
  const { vehicle, wheel } = mountOf(id);
  return buildKart(
    await model(`${vehicle}-eco`),
    await model(`wheel-${wheel}-eco`),
    COAT,
    species,
    WHEEL_RADIUS[wheel]
  );
};

describe("les karts des champions", () => {
  const racers = allThemes().filter((t) => t.id.startsWith("duel-"));

  it("chaque champion a un vrai véhicule, posé au sol, à la taille du nôtre", async () => {
    expect(racers.length).toBeGreaterThan(10);
    for (const { id } of [...racers, { id: "chase-desert" }, { id: "" }]) {
      const { whole, wheels, hover } = await kart(id);
      whole.computeBoundingBox();
      const { min, max } = whole.boundingBox!;
      expect(min.z, id).toBeGreaterThan(-0.6);
      expect(min.z, id).toBeLessThan(hover ? 4 : 0.6);
      expect(max.y - min.y, id).toBeGreaterThan(9);
      expect(max.y - min.y, id).toBeLessThan(26);
      expect(wheels.length, id).toBeGreaterThanOrEqual(hover ? 0 : 3);
      expect(whole.attributes["position"].count / 3, id).toBeLessThan(7500);
    }
  });

  it("les champions ne roulent pas tous dans le même", () => {
    const seen = new Set(racers.map(({ id }) => mountOf(id).vehicle));
    expect(seen.size).toBeGreaterThanOrEqual(9);
  });

  it("toutes les espèces tiennent au volant", async () => {
    for (const species of FOLK_SPECIES) {
      const { head, neck } = await kart("", species);
      expect(head.attributes["position"].count, species).toBeGreaterThan(30);
      expect(neck.z, species).toBeGreaterThan(3);
    }
  });

  it("ses roues tournent, celles de devant braquent, sa caisse penche", async () => {
    const parts: KartParts = await kart("duel-ville");
    const plain = new Mesh().geometry;
    const rolling = new RollingKart(new MeshBasicMaterial(), plain);
    rolling.wear(parts);
    let [x, y] = [0, 0];
    for (let i = 0; i < 40; i++) {
      const turn = i * 0.03;
      x -= Math.sin(turn) * 5;
      y += Math.cos(turn) * 5;
      rolling.place(x, y, 0, turn, i / 60);
    }
    const [body, , front] = rolling.root.children;
    expect(body.rotation.y).toBeGreaterThan(0.05);
    expect(front.rotation.z).toBeGreaterThan(0.1);
    expect(front.rotation.x).toBeLessThan(-10);
    rolling.wear(null);
    expect(front.visible).toBe(false);
  });
});

describe("le singe voleur, à squelette", () => {
  it("a tous ses gestes ; à chaque image il reste debout sur le sol", async () => {
    const puppet = new Puppet(
      await model("singe-voleur"),
      new MeshBasicMaterial()
    );
    expect([...puppet.gestures].sort((a, b) => a.localeCompare(b))).toEqual([
      "derriere",
      "galop",
      "joie",
      "nargue",
      "recule",
      "rire",
      "roue",
    ]);
    const { geometry } = puppet.mesh;
    const tall: Record<string, number> = {};
    for (const gesture of puppet.gestures) {
      puppet.play(gesture);
      for (let i = 0; i < 40; i++) {
        puppet.step(1 / 60);
        geometry.computeBoundingBox();
        const { min, max } = geometry.boundingBox!;
        // (il saute et court : jamais dans le sol, jamais plus haut que deux têtes)
        // (la lanterne, au bout de la queue, frôle l'herbe pendant la roue)
        expect(min.z, gesture).toBeGreaterThan(-0.2);
        expect(max.z, gesture).toBeLessThan(1.75);
        tall[gesture] = max.z;
      }
    }
    // (au galop, à quatre pattes : plus bas que debout)
    expect(tall["galop"]).toBeLessThan(tall["nargue"] + 0.2);
    puppet.dispose();
  });

  it("enchaîne son numéro, puis recommence", () => {
    const acts = [
      { gesture: "joie", time: 2 },
      { gesture: "roue", time: 1 },
    ];
    expect(actAt(acts, 1.5)).toMatchObject({ index: 0, since: 1.5 });
    expect(actAt(acts, 2.25)).toMatchObject({ index: 1, since: 0.25 });
    expect(actAt(acts, 3.5)).toMatchObject({ index: 0, since: 0.5 });
  });
});

describe("Wukong, ses gestes", () => {
  it("les deux modèles ont les mêmes ; la frappe garde son temps, l'attente est lente", async () => {
    const [near, far] = await Promise.all([
      model("boss-wukong"),
      model("boss-wukong-far"),
    ]);
    const names = (clips: AnimationClip[]) =>
      clips.map(({ name }) => name).sort((a, b) => a.localeCompare(b));
    expect(names(near.animations)).toEqual(names(far.animations));
    expect(names(near.animations)).toEqual([
      "attente",
      "cast",
      "defeat",
      "hit",
      "idle_cloud",
      "levitate",
      "perch",
      "staff_ready",
      "staff_swing",
      "surf_cloud",
      "tourne_droite",
      "tourne_gauche",
    ]);
    const time = (name: string) =>
      near.animations.find((clip) => clip.name === name)!.duration;
    expect(time("staff_swing")).toBeCloseTo(32 / 24, 1);
    expect(time("attente")).toBeGreaterThan(6);
  });
});
