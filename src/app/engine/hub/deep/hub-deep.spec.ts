import { Fog, Group, Mesh, PerspectiveCamera, Scene, Vector3 } from "three";
import { MoveAction } from "../../models/racer";
import type { Racer } from "../../models/racer";
import { DEEP_CHESTS, DEEP_GATES, DEEP_ORIGIN } from "./deep-layout";
import { DEEP_STORAGE_KEY, DeepService } from "./deep.service";
import { DeepNews, HubDeep } from "./hub-deep";

function kart(x: number, y: number): Racer {
  return {
    x,
    y,
    h: 0,
    prevX: x,
    prevY: y,
    prevH: 0,
    rotation: 0,
    prevRotation: 0,
    heading: 0,
    angle: 0,
    speed: 0,
    z: 0,
    zBeforeJump: 0,
    design: { obj: new Group() },
  } as unknown as Racer;
}

function setup() {
  localStorage.removeItem(DEEP_STORAGE_KEY);
  const scene = new Scene();
  scene.fog = new Fog(0xff_ff_ff, 10, 5000);
  const island = new Mesh();
  const already = new Mesh();
  already.visible = false;
  scene.add(island, already);
  const news: DeepNews[] = [];
  const save = new DeepService();
  const deep = new HubDeep(scene, save, (one) => news.push(one));
  const { x, y } = DEEP_GATES[0].sea;
  const player = kart(x + 20, y);
  scene.add(player.design!.obj);
  return { scene, island, already, news, save, deep, player };
}

describe("l'aller et le retour au grand fond", () => {
  it("sans la capacité : prévenu une fois, pas emmené", () => {
    const { deep, player, news } = setup();
    for (let k = 0; k < 200; k++) {
      expect(deep.watch(player, false, true)).toBe(false);
    }
    expect(news).toEqual([{ kind: "locked" }]);
    expect(deep.active).toBe(false);
  });

  it("aspiré, posé au fond, l'île cachée ; remonté par les bulles, l'île rendue", () => {
    const { scene, island, already, deep, player, news } = setup();
    let ticks = 0;
    while (!deep.active && ticks < 300) {
      expect(deep.watch(player, true, true)).toBe(true);
      ticks++;
    }
    expect(ticks).toBeLessThan(80);
    const gate = DEEP_GATES[0];
    expect(player.x).toBeGreaterThan(DEEP_ORIGIN.x);
    expect(player.h).toBeLessThan(-60);
    expect(island.visible).toBe(false);
    expect(player.design!.obj.visible).toBe(true);
    expect(deep.view.group.visible).toBe(true);
    // Conduit tout droit : il avance, il a découvert la zone
    const from = [player.x, player.y];
    for (let k = 0; k < 120; k++) {
      expect(deep.step(player, { [MoveAction.go_forward]: true })).toBeNull();
    }
    expect(Math.hypot(player.x - from[0], player.y - from[1])).toBeGreaterThan(
      60
    );
    expect(news.some((one) => one.kind === "zone")).toBe(true);
    // Une image : la caméra au-dessus du sol, la brume de l'eau
    const camera = new PerspectiveCamera();
    const pose = deep.place(
      player,
      0.5,
      camera,
      new Vector3(),
      {
        spriteBack: 3,
        back: -12,
        height: 8,
        focus: 20,
        eye: null,
        behind: false,
      },
      0.016
    );
    expect(Number.isFinite(pose.angle)).toBe(true);
    expect(camera.position.z).toBeGreaterThan(
      deep.water.floorAt(camera.position.x, -camera.position.y)
    );
    deep.render(player, camera.position, 0.016, 1);
    expect((scene.fog as Fog).far).toBeLessThan(2000);
    // Dans la colonne de bulles : le passage rendu une fois le voile monté
    player.x = DEEP_ORIGIN.x + gate.u;
    player.y = DEEP_ORIGIN.y + gate.v;
    let out = null;
    for (let k = 0; k < 120 && !out; k++) {
      out = deep.step(player, {});
    }
    expect(out).toBe(gate);
    expect(deep.veil).toBe(1);
    deep.leave();
    expect(island.visible).toBe(true);
    expect(already.visible).toBe(false);
    expect((scene.fog as Fog).far).toBe(5000);
    // (posé dans les remous : pas repris aussitôt)
    player.x = gate.sea.x;
    player.y = gate.sea.y;
    expect(deep.watch(player, true, true)).toBe(false);
    player.x += 200;
    deep.watch(player, true, true);
    player.x -= 200;
    expect(deep.watch(player, true, true)).toBe(true);
  });

  it("une course ou un voyage pendant qu'il est aspiré : la descente s'arrête là", () => {
    const { deep, player, island } = setup();
    for (let k = 0; k < 20; k++) {
      deep.watch(player, true, true);
    }
    expect(deep.veil).toBeGreaterThan(0);
    deep.leave();
    expect(deep.veil).toBe(0);
    // (sur la grille d'une course, loin de là)
    player.x += 3000;
    for (let k = 0; k < 200; k++) {
      expect(deep.watch(player, true, true)).toBe(false);
    }
    expect(deep.active).toBe(false);
    expect(deep.veil).toBe(0);
    expect(island.visible).toBe(true);
  });

  it("l'île refaite, le kart dans les remous : pas repris avant d'en être sorti", () => {
    const { deep, player } = setup();
    deep.startAt(player.x, player.y);
    for (let k = 0; k < 200; k++) {
      expect(deep.watch(player, true, true)).toBe(false);
    }
    player.x += 300;
    deep.watch(player, true, true);
    player.x -= 300;
    expect(deep.watch(player, true, true)).toBe(true);
  });

  it("le milieu de son image gardé : posé sur le sable au fond, comme avant sur l'île", () => {
    const { deep, player } = setup();
    player.zBeforeJump = 12;
    deep.put(player, 780, 2560, 0, 10);
    expect(player.zBeforeJump).toBe(12);
    const camera = new PerspectiveCamera();
    const rig = {
      spriteBack: 3,
      back: -12,
      height: 8,
      focus: 20,
      eye: null,
      behind: false,
    };
    deep.place(player, 1, camera, new Vector3(), rig, 0.016);
    expect(
      Math.abs(player.design!.obj.position.z - player.h - 12)
    ).toBeLessThan(0.5);
  });

  it("une sauvegarde chargée entre deux plongées : ses coffres, pas ceux d'avant", () => {
    const { deep, player, save } = setup();
    const chest = DEEP_CHESTS[1];
    const shown = vi.spyOn(deep.view, "setChest");
    save.add("chests", chest.id);
    deep.put(player, 780, 2560, 0);
    expect(shown).toHaveBeenCalledWith(chest.id, true);
    deep.leave();
    save.reset();
    deep.put(player, 780, 2560, 0);
    expect(shown).toHaveBeenLastCalledWith(DEEP_CHESTS.at(-1)!.id, false);
    const of = shown.mock.calls.filter(([id]) => id === chest.id);
    expect(of.at(-1)).toEqual([chest.id, false]);
  });

  it("préparé en approchant, un objet à la fois sur la carte graphique, rien d'un coup", () => {
    const { deep, player } = setup();
    const { group } = deep.view;
    player.x += 1000;
    // (sans la capacité : rien à préparer)
    deep.watch(player, false, true);
    deep.renderSea(player, 0.016);
    expect(deep.view.ready).toBe(false);
    deep.watch(player, true, true);
    const sent = new Set<string>();
    let frames = 0;
    while (!deep.view.warmed && frames < 3000) {
      deep.renderSea(player, 0.016);
      frames++;
      if (group.visible) {
        const drawn = group.children.filter((one) => one.visible);
        expect(drawn).toHaveLength(1);
        expect(drawn[0].frustumCulled).toBe(false);
        sent.add(drawn[0].uuid);
      }
    }
    expect(deep.view.warmed).toBe(true);
    expect(sent.size).toBe(group.children.length);
    expect(group.visible).toBe(false);
    expect(group.children.every((one) => one.visible)).toBe(true);
    // (l'arrivée n'a plus rien à sculpter)
    const build = vi.spyOn(deep.view, "build");
    deep.put(player, 780, 2560, 0);
    expect(build).not.toHaveBeenCalled();
  });

  it("arrivé avant la fin de la préparation : tout est montré", () => {
    const { deep, player } = setup();
    player.x += 1000;
    deep.watch(player, true, true);
    for (let k = 0; k < 5000 && !deep.view.group.visible; k++) {
      deep.renderSea(player, 0.016);
    }
    deep.renderSea(player, 0.016);
    expect(deep.view.warmed).toBe(false);
    deep.put(player, 780, 2560, 0);
    expect(deep.view.group.visible).toBe(true);
    expect(deep.view.group.children.every((one) => one.visible)).toBe(true);
  });

  it("ouvre un coffre une seule fois, gardé d'une partie à l'autre", () => {
    const { deep, player, news } = setup();
    const chest = DEEP_CHESTS[1];
    deep.put(player, chest.u + 8, chest.v, 0, 4);
    for (let k = 0; k < 30; k++) {
      deep.step(player, {});
    }
    expect(news.filter((one) => one.kind === "chest")).toEqual([
      { kind: "chest", coins: chest.coins },
    ]);
    expect(new DeepService().chests().has(chest.id)).toBe(true);
  });

  it("a un lieu pour chaque nom de la console, au clair", () => {
    const { deep, player } = setup();
    for (const name of HubDeep.places) {
      const spot = HubDeep.spot(name);
      expect(spot, name).not.toBeNull();
      deep.put(player, ...spot!);
      expect(deep.water.solid!(player.x, player.y, player.h), name).toBe(false);
    }
    expect(HubDeep.spot("nulle part")).toBeNull();
  });

  it("prépare au chargement les mêmes attributs que ceux dessinés ensuite", () => {
    const { deep, player } = setup();
    const shape = (mesh: Mesh) => {
      const parts = Object.entries(mesh.geometry.attributes).map(
        ([name, one]) => {
          const bytes = (one as { array: { BYTES_PER_ELEMENT: number } }).array;
          return `${name}:${(one as { itemSize: number }).itemSize}:${bytes.BYTES_PER_ELEMENT}:${(one as { normalized: boolean }).normalized}`;
        }
      );
      return parts.sort((a, b) => a.localeCompare(b)).join(" ");
    };
    const ready = new Set(
      deep.samples().children.map((one) => {
        const mesh = one as Mesh;
        return `${(mesh.material as { uuid: string }).uuid} ${shape(mesh)}`;
      })
    );
    deep.put(player, 780, 2560, 0);
    const missing = new Set<string>();
    deep.view.group.traverse((one) => {
      if (one instanceof Mesh) {
        const key = `${(one.material as { uuid: string }).uuid} ${shape(one)}`;
        if (!ready.has(key)) {
          missing.add(shape(one));
        }
      }
    });
    expect([...missing]).toEqual([]);
  });
});
