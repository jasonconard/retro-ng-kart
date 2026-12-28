import {
  Euler,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from "three";
import { HubQuests, QuestMarks } from "./hub-quests";
import { REAR } from "./quest-burden";
import { DEFLATES, RIDES, ROPE } from "./quest-ride";
import type { QuestThing } from "./quest-table";

/** Un kart qui roule vers l'est, puis s'arrête : ce qui le suit, image par image */
describe("ce qu'on transporte", () => {
  const GROUND = 40;
  const make = (heightAt: (x: number, y: number) => number = () => GROUND) => {
    const view = new HubQuests(
      new Object3D(),
      new MeshBasicMaterial(),
      heightAt,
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

  /** Le milieu de la roue (son modèle : à `size` de haut) et son point le plus bas */
  const wheelOf = (mesh: Mesh, size: number) => {
    mesh.updateMatrix();
    const centre = new Vector3(0, 0, size).applyMatrix4(mesh.matrix);
    return { centre, bottom: centre.z - size * mesh.scale.x };
  };

  it("le fromage est accroché au flanc du kart : il tourne, sans s'en éloigner", () => {
    const { kart, ride } = make();
    ride("cheese", 0.5, 0);
    const turns = new Set<string>();
    ride("cheese", 2, 300, (list) => {
      const { centre, bottom } = wheelOf(main(list), RIDES.cheese.size!);
      // (vers l'est : sa droite est au sud)
      expect(centre.x - kart.x).toBeCloseTo(-0.5, 3);
      expect(centre.y).toBeCloseTo(-3.7, 3);
      // (posé sur la route telle qu'elle est dessinée)
      expect(bottom).toBeCloseTo(GROUND + 1.2, 3);
      turns.add(main(list).quaternion.y.toFixed(1));
    });
    expect(turns.size).toBeGreaterThan(8);
  });

  it("dans un dévers, le sol qui monte le soulève : il ne s'y enfonce pas", () => {
    // (le sol monte vers le sud, du côté de la roue)
    const slope = 0.4;
    const { ride } = make((_, y) => GROUND + y * slope);
    ride("cheese", 1, 0);
    ride("cheese", 2, 300, (list) => {
      const { centre, bottom } = wheelOf(main(list), RIDES.cheese.size!);
      expect(bottom).toBeGreaterThan(GROUND + 1.2 - centre.y * slope - 0.05);
    });
  });

  it("il a la pose du kart dessiné : sa pente, son dérapage, sa taille", () => {
    const { view, ride } = make();
    const pose = new Matrix4().compose(
      new Vector3(500, -200, 77),
      new Quaternion().setFromEuler(new Euler(1.2, 0.3, 0.8)),
      new Vector3(0.1, 0.1, 0.1)
    );
    view.kartFrame = (out) => {
      out.copy(pose);
      return true;
    };
    ride("cheese", 1, 0, (list) => {
      const { centre } = wheelOf(main(list), RIDES.cheese.size!);
      const local = centre.applyMatrix4(pose.clone().invert());
      expect(local.x).toBeCloseTo(-3.7, 2);
      expect(local.z).toBeCloseTo(-0.5, 2);
      expect(main(list).scale.x).toBeCloseTo(0.033, 3);
    });
  });

  it("le nuage reste au-dessus du kart, et n'arrose que lui", () => {
    const { kart, ride } = make();
    ride("cloud", 2, 0);
    for (const speed of [0, 380, -100]) {
      ride("cloud", 1, speed, (list) => {
        const cloud = main(list);
        const over = cloud.position.z - kart.h;
        expect(over).toBeGreaterThan(7);
        expect(over).toBeLessThan(11);
        expect(Math.abs(cloud.position.x - kart.x)).toBeLessThan(3);
        const drops = list.filter((mesh) => mesh !== cloud);
        expect(drops).toHaveLength(4);
        for (const { position } of drops) {
          expect(position.z).toBeGreaterThan(kart.h + 1);
          expect(position.z).toBeLessThanOrEqual(cloud.position.z);
          expect(Math.abs(position.x - kart.x)).toBeLessThan(5);
        }
      });
    }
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

  it("l'enclume cabre le kart, saute sur les bosses et retombe en sonnant", () => {
    // (une route plate, puis un dos d'âne tous les 300 px)
    const { view, kart, shown, ride } = make();
    const hits: number[] = [];
    view.burden.onHit = (force) => hits.push(force);
    ride("anvil", 2, 0);
    expect(hits).toHaveLength(0);
    const rest = main(shown()).position.z;
    expect(view.burden.rear).toBeCloseTo(REAR, 2);
    // (lancé sur du plat : les ornières, doucement)
    ride("anvil", 3, 200);
    expect(hits.length).toBeGreaterThan(1);
    const soft = Math.max(...hits);
    hits.length = 0;
    // (un vrai saut : elle décolle plus haut que lui, le nez se lève en retombant)
    let [high, nose] = [0, 0];
    for (let k = 0; k < 90; k++) {
      kart.h = GROUND + Math.max(0, 12 * Math.sin((k / 45) * Math.PI));
      ride("anvil", 1 / 60, 200, (list) => {
        high = Math.max(high, main(list).position.z - rest - (kart.h - GROUND));
        nose = Math.max(nose, view.burden.rear);
      });
    }
    expect(high).toBeGreaterThan(1.5);
    expect(high).toBeLessThan(8);
    expect(nose).toBeGreaterThan(REAR + 0.03);
    expect(nose).toBeLessThan(0.55);
    expect(Math.max(...hits)).toBeGreaterThan(soft);
    // (rendue : le kart retombe sur ses roues)
    ride(null, 0.1, 0);
    expect(view.burden.rear).toBe(0);
  });
});
