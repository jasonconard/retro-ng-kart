import {
  type BufferGeometry,
  Matrix4,
  Mesh,
  type InstancedMesh,
  Quaternion,
  Scene,
  Vector3,
} from "three";
import type { Racer } from "../../models/racer";
import type { IslandDeck } from "../hub-platforms";
import { HubRiviera } from "./hub-riviera";
import {
  BOATS,
  CAFES,
  DECK,
  ENTRY,
  GATE,
  MOORED,
  PALACE_FOUNTAIN,
  PALMS,
  PAVE,
  QUAY,
  SEA,
  SPUR,
  type Spot,
  type Spot3,
  TUNNEL,
  YACHT,
  YACHT_LAP,
  YACHT_TOP,
  inside,
  quayTop,
  vaultAt,
  yachtAt,
} from "./riviera-layout";
import { RivieraPlan, depthIn } from "./riviera-plan";

/** Ce que la piste garde pour elle : sa chaussée et ses parapets, de part et d'autre */
const ROAD = 48;
/** De la chaussée au plus haut d'un kart et de sa caméra */
const HEAD = 44;

/** Les facettes d'une scène, posées sur la carte : x, y, z de chaque sommet */
function* corners(scene: Scene): Generator<readonly [string, Vector3]> {
  scene.updateMatrixWorld(true);
  const at = new Matrix4();
  const own = new Matrix4();
  const meshes: Mesh[] = [];
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      meshes.push(o);
    }
  });
  for (const mesh of meshes) {
    const many = mesh as Mesh & Partial<InstancedMesh>;
    const p = (mesh.geometry as BufferGeometry).getAttribute("position");
    for (let k = 0; k < (many.isInstancedMesh ? many.count! : 1); k++) {
      at.copy(mesh.matrixWorld);
      if (many.isInstancedMesh) {
        many.getMatrixAt!(k, own);
        at.multiply(own);
      }
      for (let i = 0; i < p.count; i++) {
        const v = new Vector3().fromBufferAttribute(p, i).applyMatrix4(at);
        v.y = -v.y;
        yield [mesh.name, v];
      }
    }
  }
}
const triangles = (scene: Scene) => {
  let count = 0;
  let calls = 0;
  scene.traverse((o) => {
    const mesh = o as Mesh & Partial<InstancedMesh>;
    if (mesh.isMesh) {
      calls++;
      count +=
        (mesh.geometry.getAttribute("position").count / 3) *
        (mesh.isInstancedMesh ? mesh.count! : 1);
    }
  });
  return { count, calls };
};

describe("le Grand Prix Riviera", () => {
  const [near, far] = [new Scene(), new Scene()];
  const riviera = new HubRiviera();
  let plan: RivieraPlan;
  let deck: IslandDeck;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      readFileSync(path: string, encoding: string): string;
    };
    const info = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/island.json", "utf8")
    ) as { decks: IslandDeck[] };
    deck = info.decks.find(({ id }) => id === DECK)!;
    plan = new RivieraPlan(deck.line);
    riviera.show(near, far, 1200, info.decks);
  });

  afterAll(() => riviera.hide());

  it("sans sa piste, rien n'est posé", () => {
    const empty = new HubRiviera();
    const scene = new Scene();
    empty.show(scene, scene, 1200, []);
    expect(empty.shown).toBe(false);
    expect(scene.children).toEqual([]);
    expect(empty.inside(3185, 11_300, 8)).toBe(false);
  });

  it("l'arche est sur la ligne d'arrivée ; la galerie entre ses deux portails", () => {
    const [a, b] = [deck.line[deck.finish!], deck.line[deck.finish! + 1]];
    const { x, y } = plan.gate;
    const line = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    expect(Math.hypot(x - line[0], y - line[1])).toBeLessThan(12);
    const [from, to] = plan.tunnel;
    expect(to - from).toBeGreaterThan(280);
    expect(plan.track.near(...TUNNEL.from).away).toBeLessThan(6);
    expect(plan.track.near(...TUNNEL.to).away).toBeLessThan(6);
    // (la mer est à droite de la course)
    const middle = (from + to) / 2;
    const sea = plan.track.at(middle, 140);
    const land = plan.track.at(middle, -140);
    expect(inside(SPUR, sea.x, sea.y)).toBe(false);
    expect(inside(SPUR, land.x, land.y)).toBe(true);
    for (let off = 0; off <= 52; off += 4) {
      expect(vaultAt(off)).toBeGreaterThan(46);
    }
  });

  it("aucune facette sur la piste, ni devant la caméra, ni dans le saut", () => {
    const bad: string[] = [];
    const [lip, land] = [deck.line.at(-1), deck.line[0]] as Spot3[];
    for (const scene of [near, far]) {
      for (const [name, { x, y, z }] of corners(scene)) {
        if (/sillage|halos|faisceau|yacht/.test(name)) {
          continue;
        }
        const road = plan.track.near(x, y);
        // (les trottoirs de la galerie commencent au pied du parapet)
        if (road.away < ROAD - 0.5 && z > road.z - 1 && z < road.z + HEAD) {
          bad.push(`${name} ${x.toFixed(0)} ${y.toFixed(0)} ${z.toFixed(0)}`);
        }
        if (
          Math.abs(x - ENTRY.x) < ROAD &&
          // (la face du tremplin, habillée : 3 px au plus)
          y > lip[1] + 3 &&
          y < land[1] &&
          z > YACHT_TOP
        ) {
          bad.push(`saut ${name} ${x.toFixed(0)} ${y.toFixed(0)}`);
        }
      }
    }
    expect(bad.slice(0, 8)).toEqual([]);
  });

  it("des facettes valides, dans le budget, peu d'appels", () => {
    for (const scene of [near, far]) {
      let wrong = 0;
      for (const [name, { x, y, z }] of corners(scene)) {
        // (les halos, éteints le jour, sont réduits à rien)
        const lost = !Number.isFinite(x + y + z) && !name.includes("halos");
        wrong += lost ? 1 : 0;
      }
      expect(wrong).toBe(0);
    }
    const [close, away] = [triangles(near), triangles(far)];
    expect(close.count).toBeLessThan(120_000);
    expect(away.count).toBeLessThan(12_000);
    expect(close.calls).toBeLessThan(26);
    expect(away.calls).toBeLessThan(16);
  });

  it("une image n'ajoute rien aux scènes ; de près ou de loin, jamais les deux", () => {
    const before = [near.children.length, far.children.length];
    const facing = new Quaternion();
    for (const [x, y] of [
      [3185, 11_300],
      [2650, 10_900],
      [9000, 9000],
    ]) {
      riviera.render(0.016, x, y, facing);
      const names = (scene: Scene) =>
        scene.children
          .filter((one) => one.visible)
          .map((one) => one.name.replace("-far", ""));
      const shown = names(near).filter((n) => !n.includes("yacht"));
      const hidden = new Set(names(far).filter((n) => !n.includes("yacht")));
      expect(shown.filter((name) => hidden.has(name))).toEqual([]);
    }
    expect([near.children.length, far.children.length]).toEqual(before);
  });

  it("palmiers, réverbères, cafés : sur le quai, hors de la piste, sans se toucher", () => {
    const spots: [string, number, number][] = [
      ...PALMS.map(([x, y]): [string, number, number] => ["palmier", x, y]),
      ...plan.lamps.map(([x, y]): [string, number, number] => ["lampe", x, y]),
      ...plan.planters.map((one): [string, number, number] => [
        "bac",
        one.x,
        one.y,
      ]),
      ...CAFES.flatMap(({ tables }) =>
        tables.map(([x, y]): [string, number, number] => ["table", x, y])
      ),
    ];
    const bad = spots.flatMap(([name, x, y], k) => {
      const where = `${name} ${x.toFixed(0)} ${y.toFixed(0)}`;
      const out: string[] = [];
      if (!inside(QUAY, x, y)) {
        out.push(`${where} hors du quai`);
      }
      if (plan.track.near(x, y).away < 53) {
        out.push(`${where} sur la piste`);
      }
      for (const block of plan.blocks) {
        if (depthIn(block, x, y) > -2) {
          out.push(`${where} dans ${block.name}`);
        }
      }
      for (const [other, px, py] of spots.slice(k + 1)) {
        if (Math.hypot(px - x, py - y) < 7) {
          out.push(`${where} contre ${other}`);
        }
      }
      return out;
    });
    expect(bad).toEqual([]);
    expect(plan.lamps.length).toBeGreaterThan(30);
    expect(plan.planters.length).toBeGreaterThan(10);
  });

  it("les obstacles : hors de la piste, et chacun arrête le kart", () => {
    const { track } = plan;
    for (let s = 0; s < track.long; s += 8) {
      for (const off of [-39, 0, 39]) {
        const { x, y, z } = track.at(s, off);
        const from = track.at(Math.max(0, s - 4), off);
        const kart = { x: from.x, y: from.y, h: z };
        expect(plan.stops(kart, x, y), `${s.toFixed(0)} ${off}`).toBe(false);
      }
    }
    for (const block of plan.blocks) {
      const [mx, my] = [0, 1].map(
        (i) =>
          block.points.reduce((sum, p) => sum + p[i], 0) / block.points.length
      );
      const out = { x: mx - 400, y: my, h: PAVE };
      expect(plan.stops(out, mx, my), block.name).toBe(true);
      // (dedans, on en sort ; au-dessus, on passe)
      const [px, py] = block.points[0];
      const kart = { x: mx, y: my, h: PAVE };
      expect(
        plan.stops(kart, mx + (px - mx) * 0.02, my + (py - my) * 0.02)
      ).toBe(false);
      expect(plan.stops({ ...out, h: block.over + 1 }, mx, my)).toBe(false);
    }
    // Le garde-corps retient au bord du bassin et du large
    for (const [a, b] of plan.rails) {
      const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [nx, ny] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
      const kart = { x: x + nx * 9, y: y + ny * 9, h: PAVE };
      expect(inside(QUAY, kart.x, kart.y)).toBe(true);
      expect(plan.stops(kart, x + nx * 2, y + ny * 2)).toBe(true);
    }
  });

  it("l'accès au paddock est libre, de la route à la piste et aux stands", () => {
    const ways: readonly (readonly Spot[])[] = [
      [
        [3297, 10_854],
        [3270, 10_960],
        [3200, 10_995],
      ],
      [
        [3270, 10_960],
        [3318, 11_060],
        [3318, 11_160],
        [3322, 11_440],
      ],
    ];
    for (const way of ways) {
      for (let k = 1; k < way.length; k++) {
        const [a, b] = [way[k - 1], way[k]];
        for (let n = 1; n <= 40; n++) {
          const at = (t: number): Spot => [
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
          ];
          const [x, y] = at((n - 1) / 40);
          expect(
            plan.stops({ x, y, h: PAVE }, ...at(n / 40)),
            `${x.toFixed(0)} ${y.toFixed(0)}`
          ).toBe(false);
        }
      }
    }
  });

  it("la fontaine du palace arrête le kart, entre la façade et le viaduc", () => {
    const { x, y, r, z } = PALACE_FOUNTAIN;
    const from = { x: x - 40, y, h: z };
    expect(plan.stops(from, x - r + 2, y)).toBe(true);
    expect(plan.stops(from, x - r - 6, y)).toBe(false);
    // (sa vasque sort de l'ombre du tablier)
    expect(plan.track.near(x, y).away).toBeGreaterThan(ROAD + r);
  });

  it("le bord du quai porte le kart jusqu'à l'arête, pas la piste au-dessus", () => {
    expect(quayTop(2758, 11_300, PAVE)).toBe(PAVE);
    expect(quayTop(2900, 11_300, PAVE)).toBeNaN();
    expect(quayTop(3300, 11_600, PAVE)).toBeNaN();
    expect(quayTop(2650, 11_003, 80)).toBeNaN();
    expect(riviera.inside(3185, 11_300, 8.5)).toBe(true);
    expect(riviera.inside(2650, 10_850, 95)).toBe(true);
    expect(riviera.inside(3700, 10_330, 18)).toBe(false);
  });

  /** Les quatre coins d'une coque */
  const hull = (
    x: number,
    y: number,
    way: number,
    long: number,
    beam: number
  ) =>
    [-0.5, -0.25, 0, 0.25, 0.5].flatMap((u) =>
      [-0.5, 0.5].map((v): Spot => {
        const [a, b] = [u * long, v * beam];
        return [
          x + a * Math.cos(way) - b * Math.sin(way),
          y + a * Math.sin(way) + b * Math.cos(way),
        ];
      })
    );

  it("les bateaux amarrés flottent dans le bassin, sans se toucher", () => {
    const hulls = MOORED.map(({ kind, x, y, way }) =>
      hull(x, y, way, BOATS[kind].long, BOATS[kind].beam)
    );
    expect(hulls.length).toBeGreaterThanOrEqual(12);
    hulls.forEach((points, k) => {
      for (const [x, y] of points) {
        expect(inside(QUAY, x, y), `${MOORED[k].kind} ${k}`).toBe(false);
      }
      const box = (n: number) => {
        const [xs, ys] = [0, 1].map((i) => hulls[n].map((p) => p[i]));
        return [
          Math.min(...xs),
          Math.max(...xs),
          Math.min(...ys),
          Math.max(...ys),
        ];
      };
      for (let n = k + 1; n < hulls.length; n++) {
        const [a, b] = [box(k), box(n)];
        const apart = a[1] < b[0] || b[1] < a[0] || a[3] < b[2] || b[3] < a[2];
        expect(apart, `${k} et ${n}`).toBe(true);
      }
    });
  });

  it("les yachts : jamais dans le quai, l'éperon ou un ponton ; sous le saut, bas", () => {
    const at = { x: 0, y: 0, way: 0 };
    const other = { x: 0, y: 0, way: 0 };
    const berths = MOORED.flatMap(({ kind, x, y, way }) =>
      hull(x, y, way, BOATS[kind].long, BOATS[kind].beam)
    );
    let under = 0;
    let turn = 0;
    let last = yachtAt(0, at).way;
    for (let s = 0; s <= YACHT_LAP; s += 5) {
      yachtAt(s, at);
      for (const [x, y] of hull(at.x, at.y, at.way, YACHT.long, YACHT.beam)) {
        expect(inside(QUAY, x, y), `quai ${s}`).toBe(false);
        expect(inside(SPUR, x, y), `éperon ${s}`).toBe(false);
        under += Math.abs(x - ENTRY.x) < 40 ? 1 : 0;
      }
      for (const [x, y] of berths) {
        expect(Math.hypot(x - at.x, y - at.y), `amarré ${s}`).toBeGreaterThan(
          YACHT.beam
        );
      }
      // (un long bateau ne pivote pas sur place : en 5 px, quelques degrés)
      const step = Math.atan2(Math.sin(at.way - last), Math.cos(at.way - last));
      turn = Math.max(turn, Math.abs(step));
      last = at.way;
      yachtAt(s + YACHT_LAP / YACHT.count, other);
      expect(Math.hypot(at.x - other.x, at.y - other.y)).toBeGreaterThan(
        YACHT.long
      );
    }
    expect(under).toBeGreaterThan(0);
    expect(turn).toBeLessThan(0.16);
    let top = 0;
    for (const [name, { z }] of corners(near)) {
      top = name === "riviera-yacht" ? Math.max(top, z) : top;
    }
    expect(top).toBeLessThan(YACHT_TOP);
    expect(top).toBeGreaterThan(SEA + 15);
  });

  it("les lieux d'essai sont libres", () => {
    for (const [name, { x, y, h }] of Object.entries(HubRiviera.spots())) {
      const away = { x: x - 30, y, h } as Racer;
      expect(riviera.blocks(away, x, y), name).toBe(false);
      for (const block of plan.blocks) {
        expect(depthIn(block, x, y), `${name} ${block.name}`).toBeLessThan(-3);
      }
    }
    expect(GATE.clear).toBeGreaterThan(HEAD);
  });

  it("le quai porte jusqu'à son arête, au sud aussi", () => {
    // (là où le relief descend déjà vers l'eau)
    expect(quayTop(2886, 11_885, PAVE)).toBe(PAVE);
    expect(quayTop(2886, 11_900, PAVE)).toBeNaN();
  });

  it("les piles de la ville laissent passer la rue entre leurs colonnes", async () => {
    const { PlatformSet } = await import("../hub-platforms");
    const island = deck as IslandDeck;
    expect(island.columns?.length).toBeGreaterThan(5);
    const floors = new PlatformSet([], [island]);
    for (const n of island.columns!) {
      const pier = island.piers[n];
      const [lx, ly, lz, rx, ry, rz] = pier.slice(3);
      expect(floors.pier(lx, ly, lz)).toBe(true);
      expect(floors.pier(rx, ry, rz)).toBe(true);
      expect(floors.pier((lx + rx) / 2, (ly + ry) / 2, lz)).toBe(false);
    }
  });
});
