import { Mesh, MeshBasicMaterial, Object3D } from "three";
import { HubQuests, QuestMarks } from "./hub-quests";
import { DEFLATES, RIDES, ROPE } from "./quest-ride";
import type { QuestThing } from "./quest-table";

/** Un kart qui roule vers l'est, puis s'arrête : ce qui le suit, image par image */
describe("ce qu'on transporte", () => {
  const GROUND = 40;
  const make = () => {
    const view = new HubQuests(
      new Object3D(),
      new MeshBasicMaterial(),
      () => GROUND,
      () => true
    );
    const kart = { x: 0, h: GROUND, turn: 90 };
    let now = 1000;
    const marks = (thing: QuestThing | null): QuestMarks => ({
      thing,
      x: 0,
      y: 0,
      follows: true,
      turn: kart.turn,
      h: kart.h,
      sign: null,
    });
    const shown = () =>
      view.root.children.filter((mesh) => mesh.visible) as Mesh[];
    /** Tant de secondes à `speed` px/s ; `see` à chaque image */
    const ride = (
      thing: QuestThing | null,
      seconds: number,
      speed: number,
      see: (list: Mesh[]) => void = () => {}
    ) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        now += 1000 / 60;
        kart.x += speed / 60;
        view.update(now, kart.x, 0, marks(thing));
        see(shown());
      }
    };
    return { view, kart, shown, ride };
  };
  const triangles = (mesh: Mesh) =>
    mesh.geometry.getAttribute("position").count / 3;
  /** Le plus gros : l'objet lui-même (la ficelle et les bouffées sont petites) */
  const main = (list: Mesh[]) =>
    [...list].sort((a, b) => triangles(b) - triangles(a))[0];

  it("chacun reste près du kart, à l'arrêt comme à fond, et saute avec lui", () => {
    for (const thing of Object.keys(RIDES) as QuestThing[]) {
      const { kart, shown, ride } = make();
      ride(thing, 1, 0);
      ride(thing, 3, 380, (list) => {
        const mesh = main(list);
        if (mesh) {
          const d = Math.hypot(mesh.position.x - kart.x, mesh.position.y);
          expect(d, thing).toBeLessThan(18);
          expect(mesh.position.z, thing).toBeGreaterThan(GROUND - 1);
        }
      });
      // (téléporté : il est là aussi)
      kart.x += 4000;
      ride(thing, 0.1, 0);
      expect(Math.abs(main(shown()).position.x - kart.x), thing).toBeLessThan(
        18
      );
      kart.h = GROUND + 100;
      ride(thing, 2, 100);
      if (main(shown())) {
        expect(main(shown()).position.z, thing).toBeGreaterThan(GROUND + 90);
      }
    }
  });

  it("Gérard flotte au bout de sa ficelle, jamais plus loin qu'elle", () => {
    const { kart, ride } = make();
    ride("sheep", 2, 0);
    for (const speed of [380, 0, 200, -100]) {
      ride("sheep", 2, speed, (list) => {
        expect(list.length).toBe(2);
        const sheep = main(list);
        const rope = list.find((mesh) => mesh !== sheep)!;
        const d = sheep.position.distanceTo(rope.position);
        expect(d).toBeLessThan(ROPE + 2);
        // (au plus bas, en freinant à fond : jamais dans l'herbe)
        expect(sheep.position.z).toBeGreaterThan(kart.h + 2);
      });
    }
  });

  it("rendu, il se dégonfle, file en zigzag et disparaît", () => {
    const { shown, ride } = make();
    ride("sheep", 2, 0);
    const size = main(shown()).scale.x;
    ride(null, DEFLATES * 0.6, 0);
    expect(shown().length).toBe(1);
    expect(shown()[0].scale.x).toBeLessThan(size * 0.6);
    ride(null, DEFLATES, 0);
    expect(shown()).toEqual([]);
  });

  it("le fromage roule autour de son centre, sans quitter le sol", () => {
    const { ride } = make();
    ride("cheese", 0.5, 0);
    const turns = new Set<number>();
    ride("cheese", 2, 300, (list) => {
      const { rotation } = main(list);
      turns.add(Math.floor(rotation.y));
    });
    expect(turns.size).toBeGreaterThan(20);
  });

  it("la gourde est un mirage : elle s'en va, et revient de l'autre côté", () => {
    const { ride } = make();
    const seen: number[] = [];
    let gone = 0;
    ride("flask", 9, 0, (list) => {
      if (list.length > 0) {
        seen.push(Math.sign(Math.round(list[0].position.y)));
      } else {
        gone++;
      }
    });
    expect(gone).toBeGreaterThan(40);
    expect(new Set(seen.filter(Boolean)).size).toBe(2);
  });
});
