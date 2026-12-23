import {
  Fn,
  If,
  abs,
  attribute,
  clamp,
  float,
  floor,
  fract,
  fwidth,
  length,
  max,
  min,
  mix,
  normalize,
  select,
  smoothstep,
  step,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Node, NodeBuilder } from "three/webgpu";
import { DECK_LOOK } from "../hub-deck-look";
import type { HubLitExtra } from "../hub-node-materials";

/*
 * Le dessus des tabliers au pixel (hub-decks.ts) : des planches à l'échelle (une
 * planche ~30 cm, world_scale.py : 3,5 px le mètre), des plaques de métal rivetées,
 * l'usure des roues, les bandes de bord. L'attribut `hubDeck` (vec4) : le long et en
 * travers (px), la demi-largeur, l'aspect (hub-deck-look.ts DECK_LOOK ; 0 : la couleur
 * des sommets seule, les garde-corps et les piles ; négatif : la normale de la plaque
 * à la place des trois premiers, une route tordue). Comme hub-road.tsl.ts : aucun
 * triangle ni texture, chaque trait adouci sur un pixel et fondu en sa teinte moyenne
 * quand un pixel le dépasse.
 */

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

const rgb = (hex: number) =>
  vec3(
    ((hex >> 16) & 255) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255
  ) as unknown as V3;

/** Une planche en travers : sa largeur le long, sa longueur en travers (px) */
const PLANK = { wide: 1.15, long: 21, joint: 0.08 };
/** Une plaque de métal : le long, en travers (px) ; ses rivets : leur pas, leur rayon */
const PLATE = { along: 12, across: 9, joint: 0.13, rivet: 1.5, radius: 0.22 };
/** La bande de bord : de la demi-largeur moins `from` à moins `to` (px) */
const EDGE = { from: 5, to: 1.4 };
/** Une travée : une ligne plus sombre tous les tant de px (la poutre dessous) */
const BAY = 16;

/** Un nombre par case (0..1), le même à chaque image */
function hash(cell: V2, seed: number): F {
  const p = fract(
    vec3(cell.x, cell.y, cell.x)
      .mul(vec3(0.1031, 0.103, 0.0973))
      .add(seed)
  ).toVar();
  p.addAssign(p.dot(p.yzx.add(33.33)));
  return fract(p.x.add(p.y).mul(p.z)) as unknown as F;
}

/** Un bruit doux (0..1) : des taches d'usure larges d'une case */
function patches(at: V2, seed: number): F {
  const cell = floor(at).toVar() as unknown as V2;
  const f = fract(at).toVar();
  const s = f.mul(f).mul(vec2(3).sub(f.mul(2)));
  const corner = (x: number, y: number) =>
    hash(cell.add(vec2(x, y)) as unknown as V2, seed);
  return mix(
    mix(corner(0, 0), corner(1, 0), s.x),
    mix(corner(0, 1), corner(1, 1), s.x),
    s.y
  ) as unknown as F;
}

/** 1 sur un trait à moins de `half` px, adouci sur un pixel, sa part quand il est fin */
function stroke(distance: F, half: number, px: F): F {
  return clamp(float(half).sub(distance).div(px).add(0.5), 0, 1).mul(
    min(float(half * 2).div(px), 1)
  ) as unknown as F;
}

/** La distance (px) à la ligne la plus proche d'un pas `step` */
function toLine(at: F, pitch: number): F {
  return float(0.5)
    .sub(abs(fract(at.div(pitch)).sub(0.5)))
    .mul(pitch) as unknown as F;
}

/**
 * Un plancher de planches en travers de la route : `base` leur couleur, `along` et
 * `across` en px. Une teinte par planche, leurs joints, une travée tous les BAY px,
 * le bois usé et éclairci là où roulent les karts, des taches sombres
 */
export function plankLook(base: V3, along: F, across: F, half: F): V3 {
  const pxS = max(fwidth(along), 0.001).toVar() as unknown as F;
  const pxD = max(fwidth(across), 0.001).toVar() as unknown as F;
  const row = floor(along.div(PLANK.wide)).toVar();
  const shift = hash(vec2(row, 7) as unknown as V2, 0.37).mul(PLANK.long);
  const run = across.add(shift).toVar() as unknown as F;
  const cell = vec2(row, floor(run.div(PLANK.long))) as unknown as V2;
  // (de loin, une planche n'est plus qu'une part de sa teinte moyenne)
  const near = float(1)
    .sub(smoothstep(0.35, 1.1, pxS))
    .toVar();
  const tint = mix(0.5, hash(cell, 0.11), near);
  const group = hash(vec2(floor(along.div(BAY / 2)), 3) as unknown as V2, 0.23);
  const worn = patches(
    vec2(along.div(34), across.div(13)) as unknown as V2,
    0.61
  ).toVar();
  const tread = float(1).sub(
    smoothstep(half.mul(0.45), half.mul(0.8), abs(across))
  );
  const col = base
    .mul(tint.mul(0.34).add(0.8))
    .mul(group.mul(0.08).add(0.96))
    .mul(float(1).add(tread.mul(worn).mul(0.2)))
    .mul(float(1).sub(smoothstep(0.62, 0.86, worn.oneMinus()).mul(0.16)));
  const joints = max(
    stroke(toLine(along, PLANK.wide), PLANK.joint, pxS),
    stroke(toLine(run, PLANK.long), PLANK.joint, pxD).mul(near)
  );
  const bay = stroke(toLine(along, BAY), 0.3, pxS);
  return col
    .mul(float(1).sub(joints.mul(0.4)))
    .mul(float(1).sub(bay.mul(0.3))) as unknown as V3;
}

/**
 * Des plaques de métal en quinconce : une teinte par plaque, leurs joints et leur
 * arête claire, une rangée de rivets de chaque côté, les traces de roues polies, des
 * taches de rouille
 */
export function plateLook(base: V3, along: F, across: F, half: F): V3 {
  const pxS = max(fwidth(along), 0.001).toVar() as unknown as F;
  const pxD = max(fwidth(across), 0.001).toVar() as unknown as F;
  const px = max(pxS, pxD).toVar();
  const row = floor(along.div(PLATE.along)).toVar();
  const run = across
    .add(fract(row.mul(0.5)).mul(PLATE.across))
    .toVar() as unknown as F;
  const cell = vec2(row, floor(run.div(PLATE.across))) as unknown as V2;
  const tint = hash(cell, 0.17).toVar();
  const lineS = toLine(along, PLATE.along).toVar() as unknown as F;
  const lineD = toLine(run, PLATE.across).toVar() as unknown as F;
  const worn = patches(
    vec2(along.div(30), across.div(11)) as unknown as V2,
    0.43
  ).toVar();
  const tread = float(1).sub(
    smoothstep(half.mul(0.4), half.mul(0.75), abs(across))
  );
  const col = base
    .mul(tint.mul(0.2).add(0.9))
    .mul(float(1).add(tread.mul(worn).mul(0.16)))
    .toVar() as unknown as V3;
  // (la rouille : par taches, au bord des plaques d'abord)
  const rust = smoothstep(
    0.68,
    0.8,
    worn
      .oneMinus()
      .add(float(0.12).mul(float(1).sub(smoothstep(0, 3, min(lineS, lineD)))))
  );
  col.assign(mix(col, rgb(0x7a_4e_34), rust.mul(0.35)));
  // (l'arête claire à côté du joint)
  const edge = max(
    stroke(abs(lineS.sub(0.35)) as unknown as F, 0.12, pxS),
    stroke(abs(lineD.sub(0.35)) as unknown as F, 0.12, pxD)
  );
  col.mulAssign(float(1).add(edge.mul(0.22)));
  const joint = max(
    stroke(lineS, PLATE.joint, pxS),
    stroke(lineD, PLATE.joint, pxD)
  );
  col.mulAssign(float(1).sub(joint.mul(0.55)));
  // (les rivets : le long des joints en travers, à 1 px)
  const spot = length(
    vec2(lineS.sub(1.1), toLine(run.add(PLATE.rivet / 2) as F, PLATE.rivet))
  );
  const rivet = float(1)
    .sub(
      smoothstep(float(PLATE.radius).sub(px), float(PLATE.radius).add(px), spot)
    )
    .mul(float(1).sub(smoothstep(0.25, 0.7, px)));
  col.mulAssign(float(1).add(rivet.mul(0.26)));
  return col;
}

/**
 * La neige (la pluie de cendre...) balayée sur un pont : 0 gardée, 1 ôtée — les deux
 * traces des roues d'abord, des planches qui percent entre elles
 */
export function plankSwept(along: F, across: F): F {
  const worn = patches(
    vec2(along.div(26), across.div(9)) as unknown as V2,
    0.29
  );
  const track = float(1).sub(
    smoothstep(4, 9, abs(abs(across).sub(9)).add(worn.mul(3)))
  );
  return clamp(
    worn.mul(0.35).add(0.3).add(track.mul(0.5)),
    0,
    1
  ) as unknown as F;
}

/** Le liseré de la bande de bord : sa part, ce qu'on lit le long d'elle */
function edgeBand(along: F, across: F, half: F, look: F, under: V3): V3 {
  const d = abs(across);
  const pxD = max(fwidth(across), 0.001) as unknown as F;
  const pxS = max(fwidth(along), 0.001) as unknown as F;
  const mid = half.sub((EDGE.from + EDGE.to) / 2);
  const on = stroke(
    abs(d.sub(mid)) as unknown as F,
    (EDGE.from - EDGE.to) / 2,
    pxD
  );
  /** Des blocs alternés le long du bord, penchés de `slant` */
  const blocks = (pitch: number, slant: number) =>
    smoothstep(
      float(0.5).sub(pxS.div(pitch)),
      float(0.5).add(pxS.div(pitch)),
      abs(fract(along.add(d.mul(slant)).div(pitch)).sub(0.5)).mul(2)
    );
  const is = (code: number) =>
    step(code - 0.25, look).mul(step(look, code + 0.25));
  const hazard = mix(rgb(0x24_24_28), rgb(0xe8_b4_30), blocks(7, 1));
  const lava = mix(rgb(0xc8_40_1c), rgb(0xf6_e2_bc), blocks(14, 0));
  const brass = rgb(0xb8_8c_3c).mul(blocks(8, 0).mul(0.12).add(0.9));
  const beam = under.mul(0.62);
  const color = select(
    is(DECK_LOOK.factory).greaterThan(0.5),
    hazard,
    select(
      max(is(DECK_LOOK.lavaPlanks), is(DECK_LOOK.lavaPlates)).greaterThan(0.5),
      lava,
      select(is(DECK_LOOK.brass).greaterThan(0.5), brass, beam)
    )
  );
  // (la tôle nue de la spirale : ses murets sont déjà bandés)
  return mix(
    under,
    color,
    on.mul(0.94).mul(step(look, DECK_LOOK.bare - 0.25))
  ) as unknown as V3;
}

/** `hubDeck`, 0 sans lui */
function deckVarying(): V4 {
  const value = Fn(
    (builder: NodeBuilder) =>
      builder.geometry?.hasAttribute("hubDeck")
        ? (attribute("hubDeck", "vec4") as unknown as Node)
        : vec4(0),
    "vec4"
  )() as unknown as Node;
  return varying(value as never, "vHubDeck") as unknown as V4;
}

/** litByHub's extension of the decks (hub-decks.ts) */
export function deckLit(): HubLitExtra {
  const deck = deckVarying();
  return {
    shadow: "pixel",
    normal: ({ normal }) =>
      select(
        deck.w.lessThan(-0.5),
        normalize(deck.xyz),
        normal
      ) as unknown as V3,
    albedo: ({ albedo }) => {
      const out = vec3(albedo).toVar() as unknown as V3;
      const along = deck.x as unknown as F;
      const across = deck.y as unknown as F;
      const half = deck.z as unknown as F;
      const look = deck.w as unknown as F;
      If(look.greaterThan(0.5), () => {
        If(look.lessThan(DECK_LOOK.factory - 0.5), () => {
          out.assign(plankLook(albedo, along, across, half));
        }).Else(() => {
          out.assign(plateLook(albedo, along, across, half));
        });
        out.assign(edgeBand(along, across, half, look, out));
      });
      return { albedo: out };
    },
  };
}
