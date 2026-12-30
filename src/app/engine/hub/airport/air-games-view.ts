import type { BufferGeometry, Mesh } from "three";
import { CASE_HOME } from "./airport-folk";
import {
  HINGE,
  bagModel,
  caseModel,
  dropModel,
  featherModel,
  flagModel,
  gateModel,
  henModel,
  lidModel,
  lineModel,
} from "./air-models";
import {
  type AirPlay,
  BAG_PLANES,
  DROPS,
  GATES,
  LINE,
  LOADS,
} from "./air-rules";
import { LEVEL, MID } from "./airport-layout";
import { OPENING, SHOW, type Suitcase } from "./suitcase";

/** La valise fugueuse, ses poules, et ce qu'un défi pose sur l'aéroport */

const HENS = 3;
const FEATHERS = 8;
/** Une plume vole (s) ; une valise livrée file jusqu'à l'avion (s) */
const FLOAT = 1.6;
const THROW = 0.7;
const TAU = Math.PI * 2;
/** Sur la tête du pilote : petites, elles ne cachent pas la route */
const ABOARD = 0.45;
/** Au-dessus du sol peint */
const PAINTED = 2.8;
const ease = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

export class AirGamesView {
  play: AirPlay | null = null;
  readonly kart = { x: 0, y: 0, h: 0, rotation: 0 };
  private readonly body: Mesh;
  private readonly lid: Mesh;
  private readonly hens: Mesh[];
  private readonly feathers: Mesh[];
  /** x, y, h, quand (s) */
  private readonly drift = new Float32Array(FEATHERS * 4).fill(-1e6);
  private shed = 0;
  private shedAt = 0;
  private touched = 0;
  private readonly gates: Mesh[];
  private readonly line: Mesh;
  private readonly drops: Mesh[];
  private readonly bags: Mesh[][];
  private readonly flying: Mesh[];
  private given = 0;
  private givenAt = -9;
  private readonly from = { x: 0, y: 0, h: 0 };
  private readonly flag: Mesh;

  constructor(
    add: (model: BufferGeometry) => Mesh,
    private readonly suitcase: Suitcase
  ) {
    this.body = add(caseModel());
    this.lid = add(lidModel());
    const coats = [
      ["#fffdf5", "#e8dcc4"],
      ["#c9783f", "#9c5628"],
      ["#4c4a57", "#33313c"],
    ];
    this.hens = coats.map(([tint, dark]) => add(henModel(tint, dark)));
    const feather = featherModel();
    this.feathers = Array.from({ length: FEATHERS }, () => add(feather));
    const model = gateModel(GATES[0].half, "#ff7a1f");
    this.gates = GATES.map(({ x, y, rotation }) => {
      const mesh = add(model);
      mesh.position.set(x - MID.x, MID.y - y, LEVEL);
      mesh.rotation.z = Math.PI + (rotation * Math.PI) / 180;
      return mesh;
    });
    this.line = add(lineModel(LINE.half));
    this.line.position.set(LINE.x - MID.x, MID.y - LINE.y, LEVEL + PAINTED);
    this.drops = DROPS.map(({ x, y, r }, k) => {
      const mesh = add(dropModel(BAG_PLANES[k].color));
      mesh.position.set(x - MID.x, MID.y - y, LEVEL + PAINTED);
      mesh.scale.set(r, r, 1);
      return mesh;
    });
    const cases = BAG_PLANES.map(({ color, dark }) => bagModel(color, dark));
    // (une par couleur et par place dans la pile : rien à changer en route)
    this.bags = LOADS[0].map(() =>
      cases.map((one) => {
        const mesh = add(one);
        mesh.scale.setScalar(ABOARD);
        return mesh;
      })
    );
    this.flying = cases.map((one) => add(one));
    this.flag = add(flagModel());
  }

  live(time: number) {
    this.runaway(time);
    this.course(time);
    this.piles(time);
    const flag = this.play?.flag;
    this.flag.visible = !!flag;
    if (flag) {
      this.flag.position.set(flag.x - MID.x, MID.y - flag.y, LEVEL);
      this.flag.rotation.z = Math.sin(time * 5) * 0.25;
    }
  }

  // ---- La valise ----

  private runaway(time: number) {
    const { suitcase, body, lid } = this;
    const { at, show, speed, tired } = suitcase;
    // (les cahots de ses petites roues ; essoufflée, elle halète ; en route, elle remue)
    const rush = Math.min(1, speed / 150);
    const puff = tired ? 0.09 * Math.sin(time * 16) : 0;
    const aboard = suitcase.open && suitcase.left === 0;
    const rolling = suitcase.home ? 0.85 : 1.25;
    const size = aboard ? 0.36 : rolling;
    const jolt = aboard ? 0.05 : 0.02 + 0.07 * rush;
    body.position.set(
      at.x - MID.x,
      MID.y - at.y,
      at.h + Math.abs(Math.sin(time * 21)) * 1.1 * rush
    );
    body.rotation.set(
      Math.sin(time * 19) * jolt,
      Math.sin(time * 13) * jolt,
      at.turn
    );
    body.scale.set(size, size, size * (1 + puff));
    let open = 0;
    if (show >= 0) {
      open = ease(show / OPENING) * ease((SHOW - show) / OPENING);
    } else if (Math.sin(time * 2.1) > 0.86) {
      // (fermée, elle s'entrouvre : on jurerait avoir vu un bec)
      open = 0.09;
    }
    lid.rotation.order = "ZYX";
    lid.rotation.set(body.rotation.x, body.rotation.y, body.rotation.z);
    lid.scale.copy(body.scale);
    lid.position.set(HINGE.x, 0, HINGE.z).multiply(body.scale);
    lid.position.applyEuler(body.rotation).add(body.position);
    lid.rotation.y -= open * 1.9;
    this.henhouse(time, open);
    this.plumes(time, rush);
  }

  private henhouse(time: number, open: number) {
    const { show, at } = this.suitcase;
    for (const [k, hen] of this.hens.entries()) {
      hen.visible = show >= 0 && open > 0.2;
      if (!hen.visible) {
        continue;
      }
      // Elles sautent dehors l'une après l'autre, font la ronde, puis rentrent
      const out =
        ease((show - OPENING - k * 0.35) / 0.8) *
        ease((SHOW - OPENING - k * 0.3 - show) / 0.8);
      const a = show * 2.3 + (k / HENS) * TAU;
      const r = 19 + 3 * Math.sin(show * 1.7 + k * 2);
      const seat = (k - 1) * 4.4;
      const [sx, sy] = [-Math.sin(at.turn) * seat, Math.cos(at.turn) * seat];
      const [ox, oy] = [Math.cos(a) * r, Math.sin(a) * r];
      const leap = Math.sin(Math.min(1, out) * Math.PI) * 9;
      const step = Math.abs(Math.sin(time * 14 + k * 2));
      hen.position.set(
        CASE_HOME.x - MID.x + sx + (ox - sx) * out,
        MID.y - CASE_HOME.y + sy + (oy - sy) * out,
        LEVEL + 4 * (1 - out) + leap + step * 1.2
      );
      const seated = at.turn + Math.sin(time * 9 + k) * 0.2;
      hen.rotation.set(0.12 * step, 0, out > 0.5 ? a : seated);
      hen.scale.setScalar(0.8);
    }
  }

  private plumes(time: number, rush: number) {
    const { drift, suitcase } = this;
    const { at, touched } = suitcase;
    // (une touche : un nuage de plumes ; en fuite, une de temps en temps)
    const burst = touched > this.touched ? 5 : 0;
    this.touched = touched;
    const due = rush > 0.6 && time - this.shedAt > 0.5 ? 1 : 0;
    for (let n = 0; n < Math.max(burst, due); n++) {
      const k = (this.shed++ % FEATHERS) * 4;
      drift[k] = at.x + Math.sin(this.shed * 2.4) * 5;
      drift[k + 1] = at.y + Math.cos(this.shed * 2.4) * 5;
      drift[k + 2] = at.h + 12;
      drift[k + 3] = time;
      this.shedAt = time;
    }
    for (const [k, mesh] of this.feathers.entries()) {
      const age = (time - drift[k * 4 + 3]) / FLOAT;
      mesh.visible = age >= 0 && age < 1;
      if (mesh.visible) {
        const sway = Math.sin(age * 9 + k) * 5;
        mesh.position.set(
          drift[k * 4] - MID.x + sway + Math.cos(k * 2.4) * 14 * age,
          MID.y - drift[k * 4 + 1] + Math.sin(k * 2.4) * 14 * age,
          drift[k * 4 + 2] + 14 * Math.sin(age * 2.4) - 10 * age * age
        );
        mesh.rotation.set(sway * 0.12, age * 4 + k, k);
        mesh.scale.setScalar(1.5 * (1 - age * age));
      }
    }
  }

  // ---- Les défis ----

  private course(time: number) {
    const next = this.play?.gate ?? -1;
    for (const [k, mesh] of this.gates.entries()) {
      // (celles d'après aussi : on voit venir la suite du slalom)
      mesh.visible = next >= 0 && k >= next && k < next + 4;
      if (mesh.visible) {
        const beat = k === next ? 1.12 + 0.08 * Math.sin(time * 6) : 0.86;
        mesh.scale.set(1, 1, beat);
      }
    }
    this.line.visible = next >= 0;
  }

  private piles(time: number) {
    const { play, kart, from } = this;
    const bags = play?.bags;
    const given = play?.given ?? 0;
    for (const [k, mesh] of this.drops.entries()) {
      mesh.visible = !!bags;
      if (bags) {
        const { r } = DROPS[k];
        const wide =
          bags[0] === k ? r * (1 + 0.06 * Math.sin(time * 6)) : r * 0.6;
        mesh.scale.set(wide, wide, 1);
      }
    }
    const a = (kart.rotation * Math.PI) / 180;
    const [bx, by] = [
      kart.x - Math.sin(a) - MID.x,
      MID.y - kart.y + Math.cos(a),
    ];
    // (la première à livrer est tout en haut de la pile)
    const count = bags?.length ?? 0;
    for (const [level, row] of this.bags.entries()) {
      const kind = level < count ? bags![count - 1 - level] : -1;
      for (const [k, mesh] of row.entries()) {
        mesh.visible = k === kind;
        if (mesh.visible) {
          const sway = Math.sin(time * 7 + level * 0.8) * 0.1 * (level + 1);
          mesh.position.set(bx + sway, by, kart.h + 5.3 + level * 1.45);
          mesh.rotation.set(0, sway * 0.12, Math.PI + a + level * 0.16);
        }
      }
    }
    if (given > this.given) {
      this.givenAt = time;
      from.x = bx;
      from.y = by;
      from.h = kart.h + 5.3 + count * 1.45;
    }
    this.given = given;
    const t = (time - this.givenAt) / THROW;
    for (const [k, mesh] of this.flying.entries()) {
      mesh.visible = !!bags && k === play?.last && t < 1;
      if (mesh.visible) {
        const plane = BAG_PLANES[k];
        const [px, py] = [plane.x - 30 - MID.x, MID.y - plane.y];
        mesh.position.set(
          from.x + (px - from.x) * t,
          from.y + (py - from.y) * t,
          from.h + (LEVEL + 22 - from.h) * t + 34 * Math.sin(t * Math.PI)
        );
        mesh.rotation.set(t * 7, t * 5, a);
        mesh.scale.setScalar(ABOARD + (1 - ABOARD) * t);
      }
    }
  }
}
