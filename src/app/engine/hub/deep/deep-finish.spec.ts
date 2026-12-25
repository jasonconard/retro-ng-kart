import { Mesh } from "three";
import { DeepView } from "./deep-view";
import { DeepBuilder, P3 } from "./deep-builder";
import { SIGNS, signAngle } from "./deep-details";
import { DeepGround } from "./deep-ground";
import {
  DEEP_CHESTS,
  DEEP_GATES,
  DEEP_LIFTS,
  DEEP_PATHS,
  DEEP_SIZE,
  DEEP_ZONES,
  DeepSpot,
  GATE_RADIUS,
  MARK_TONES,
  PASSAGE,
  PATH_MARKS,
  VILLAGE_LIFT,
  deepRandom,
  deepZone,
  deepZoneAt,
  shownLifts,
} from "./deep-layout";
import { DEEP_FOLK, DEEP_PAGES } from "./deep-lore";
import { PEARL_RINGS } from "./deep-race";
import { SOWN, deepScatter, footing } from "./deep-scatter";
import {
  DEEP_MODELS,
  addSolids,
  builtRoom,
  deepBuilt,
  wayTurn,
} from "./deep-places";
import { WHALE, whaleAt, whalePush } from "./deep-whale";
import {
  DiveWater,
  diveMotion,
  diveStep,
  noDiveKeys,
} from "../progression/dive";

/** Le grand fond fini : rien en l'air, une raison partout, on trouve et on ressort */

const ground = new DeepGround();
const built = deepBuilt(ground);
const sown = deepScatter(
  ground,
  built.map((one) => ({
    u: one.u,
    v: one.v,
    r: builtRoom(one.kind) * one.scale,
  }))
);
for (const decor of [...built, ...sown]) {
  addSolids(ground, decor);
}
const water: DiveWater = {
  surface: 0,
  floorAt: (x, y) => ground.floorAt(x, y),
  solid: (x, y, h) => ground.solid(x, y, h),
  current: (x, y, h, out) => ground.current(x, y, h, out),
};
const placeOf = (kind: string) => built.filter((one) => one.kind === kind);

function body(u: number, v: number, up: number, way: number) {
  const h = ground.floorAt(u, v) + up;
  return {
    x: u,
    y: v,
    h,
    prevH: h,
    rotation: way,
    heading: way,
    angle: (way * Math.PI) / 180,
    speed: 0,
  };
}

/**
 * Un joueur qui suit des repères : il vise le suivant, tient sa hauteur au-dessus du
 * sol, saute quand il cogne. Rend son temps (s), null : jamais arrivé
 */
function follow(marks: readonly DeepSpot[], up: number, limit = 200) {
  const [from, ...rest] = marks;
  const kart = body(from[0], from[1], up, 0);
  kart.rotation = way(rest[0][0] - from[0], rest[0][1] - from[1]);
  const motion = diveMotion();
  const keys = noDiveKeys();
  let next = 0;
  let lift = 0;
  let bumps = 0;
  for (let tick = 0; tick < limit * 60; tick++) {
    const [u, v] = rest[next];
    if (Math.hypot(u - kart.x, v - kart.y) < 24) {
      next++;
      if (next === rest.length) {
        return { time: tick / 60, bumps, kart };
      }
      continue;
    }
    const gap =
      ((way(u - kart.x, v - kart.y) - kart.rotation + 540) % 360) - 180;
    keys.left = gap > 5;
    keys.right = gap < -5;
    keys.forward = Math.abs(gap) < 70;
    lift--;
    keys.up = lift > 0 || kart.h < ground.floorAt(kart.x, kart.y) + up;
    if (diveStep(kart, motion, keys, water) === "bump") {
      bumps++;
      lift = 50;
    }
  }
  return null;
}
const way = (du: number, dv: number) => (Math.atan2(du, dv) * 180) / Math.PI;

describe("le grand fond, fini", () => {
  it("sème vraiment chaque espèce demandée (les bénitiers et les cheminées aussi)", () => {
    const short: string[] = [];
    for (const [zone, list] of Object.entries(SOWN)) {
      for (const one of list) {
        const placed = sown.filter(
          (d) => d.zone === zone && d.kind === one.kind
        ).length;
        if (placed < one.count * 0.6) {
          short.push(`${zone} ${one.kind} : ${placed}/${one.count}`);
        }
      }
    }
    expect(short).toEqual([]);
  });

  it("pose les rochers au plus bas de leur assise : aucun bord en l'air", () => {
    for (const one of sown) {
      if (["roche", "piton", "cheminee"].includes(one.kind)) {
        const r = 12 * one.scale;
        expect(one.z, `${one.kind} ${one.u}, ${one.v}`).toBeLessThan(
          footing(ground, one.u, one.v, r) + 5
        );
      }
    }
  });

  it("donne une raison d'aller dans chaque zone", () => {
    for (const zone of DEEP_ZONES) {
      const here = (one: { u: number; v: number }) =>
        deepZoneAt(one.u, one.v).id === zone.id;
      expect(
        // (le boyau de la grotte : son coffre, et la grotte au bout)
        zone.id === "boyau" || DEEP_PAGES.some((one) => here(one)),
        zone.id
      ).toBe(true);
      expect(
        [...DEEP_CHESTS, ...DEEP_FOLK].some((one) => here(one)) ||
          zone.id === "carrefour",
        zone.id
      ).toBe(true);
    }
  });

  it("laisse les habitants se promener sans entrer dans un mur", () => {
    for (const one of DEEP_FOLK) {
      const turn = wayTurn(one.way);
      for (let s = -1; s <= 1; s += 0.25) {
        const r = (one.stroll ?? 0) * s;
        const u = one.u - Math.sin(turn) * r;
        const v = one.v - Math.cos(turn) * r;
        const floor = ground.floorAt(u, v);
        expect(
          ground.hit(u, v, floor + one.up + 3),
          `${one.id} ${s}`
        ).toBeNull();
        expect(
          Math.abs(floor - ground.floorAt(one.u, one.v)),
          `${one.id} ${s}`
        ).toBeLessThan(4);
      }
    }
  });

  it("redresse un tuyau sans le vriller", () => {
    const b = new DeepBuilder();
    const line: P3[] = [
      [5, 0, 0],
      [-3, 0, 1],
      [-5, 0, 7],
      [0, 0, 14],
      [4, 0, 23],
      [2, 0, 32],
    ];
    b.tube(line, [2, 2, 2, 2, 2, 2], 8, [1, 1, 1], false);
    const p = b.take()!.getAttribute("position");
    // (une arête qui va d'un anneau au suivant : à peine plus longue que le tronçon)
    for (let k = 0; k < p.count; k += 6) {
      const n = Math.floor(k / 48);
      const long = Math.hypot(...line[n].map((c, i) => c - line[n + 1][i]));
      const edge = Math.hypot(
        p.getX(k + 1) - p.getX(k + 2),
        p.getY(k + 1) - p.getY(k + 2),
        p.getZ(k + 1) - p.getZ(k + 2)
      );
      expect(edge, `tronçon ${n}`).toBeLessThan(long + 2.5);
    }
  });
});

describe("trouver son chemin au grand fond", () => {
  it("le poteau du carrefour : chaque planche vise son chemin, de sa couleur", () => {
    expect(PATH_MARKS).toHaveLength(DEEP_PATHS.length);
    const [post] = placeOf("poteau");
    expect(post.turn).toBeCloseTo(0);
    for (const [k, id] of SIGNS.entries()) {
      expect(PATH_MARKS[k]).toBe(id);
      const zone = deepZone(id);
      const a = signAngle(k);
      const du = zone.u - 1760;
      const dv = zone.v - 1620;
      const off = Math.cos(a) * du - Math.sin(a) * dv;
      expect(off / Math.hypot(du, dv), id).toBeGreaterThan(0.75);
      expect(sown.some((one) => one.kind === `balise-${id}`)).toBe(true);
    }
    expect(new Set(Object.values(MARK_TONES).map(String)).size).toBe(7);
  });

  it("les stèles disent vrai : vers la fosse, puis vers le rideau du passage", () => {
    const [door] = PASSAGE;
    for (const one of placeOf("stele")) {
      const inside = deepZoneAt(one.u, one.v).id === "fosse";
      const [u, v] = inside ? door : [2100, 2520];
      const wanted = Math.atan2(one.v - v, u - one.u);
      const gap = Math.abs(Math.sin((wanted - one.turn) / 2)) * 2;
      expect(gap, `stèle ${one.u}, ${one.v}`).toBeLessThan(0.12);
    }
  });

  it("les seules lueurs roses mènent de la baleine au village, le rideau est rouge", () => {
    const pink = [...built, ...sown].filter((one) => one.kind === "lueur-rose");
    expect(pink.length).toBeGreaterThan(8);
    const trail = [...pink].sort((a, b) => a.u - b.u);
    for (let k = 0; k + 1 < trail.length; k++) {
      expect(
        Math.hypot(trail[k].u - trail[k + 1].u, trail[k].v - trail[k + 1].v)
      ).toBeLessThan(150);
    }
    for (const one of placeOf("ruban-rouge")) {
      expect(Math.hypot(one.u - 2440, one.v - 2594)).toBeLessThan(40);
    }
    expect(placeOf("ruban-rouge")).toHaveLength(3);
  });

  it("d'une zone à sa colonne de bulles : le chemin bleu se suit, on remonte", () => {
    const out = DEEP_PATHS.filter((_, k) => PATH_MARKS[k] === "bulles");
    expect(out).toHaveLength(DEEP_GATES.length);
    for (const [k, path] of out.entries()) {
      const run = follow(path, 14);
      expect(run, DEEP_GATES[k].id).not.toBeNull();
      expect(run!.time).toBeLessThan(25);
      const { u, v } = DEEP_GATES[k];
      expect(Math.hypot(run!.kart.x - u, run!.kart.y - v)).toBeLessThan(
        GATE_RADIUS
      );
    }
  });

  it("un joueur qui suit les balises fait le tour des zones sans rester coincé", () => {
    for (const [k, path] of DEEP_PATHS.entries()) {
      for (const line of [path, [...path].reverse()]) {
        const long = line
          .slice(1)
          .reduce(
            (sum, [u, v], i) =>
              sum + Math.hypot(u - line[i][0], v - line[i][1]),
            0
          );
        const run = follow(line, 26);
        expect(run, `chemin ${k}`).not.toBeNull();
        // (1,25 px par pas : au pire deux fois le temps de croisière)
        expect(run!.time, `chemin ${k}`).toBeLessThan((long / 75) * 2 + 8);
      }
    }
  });

  it("de la baleine au village en suivant les lueurs roses, puis dehors par les bulles", () => {
    const run = follow(
      [
        [2120, 2560],
        [2230, 2590],
        [2340, 2585],
        ...PASSAGE,
        [3060, 2845],
        [3110, 2925],
        [3180, 2965],
        [3240, 2960],
        [VILLAGE_LIFT.u, VILLAGE_LIFT.v],
      ],
      9
    );
    expect(run).not.toBeNull();
    expect(run!.time).toBeLessThan(45);
    expect(deepZoneAt(run!.kart.x, run!.kart.y).id).toBe("village");
  });

  it("la colonne du village : montrée une fois trouvé, hors de la Ronde et des murs", () => {
    expect(shownLifts(new Set())).toEqual(DEEP_GATES);
    expect(shownLifts(new Set(["village", "boyau"]))).toEqual(DEEP_LIFTS);
    const { u, v } = VILLAGE_LIFT;
    for (const ring of PEARL_RINGS) {
      expect(Math.hypot(ring.u - u, ring.v - v)).toBeGreaterThan(60);
    }
    for (let h = deepZone("village").floor + 2; h < -10; h += 10) {
      expect(ground.solid(u, v, h), `${h}`).toBe(false);
    }
  });

  it("sous la voûte du passage, le saut gardé ou non, on avance toujours", () => {
    for (const up of [true, false]) {
      for (let k = 1; k + 1 < PASSAGE.length; k++) {
        const [u, v] = PASSAGE[k];
        for (const aside of [-30, 0, 30]) {
          const roof = ground.roofAt(u, v + aside, ground.floorAt(u, v));
          const h = roof - 9;
          if (ground.solid(u, v + aside, h)) {
            continue;
          }
          const [tu, tv] = PASSAGE[k + 1];
          const kart = { ...body(u, v + aside, 0, 0), h };
          kart.rotation = way(tu - u, tv - v - aside);
          const motion = diveMotion();
          const keys = { ...noDiveKeys(), forward: true, up };
          let best = 0;
          for (let tick = 0; tick < 240; tick++) {
            diveStep(kart, motion, keys, water);
            best = Math.max(best, Math.hypot(kart.x - u, kart.y - v - aside));
          }
          expect(best, `${u}, ${v + aside}, saut ${up}`).toBeGreaterThan(60);
        }
      }
    }
  });

  it("nulle part on ne reste coincé : avancer et sauter en tournant suffit", () => {
    const dice = deepRandom(777);
    const stuck: string[] = [];
    let tried = 0;
    // (le boyau de la grotte se nage dans grotto/grotto.spec.ts)
    const around = built.filter(
      (one) => deepZoneAt(one.u, one.v).id !== "boyau"
    );
    while (tried < 260) {
      // (partout au hasard, puis au cœur de ce qui est bâti)
      const near =
        tried % 2 ? around[Math.floor(dice() * around.length)] : null;
      const u = near ? near.u + (dice() - 0.5) * 150 : dice() * DEEP_SIZE;
      const v = near ? near.v + (dice() - 0.5) * 150 : dice() * DEEP_SIZE;
      const floor = ground.floorAt(u, v);
      if (floor > -40 || ground.solid(u, v, floor + 1)) {
        continue;
      }
      tried++;
      const kart = body(u, v, 1, dice() * 360);
      const motion = diveMotion();
      const keys = noDiveKeys();
      let turning = 0;
      let still = 0;
      let away = 0;
      for (let tick = 0; tick < 60 * 14 && away < 110; tick++) {
        turning--;
        keys.forward = turning <= 0;
        keys.left = turning > 0;
        keys.up = tick % 240 < 150;
        const from = [kart.x, kart.y];
        const bump = diveStep(kart, motion, keys, water) === "bump";
        const moved = Math.hypot(kart.x - from[0], kart.y - from[1]);
        still = keys.forward && moved < 0.2 ? still + 1 : 0;
        if (bump || still > 40) {
          turning = 45;
          still = 0;
        }
        away = Math.hypot(kart.x - u, kart.y - v, (kart.h - floor) * 0.7);
      }
      if (away < 110) {
        stuck.push(`${Math.round(u)}, ${Math.round(v)}`);
      }
    }
    expect(stuck).toEqual([]);
  });
});

describe("la jeune baleine", () => {
  it("nage en eau libre tout au long de sa ronde", () => {
    const at = { u: 0, v: 0, h: 0, turn: 0 };
    for (let t = 0; t < WHALE.lap; t += 0.5) {
      whaleAt(t, at);
      for (let s = -64; s <= 62; s += 14) {
        const u = at.u + Math.cos(at.turn) * s;
        const v = at.v - Math.sin(at.turn) * s;
        expect(at.h - 26, `${t} s : ${u}, ${v}`).toBeGreaterThan(
          ground.floorAt(u, v)
        );
        expect(ground.hit(u, v, at.h - 20), `${t} s`).toBeNull();
      }
      expect(at.h).toBeLessThan(-40);
    }
  });

  it("va dans le sens de sa tête, et l'eau écarte le kart de son chemin", () => {
    const at = whaleAt(20, { u: 0, v: 0, h: 0, turn: 0 });
    const then = whaleAt(20.5, { u: 0, v: 0, h: 0, turn: 0 });
    expect(
      Math.cos(at.turn) * (then.u - at.u) - Math.sin(at.turn) * (then.v - at.v)
    ).toBeGreaterThan(0);
    const flow = { x: 0, y: 0, h: 0 };
    whalePush(at, at.u, at.v + 8, at.h + 20, flow);
    expect(flow.h).toBeGreaterThan(0.6);
    const none = { x: 0, y: 0, h: 0 };
    whalePush(at, at.u + 200, at.v, at.h, none);
    expect(none).toEqual({ x: 0, y: 0, h: 0 });
    // Un kart à fond droit sur elle : dévié, jamais dans son ventre
    const kart = { ...body(0, 0, 0, 0), x: at.u, y: at.v - 160, h: at.h };
    const motion = diveMotion();
    const keys = { ...noDiveKeys(), forward: true, up: true };
    let least = Infinity;
    for (let tick = 0; tick < 400; tick++) {
      diveStep(kart, motion, keys, {
        surface: 0,
        floorAt: () => -500,
        current: (x, y, h, out) => whalePush(at, x, y, h, out),
      });
      const along = Math.max(
        -46,
        Math.min(
          46,
          (kart.x - at.u) * Math.cos(at.turn) -
            (kart.y - at.v) * Math.sin(at.turn)
        )
      );
      least = Math.min(
        least,
        Math.hypot(
          kart.x - at.u - Math.cos(at.turn) * along,
          kart.y - at.v + Math.sin(at.turn) * along,
          kart.h - at.h
        )
      );
    }
    expect(least).toBeGreaterThan(18);
  });
});

it("chaque modèle bâti ou semé existe et se dessine", () => {
  for (const { kind } of [...built, ...sown]) {
    expect(DEEP_MODELS[kind], kind).toBeDefined();
  }
});

it("reste au poids voulu : le total des triangles et des dessins du fond", () => {
  const view = new DeepView();
  while (!view.ready) {
    view.build(0);
  }
  let all = 0;
  for (const one of view.group.children) {
    const shape = (one as Mesh).geometry;
    if (shape) {
      all += (shape.index ?? shape.getAttribute("position")).count / 3;
    }
  }
  // (453 000 avant la finition ; +20 000 pour la Cité engloutie. Ce qu'on dessine à la
  // fois ne bouge pas : 104 000 au plus sur sa route, 106 000 au carrefour ; +6 000 pour le boyau de la grotte, à part dans son coin)
  expect(all).toBeLessThan(406_000);
  expect(view.group.children.length).toBeLessThan(290);
});
