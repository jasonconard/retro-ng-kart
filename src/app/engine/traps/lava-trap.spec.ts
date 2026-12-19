import {
  Camera,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
} from "three";
import { describe, expect, it } from "vitest";
import { Racer } from "../models/racer";
import { lavaLadlePieces, LAVA_WORKS } from "../hub/hub-props";
import {
  BombsTrap,
  BOMB_FLIGHT,
  BOMB_STAGGER,
  eruptionAt,
  eruptionTargets,
  inLadleBand,
  LADLE_MODEL,
  LADLE_POUR,
  LADLE_TILT,
  LADLE_WARN,
  ladleBand,
  ladleReach,
  ladleState,
  LadleTrap,
  onLevel,
  rayLadleBand,
  spoutState,
  SpoutTrap,
} from "./lava-trap";
import { curtainFade } from "./lava-traps";
import { TrapHost, Traps } from "./traps";

/** A ladle over a road heading +x (its left: the map's -y) */
const LADLE: LadleTrap = {
  type: "ladle",
  x: 0,
  y: 0,
  z: 300,
  angle: 0,
  grade: 0,
  half: 52,
  period: 7200,
  phase: 0,
  pours: [-1, 0, 1],
};

const SPOUT: SpoutTrap = {
  type: "spout",
  vent: [0, -70],
  to: [0, -40],
  radius: 22,
  z: 170,
  period: 5400,
  on: 1400,
  phase: 0,
};

const BOMBS: BombsTrap = {
  type: "bombs",
  vent: [0, 0],
  top: 206,
  mouth: 26,
  targets: [100, 0, 170, 110, 0, 170, 0, 100, 300],
  zones: [2, 1],
  period: 8000,
  phase: 3000,
};

describe("Lava Works' dangers: their logic", () => {
  it("draws the ladle the factory's model has (its tilt axis, its lip)", () => {
    expect(LADLE_MODEL.legs).toBe(LAVA_WORKS.ladle.legs);
    expect(LADLE_MODEL.beam).toBe(LAVA_WORKS.ladle.beam);
    expect([...LADLE_MODEL.pivot]).toEqual([...LAVA_WORKS.ladle.pivot]);
    expect([...LADLE_MODEL.lip]).toEqual([...LAVA_WORKS.ladle.lip]);
    const { portal, pot } = lavaLadlePieces();
    expect(portal.getAttribute("position").count).toBeGreaterThan(30);
    expect(pot.getAttribute("position").count).toBeGreaterThan(30);
    // (the pot round its tilt axis: its middle near the origin)
    pot.computeBoundingBox();
    const box = pot.boundingBox!;
    expect(Math.abs((box.min.z + box.max.z) / 2)).toBeLessThan(10);
  });

  it("a ladle warns, tips, pours ~2 s and rights itself, each pour's side in turn", () => {
    expect(ladleState(LADLE, 500).stage).toBe("warning");
    expect(ladleState(LADLE, LADLE_WARN + 100).stage).toBe("tilting");
    const pouring = LADLE_WARN + LADLE_TILT + 100;
    expect(ladleState(LADLE, pouring).stage).toBe("pouring");
    expect(ladleState(LADLE, pouring).tilt).toBe(1);
    expect(LADLE_POUR).toBeGreaterThanOrEqual(1800);
    expect(ladleState(LADLE, 6500).stage).toBe("idle");
    expect(ladleState(LADLE, pouring).side).toBe(-1);
    expect(ladleState(LADLE, pouring + 7200).side).toBe(0);
    expect(ladleState(LADLE, pouring + 2 * 7200).side).toBe(1);
    expect(ladleState(LADLE, pouring + 3 * 7200).side).toBe(-1);
  });

  it("pours on a band ahead of its portal, half the road or all of it", () => {
    const along = ladleReach().along;
    expect(along).toBeGreaterThan(30);
    expect(ladleReach(0).along).toBeLessThan(along);
    // (the left half: the map's -y, heading +x)
    expect(inLadleBand(LADLE, -1, along, -30)).toBe(true);
    expect(inLadleBand(LADLE, -1, along, 30)).toBe(false);
    expect(inLadleBand(LADLE, 1, along, 30)).toBe(true);
    expect(inLadleBand(LADLE, 0, along, 30)).toBe(true);
    expect(inLadleBand(LADLE, 0, along, -30)).toBe(true);
    expect(inLadleBand(LADLE, 0, along + 40, 0)).toBe(false);
    expect(inLadleBand(LADLE, 0, 0, 0)).toBe(false);
    // (a kart driving on the right half crosses no left pour)
    expect(rayLadleBand(LADLE, -1, [-100, 30], [1, 0])).toBeNull();
    expect(rayLadleBand(LADLE, 1, [-100, 30], [1, 0])).not.toBeNull();
    // (its band on a slope: its height ahead)
    expect(ladleBand({ ...LADLE, grade: 0.1 }, 0).z).toBeCloseTo(
      300 + 0.1 * along
    );
  });

  it("burns the karts on its level only", () => {
    expect(onLevel(300, 300)).toBe(true);
    expect(onLevel(305, 300)).toBe(true);
    // (flying over it, a deck far over or under it)
    expect(onLevel(310, 300)).toBe(false);
    expect(onLevel(170, 300)).toBe(false);
    expect(onLevel(Number.NaN, 300)).toBe(false);
  });

  it("a spout warns, then spurts a while", () => {
    expect(spoutState(SPOUT, 200).firing).toBe(true);
    expect(spoutState(SPOUT, 3000).firing).toBe(false);
    expect(spoutState(SPOUT, 5000).warning).toBeGreaterThan(0);
  });

  it("the chimney's eruptions: one bomb a zone, each zone's next target in turn", () => {
    expect(eruptionAt(BOMBS, 0)).toBe(-1);
    expect(eruptionAt(BOMBS, 3000)).toBe(0);
    expect(eruptionAt(BOMBS, 11_500)).toBe(1);
    expect(eruptionTargets(BOMBS, 0)).toEqual([
      [100, 0, 170],
      [0, 100, 300],
    ]);
    expect(eruptionTargets(BOMBS, 1)).toEqual([
      [110, 0, 170],
      [0, 100, 300],
    ]);
    expect(BOMB_FLIGHT).toBeGreaterThan(BOMB_STAGGER);
  });

  it("runs in the traps: a kart under a pour spins out, an AI waits before it", () => {
    let hits = 0;
    const host: TrapHost = {
      heightAt: () => 150,
      isWall: () => false,
      hit: () => {
        hits++;
        return true;
      },
      hopHeight: () => 0,
      active: () => true,
      sound: () => undefined,
    };
    const traps = new Traps(new Scene(), [LADLE, SPOUT, BOMBS], host);
    const along = ladleReach().along;
    const kart = {
      x: along,
      y: -30,
      h: 300,
      outAt: -1,
      fallStart: -1,
    } as unknown as Racer;
    const pouring = LADLE_WARN + LADLE_TILT + 500;
    traps.tick(10_000, pouring, [kart], kart);
    expect(hits).toBe(1);
    // (on the other half: spared)
    kart.y = 30;
    traps.tick(10_016, pouring + 16, [kart], kart);
    expect(hits).toBe(1);
    traps.render(10_020, pouring + 20, [kart]);
    traps.dispose();
  });

  it("fades a pour's curtain for a camera in it or near it, whole from afar", () => {
    expect(curtainFade(0)).toBeLessThan(0.15);
    expect(curtainFade(30)).toBeGreaterThan(curtainFade(15));
    expect(curtainFade(80)).toBe(1);
    const host: TrapHost = {
      heightAt: () => 150,
      isWall: () => false,
      hit: () => true,
      hopHeight: () => 0,
      active: () => true,
      sound: () => undefined,
    };
    const scene = new Scene();
    const traps = new Traps(scene, [LADLE], host);
    const pouring = LADLE_WARN + LADLE_TILT + 500;
    traps.render(10_000, pouring, []);
    let curtain: Mesh | undefined;
    scene.traverse((o) => {
      if (o instanceof Mesh && o.visible && o.geometry.index?.count === 6) {
        curtain = o;
      }
    });
    expect(curtain).toBeDefined();
    const material = curtain!.material as MeshBasicMaterial;
    const whole = material.opacity;
    const seen = (x: number) => {
      const camera = new PerspectiveCamera();
      camera.position.set(x, 0, 312);
      camera.updateMatrixWorld();
      curtain!.onBeforeRender(
        ...([undefined, scene, camera as Camera] as unknown as Parameters<
          Mesh["onBeforeRender"]
        >)
      );
      return material.opacity;
    };
    // (the chase camera inside it, behind the kart it burns: nearly clear)
    expect(seen(ladleReach().along)).toBeLessThan(whole * 0.15);
    expect(seen(ladleReach().along - 300)).toBeCloseTo(whole, 5);
    traps.dispose();
  });
});
