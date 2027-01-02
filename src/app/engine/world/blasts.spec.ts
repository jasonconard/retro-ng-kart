import { Scene, Sprite, Vector3 } from "three";
import { Blasts, BlastGround } from "./blasts";

describe("the explosions", () => {
  const ground = (over: Partial<BlastGround> = {}): BlastGround => ({
    x: 100,
    y: -50,
    z: 20,
    along: new Vector3(1, 0, 0),
    across: new Vector3(0, 1, 0),
    up: new Vector3(0, 0, 1),
    rise: () => 0,
    ...over,
  });
  const sprites = (scene: Scene) => {
    const all: Sprite[] = [];
    scene.traverseVisible((one) => {
      if (one instanceof Sprite) {
        all.push(one);
      }
    });
    return all;
  };
  const rock = { word: "KA-BOOM", size: 15, reach: 34 } as const;

  it("runs its smoke along the ground as far as it hits, then goes", () => {
    const scene = new Scene();
    const blasts = new Blasts(scene);
    blasts.add(1000, rock, ground());
    let farthest = 0;
    for (let t = 1000; t < 2400; t += 16) {
      blasts.update(t);
      for (const { position } of sprites(scene)) {
        if (Math.abs(position.z - 20) < 0.01) {
          const far = Math.hypot(position.x - 100, position.y + 50);
          farthest = Math.max(farthest, far);
        }
      }
    }
    expect(farthest).toBeGreaterThan(32);
    expect(farthest).toBeLessThanOrEqual(34.01);
    expect(blasts.count).toBe(0);
    expect(scene.children).toHaveLength(0);
  });

  it("leaves the smoke near the camera out: the player's kart in sight", () => {
    const shown = (eye: { x: number; y: number; z: number } | null) => {
      const scene = new Scene();
      const blasts = new Blasts(scene, () => eye);
      blasts.add(0, rock, ground());
      blasts.update(500);
      return sprites(scene).length;
    };
    expect(shown({ x: 100, y: -84, z: 28 })).toBeLessThan(shown(null));
  });

  it("follows the ground round it, never down a cliff", () => {
    const scene = new Scene();
    const blasts = new Blasts(scene);
    blasts.add(0, rock, ground({ rise: (along) => (along > 0 ? 4 : -300) }));
    blasts.update(700);
    const heights = sprites(scene).map(({ position }) => position.z);
    expect(Math.min(...heights)).toBeGreaterThan(11.9);
  });

  it("keeps a few, the oldest giving its place; a pause moves them on", () => {
    const scene = new Scene();
    const blasts = new Blasts(scene);
    for (let k = 0; k < 9; k++) {
      blasts.add(k, rock, ground());
    }
    expect(blasts.count).toBe(4);
    blasts.shift(5000);
    blasts.update(5100);
    expect(blasts.count).toBe(4);
    blasts.update(9000);
    expect(blasts.count).toBe(0);
    blasts.dispose();
  });
});
