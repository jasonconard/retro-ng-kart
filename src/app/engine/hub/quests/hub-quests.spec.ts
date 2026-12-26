import { Mesh, MeshBasicMaterial, Object3D } from "three";
import type { IslandNpc } from "../island";
import { HubQuests, QuestMarks } from "./hub-quests";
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
    sign: null,
  };
  const shown = () =>
    view.root.children.filter((mesh) => mesh.visible) as Mesh[];

  it("a un modèle par objet, au matériau partagé, léger, la bonne taille", () => {
    const things = new Set(QUESTS.flatMap((q) => (q.thing ? [q.thing] : [])));
    // (et deux « ! » : l'objet, l'habitant)
    expect(view.root.children.length).toBe(things.size + 2);
    for (const mesh of view.root.children as Mesh[]) {
      expect(mesh.material).toBe(material);
      expect(mesh.visible).toBe(false);
      const position = mesh.geometry.getAttribute("position");
      expect(position.count).toBeGreaterThan(30);
      expect(position.count).toBeLessThan(1200);
      mesh.geometry.computeBoundingBox();
      const { min, max } = mesh.geometry.boundingBox!;
      expect(max.z - min.z).toBeGreaterThan(4);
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

  it("le mouton trotte à côté du kart, même s'il se téléporte", () => {
    const marks: QuestMarks = { ...none, thing: "sheep", follows: true };
    for (const x of [0, 30, 90, 200, 5000]) {
      view.update(x, x, 0, marks);
      const [sheep] = shown();
      const d = Math.hypot(sheep.position.x - x, sheep.position.y);
      expect(d, `${x}`).toBeLessThan(50);
      expect(d, `${x}`).toBeGreaterThan(10);
    }
    // (arrêté : sur son flanc, tourné comme lui)
    for (let k = 1; k < 60; k++) {
      view.update(5000 + k * 50, 5000, 0, { ...marks, turn: 90 });
    }
    const [sheep] = shown();
    expect(sheep.position.x).toBeCloseTo(5020, 0);
    expect(sheep.position.y).toBeCloseTo(-22, 0);
    expect(sheep.rotation.z).toBeCloseTo(Math.PI * 1.5, 5);
  });

  it("signale l'habitant qui attend, au-dessus de sa tête", () => {
    const sign = { id: "a", x: 50, y: 60, head: 20 } as IslandNpc;
    view.update(0, 0, 0, { ...none, sign });
    expect(shown().length).toBe(1);
    expect(shown()[0].position.z).toBeGreaterThan(60);
  });
});
