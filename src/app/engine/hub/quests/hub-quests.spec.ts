import { Mesh, MeshBasicMaterial, Object3D } from "three";
import type { IslandNpc } from "../island";
import { LowPolyBuilder } from "../../world/lowpoly";
import { HubQuests, QuestMarks } from "./hub-quests";
import { QUEST_MODELS, RIDING_MODELS } from "./quest-models";
import { RIDES } from "./quest-ride";
import { QUESTS, QuestThing } from "./quest-table";

describe("les petites quêtes : ce qui se dessine", () => {
  const material = new MeshBasicMaterial();
  const parent = new Object3D();
  const view = new HubQuests(
    parent,
    material,
    () => 40,
    () => true
  );
  const none: QuestMarks = {
    thing: null,
    x: 0,
    y: 0,
    follows: false,
    turn: 0,
    h: 40,
    sign: null,
  };
  const shown = () =>
    view.root.children.filter((mesh) => mesh.visible) as Mesh[];

  it("a un modèle par objet, au matériau partagé, léger, la bonne taille", () => {
    const things = new Set(QUESTS.flatMap((q) => (q.thing ? [q.thing] : [])));
    expect(Object.keys(QUEST_MODELS).sort()).toEqual([...things].sort());
    expect(Object.keys(RIDES).sort()).toEqual([...things].sort());
    // (rien d'autre à compiler que le matériau des parcours)
    for (const mesh of view.root.children as Mesh[]) {
      expect(mesh.material).toBe(material);
      expect(mesh.visible).toBe(false);
    }
    const draws = [
      ...Object.values(QUEST_MODELS),
      ...Object.values(RIDING_MODELS),
    ];
    for (const draw of draws) {
      const b = new LowPolyBuilder(() => 0, 29);
      draw(b);
      const mesh = b.mesh()!;
      const position = mesh.geometry.getAttribute("position");
      expect(position.count).toBeGreaterThan(30);
      expect(position.count).toBeLessThan(2000);
      mesh.geometry.computeBoundingBox();
      const { min, max } = mesh.geometry.boundingBox!;
      // (un tapis déroulé est plat, mais long)
      expect(Math.max(max.x - min.x, max.z - min.z)).toBeGreaterThan(4);
      expect(max.z - min.z).toBeLessThan(18);
      expect(min.z).toBeGreaterThan(-1);
    }
  });

  it("montre l'objet et son « ! » à sa place, près du kart seulement", () => {
    for (const thing of ["broom", "gear", "sheep"] as QuestThing[]) {
      view.update(0, 100, 100, { ...none, thing, x: 300, y: 500 });
      const [mesh, finger] = shown();
      expect(shown().length, thing).toBe(2);
      expect([mesh.position.x, mesh.position.y]).toEqual([300, -500]);
      expect(mesh.position.z).toBeGreaterThanOrEqual(40);
      expect(finger.position.z).toBeGreaterThan(mesh.position.z + 10);
    }
    view.update(0, 100, 100, { ...none, thing: "broom", x: 9000, y: 500 });
    expect(shown()).toEqual([]);
    view.update(0, 100, 100, null);
    expect(shown()).toEqual([]);
  });

  it("un farceur se sauve en trois bonds, sans se téléporter", () => {
    const at = (now: number, x: number) => {
      view.update(now, 100, 100, { ...none, thing: "broom", x, y: 200 });
      return shown()[0].position.clone();
    };
    at(10_000, 300);
    expect(at(10_100, 300).x).toBe(300);
    expect(at(10_200, 460).x).toBe(300);
    const middle = at(10_600, 460);
    expect(middle.x).toBeGreaterThan(330);
    expect(middle.x).toBeLessThan(440);
    expect(at(12_000, 460).x).toBe(460);
  });

  it("signale l'habitant qui attend, au-dessus de sa tête", () => {
    const sign = { id: "a", x: 50, y: 60, head: 20 } as IslandNpc;
    view.update(0, 0, 0, { ...none, sign });
    expect(shown().length).toBe(1);
    expect(shown()[0].position.z).toBeGreaterThan(60);
  });
});
