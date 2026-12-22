import { Object3D } from "three";
import { describe, expect, it } from "vitest";
import features from "../../../assets/hub/island1/features.json";
import { Driver } from "../models/driver";
import { Racer } from "../models/racer";
import { Difficulty } from "../models/rules";
import { AntiGravityRibbon, AntiGravitySection } from "../world/antigravity";
import { HubAntiGravity } from "./hub-antigravity";

/**
 * La Station orbitale : la physique reste sur la bande plate, mais un virage relevé
 * porte le kart. Sans toucher la direction, il reste sur la route d'un bout à l'autre
 * de chaque ruban, au lieu d'être déporté vers l'extérieur.
 */
const station = features.circuits.find((c) => c.id === "orbital-station")!;
const ribbons = station.antiGravity as unknown as AntiGravityRibbon[];
const HALF = 40;

/** Le plus grand écart à l'axe d'un kart lâché sur un ruban, direction au neutre */
function driftOf(ribbon: AntiGravityRibbon, speed: number, aside = 0): number {
  const walls = new HubAntiGravity(
    new Object3D(),
    ribbons as AntiGravitySection[],
    () => 0,
    null
  );
  const pts = ribbon.points;
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3, speed: 3 } } as Driver,
    rotation: 0,
    difficulty: Difficulty.cc100,
  });
  const way = Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
  racer.x = racer.prevX = pts[0][0] + Math.cos(way) * aside;
  racer.y = racer.prevY = pts[0][1] - Math.sin(way) * aside;
  racer.rotation = racer.heading = (way * 180) / Math.PI;
  racer.speed = speed;
  let worst = 0;
  let near = 0;
  for (let k = 0; k < 4000 && near < pts.length - 2; k++) {
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    const a = (racer.heading * Math.PI) / 180;
    racer.x += Math.sin(a) * speed;
    racer.y += Math.cos(a) * speed;
    // (sa place le long, cherchée vers l'avant : la spirale se referme sur elle-même)
    let off = Infinity;
    for (let i = near; i < Math.min(near + 6, pts.length); i++) {
      const d = Math.hypot(pts[i][0] - racer.x, pts[i][1] - racer.y);
      if (d < off) {
        off = d;
        near = i;
      }
    }
    racer.h = pts[near][2];
    walls.settle(racer, () => true);
    worst = Math.max(worst, off);
    if (off > 400) {
      break;
    }
  }
  walls.dispose();
  return worst;
}

describe("la Station orbitale : les rubans portent le kart", () => {
  ribbons.forEach((ribbon, n) => {
    it(`garde sur la route un kart sans direction (ruban ${n + 1})`, () => {
      for (const speed of [1.5, 3, 5]) {
        expect(driftOf(ribbon, speed)).toBeLessThan(HALF / 2);
      }
    });
  });
});
