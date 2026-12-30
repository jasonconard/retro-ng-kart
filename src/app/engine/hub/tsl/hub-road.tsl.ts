import {
  Discard,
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
  select,
  sin,
  smoothstep,
  step,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Node, NodeBuilder } from "three/webgpu";
import { plankLook, plankSwept } from "./hub-deck.tsl";
import { ASPHALT_COLOR, CURB_WIDTH, STONE_COLOR } from "../hub-road-look";

/*
 * Les motifs des routes au pixel (le mode "road" de hub-ground.tsl.ts), nets de près
 * sans texture : l'attribut `hubRoad` des rubans (en travers et le long, px ; le
 * revêtement, hub-road-look.ts ; la demi-largeur, négative pour le rond d'un
 * carrefour : ni ornières, ni lignes) et le sol du biome pour l'herbe du milieu.
 * Chaque trait est adouci sur un pixel (`fwidth`), et s'efface en sa teinte moyenne
 * quand un pixel le dépasse.
 */

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

const rgb = ([r, g, b]: readonly number[]) =>
  vec3(r / 255, g / 255, b / 255) as unknown as V3;

/** Les pavés (px) : le long de la route, en travers ; leur joint */
const SETT_ALONG = 2.5;
const SETT_ACROSS = 1.8;
const JOINT = 0.12;
/** Le rayon de leurs coins (px) */
const SETT_CORNER = 0.42;
/** Les lignes (street_kit.py) : l'axe en tirets, la rive ; la pierre d'une bordure */
const DASH = [20, 40] as const;
const LINE_WIDTH = 1.4;
const EDGE_WIDTH = 1;
const EDGE_IN = 3.5;
const LINE = [232, 230, 220] as const;
const CURB = [206, 203, 195] as const;
const GUTTER = [56, 57, 64] as const;
/**
 * La nuit, le bord d'une route se lit de loin : un liseré clair de NIGHT_RIM px (au
 * moins un pixel) à la place du liseré sombre de la terre et des pavés, `rim` de lui
 * au plus ; les lignes de l'asphalte réfléchissantes (× 1 + `paint`)
 */
const NIGHT_RIM = 1.6;
const NIGHT_EDGE = [214, 200, 172] as const;
const NIGHT = { rim: 0.6, paint: 1.4, dark: 0.12 } as const;

/** `hubRoad` (vec4), 0 sans lui : la couleur du ruban seule */
export function roadVarying(): V4 {
  const value = Fn(
    (builder: NodeBuilder) =>
      builder.geometry?.hasAttribute("hubRoad")
        ? (attribute("hubRoad", "vec4") as unknown as Node)
        : vec4(0),
    "vec4"
  )() as unknown as Node;
  return varying(value as never, "vHubRoad") as unknown as V4;
}

/** Ce qu'un pont ôte de la neige qui le couvre (hubSwept) ; 0 sur une route */
export function roadSwept(): F {
  const road = roadVarying();
  return plankSwept(road.y as unknown as F, road.x as unknown as F).mul(
    step(3.5, road.z)
  ) as unknown as F;
}

/** Un trait large de `width` à `distance` de son axe, adouci sur un pixel (`px`) */
function line(distance: F, width: number, px: F): F {
  return clamp(
    float(width / 2)
      .sub(distance)
      .div(px)
      .add(0.5),
    0,
    1
  ).mul(min(float(width).div(px), 1)) as unknown as F;
}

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

/**
 * La couleur d'une route : `earth` (la terre du biome, les sommets), `plain` (la
 * couleur d'une piste, gardée au revêtement 0), `verge` (le sol du biome), `fine`,
 * `mid`, `small` (trois bruits du sol, lus avant toute branche) ; `night` : 0 le jour,
 * 1 la nuit. `gone` : 1 au-delà d'un bord irrégulier, où le sol se voit dessous. Ces
 * pixels sont à jeter en tout dernier (`roadCut`) : un Discard suivi des lectures des
 * sols peints (hub-ground.tsl.ts decalsLit) coûte quatre fois plus cher dans Safari
 * (iPad et Mac, mesuré le 2026-12-30 : 66 ms sur 78 au départ de la Kermesse)
 */
export function roadLook(
  plain: V3,
  earth: V3,
  verge: V3,
  world: V3,
  fine: V4,
  mid: V4,
  small: V4,
  night: F
): { color: V3; gone: F } {
  const road = roadVarying();
  const across = road.x;
  const look = road.z;
  const half = abs(road.w).toVar() as unknown as F;
  // (le rond d'un carrefour : le motif par la carte, ni ornière ni ligne)
  const open = step(0, road.w).toVar() as unknown as F;
  const d = abs(across).toVar() as unknown as F;
  const at = select(
    open.greaterThan(0.5),
    vec2(road.y, across),
    world.xy
  ).toVar() as unknown as V2;
  const foot = max(length(fwidth(world.xy)), 0.001).toVar() as unknown as F;
  const pxD = max(fwidth(across), 0.001).toVar() as unknown as F;
  const pxS = max(fwidth(road.y), 0.001).toVar() as unknown as F;
  const out = vec3(plain).toVar() as unknown as V3;
  const gone = float(0).toVar() as unknown as F;
  If(look.greaterThan(3.5), () => {
    out.assign(plankLook(plain, road.y as F, across as F, half));
  }).ElseIf(look.greaterThan(0.5), () => {
    const wide = smoothstep(12, 20, half);
    const stone = clamp(look.sub(1), 0, 1).toVar() as unknown as F;
    const grain = fine.y.add(fine.z).mul(0.5).sub(0.5).toVar();
    // L'asphalte, pris par plaques sur le passage
    const tar = smoothstep(
      -0.08,
      0.08,
      look
        .sub(2)
        .mul(1.5)
        .sub(0.25)
        .sub(clamp(fine.x.sub(0.25).mul(2), 0, 1))
    ).toVar() as unknown as F;

    // ---- La terre
    const col = earth
      .mul(float(1).add(mid.x.sub(0.5).mul(0.22)).add(grain.mul(0.3)))
      .toVar() as unknown as V3;
    const soft = float(1).sub(stone).toVar();
    // (deux ornières plus sombres, au bord net)
    const rut = min(8, half.mul(0.5));
    const off = abs(d.sub(rut).add(fine.x.sub(0.5).mul(2.4)));
    const track = float(1)
      .sub(smoothstep(float(1.7), float(1.9).add(foot), off))
      .mul(smoothstep(7, 9, half))
      .mul(open);
    col.mulAssign(float(1).sub(track.mul(soft.mul(0.14).add(0.08))));
    // (la bande du milieu : le sol du biome, par touffes)
    const strip = half
      .mul(0.1)
      .add(small.z.sub(0.45).mul(7))
      .add(sin(road.y.mul(0.35)).mul(0.4))
      .mul(smoothstep(0.1, 0.8, soft))
      .toVar();
    const grass = float(1)
      .sub(smoothstep(strip.sub(0.2), strip.add(0.2).add(foot), d))
      .mul(smoothstep(8, 10, half))
      .mul(open)
      .mul(step(0.12, soft));
    col.assign(mix(col, verge.mul(grain.mul(0.4).add(0.94)), grass.mul(0.92)));
    // (des cailloux épars)
    const spot = floor(at.div(9)).toVar() as unknown as V2;
    const pick = hash(spot, 0.31).toVar();
    const place = vec2(hash(spot, 0.57), hash(spot, 0.83)).mul(0.6).add(0.2);
    const pebble = float(1)
      .sub(
        smoothstep(
          float(0.75),
          float(0.95).add(foot),
          length(fract(at.div(9)).sub(place).mul(9))
        )
      )
      .mul(step(pick, 0.16))
      .mul(float(1).sub(smoothstep(1, 2.5, foot)));
    col.mulAssign(
      float(1).add(pebble.mul(select(pick.greaterThan(0.08), 0.3, -0.25)))
    );

    // ---- Les pierres : prises dans la terre, de plus en plus serrées
    const row = floor(at.y.div(SETT_ACROSS)).toVar();
    const along = at.x
      .div(SETT_ALONG)
      .add(row.mul(0.5))
      .add(hash(vec2(row, 3) as unknown as V2, 0.2).mul(0.35))
      .toVar();
    const cell = vec2(floor(along), row).toVar() as unknown as V2;
    const which = hash(cell, 0.11).toVar();
    const tint = hash(cell, 0.71).toVar();
    // (la distance au joint : un pavé aux coins arrondis)
    const inX = float(0.5)
      .sub(abs(fract(along).sub(0.5)))
      .mul(SETT_ALONG)
      .sub(JOINT);
    const inY = float(0.5)
      .sub(abs(fract(at.y.div(SETT_ACROSS)).sub(0.5)))
      .mul(SETT_ACROSS)
      .sub(JOINT);
    const corner = float(SETT_CORNER).sub(
      length(
        vec2(
          max(float(SETT_CORNER).sub(inX), 0),
          max(float(SETT_CORNER).sub(inY), 0)
        )
      )
    );
    const kept = step(which, stone.mul(1.04)).toVar();
    const near = float(1)
      .sub(smoothstep(0.5, 1.2, foot))
      .toVar();
    const sett = mix(
      stone.mul(0.8),
      clamp(corner.div(foot).add(0.5), 0, 1).mul(kept),
      near
    ).toVar();
    const slab = rgb(STONE_COLOR).mul(
      mix(float(0.96), tint.mul(0.26).add(0.84), near).add(
        mid.x.sub(0.5).mul(0.1)
      )
    );
    // (les joints d'un pavage serré : une terre plus sombre)
    col.assign(
      mix(col, rgb(STONE_COLOR).mul(0.56), smoothstep(0.55, 1, stone).mul(near))
    );
    col.assign(mix(col, slab, sett));
    // (l'usure des roues)
    col.mulAssign(float(1).sub(track.mul(stone).mul(0.05)));

    // ---- L'asphalte, sa bordure et ses lignes
    const asphalt = rgb(ASPHALT_COLOR)
      .mul(float(1).add(mid.x.sub(0.5).mul(0.16)).add(grain.mul(0.1)))
      .toVar() as unknown as V3;
    const curbAt = half.sub(CURB_WIDTH);
    const marks = wide.mul(open);
    asphalt.assign(
      mix(
        asphalt,
        rgb(GUTTER),
        line(abs(d.sub(curbAt.sub(1))), 2, pxD).mul(marks)
      )
    );
    const dash = fract(road.y.div(DASH[1])).mul(DASH[1]);
    const dashOn = clamp(
      min(dash, float(DASH[0]).sub(dash)).div(pxS).add(0.5),
      0,
      1
    );
    const paint = max(
      line(d, LINE_WIDTH, pxD).mul(dashOn),
      line(abs(d.sub(curbAt.sub(EDGE_IN))), EDGE_WIDTH, pxD)
    ).mul(marks);
    asphalt.assign(
      mix(
        asphalt,
        rgb(LINE).mul(night.mul(NIGHT.paint).add(1)),
        paint.mul(0.92)
      )
    );
    const seam = line(
      abs(fract(road.y.div(14)).sub(0.5)).mul(14) as unknown as F,
      0.5,
      pxS
    );
    const curb = clamp(d.sub(curbAt).div(pxD).add(0.5), 0, 1).mul(marks);
    asphalt.assign(
      mix(asphalt, rgb(CURB).mul(float(1).sub(seam.mul(0.35))), curb)
    );
    col.assign(mix(col, asphalt, tar));

    // ---- Le bord : irrégulier, un liseré sombre, le sol au-delà
    // (un pavage : son bord presque droit)
    const ragged = min(half.mul(0.24), 5.5).mul(
      float(1).sub(smoothstep(0.6, 1, stone).mul(0.85))
    );
    const cut = half
      .sub(0.6)
      .sub(clamp(small.y.add(fine.x).sub(0.55).mul(1.3), 0, 1).mul(ragged))
      .toVar();
    // (une pierre prise dans la terre dépasse du bord ; un pavage s'y arrête net)
    const loose = sett.mul(near).mul(float(1).sub(step(0.8, stone)));
    const bare = float(1)
      .sub(max(tar, step(0.5, loose)))
      .toVar();
    const rim = smoothstep(cut.sub(1.5).sub(foot), cut.sub(1.3), d);
    col.mulAssign(
      float(1).sub(rim.mul(bare).mul(float(1).sub(night)).mul(0.26))
    );
    // (la nuit : son liseré clair, un aplat au bord net, plus large de loin)
    const wideRim = max(foot.mul(1.5), NIGHT_RIM);
    const pale = smoothstep(
      cut.sub(wideRim).sub(foot.mul(0.5)),
      cut.sub(wideRim).add(foot.mul(0.5)).add(0.15),
      d
    )
      .mul(bare)
      .mul(night);
    // (sur la neige et le sable pâle, un liseré sombre : le clair ne s'y verrait pas)
    const edge = mix(
      rgb(NIGHT_EDGE),
      earth.mul(NIGHT.dark),
      smoothstep(0.6, 0.68, earth.y)
    );
    col.assign(mix(col, edge, pale.mul(NIGHT.rim)));
    out.assign(col);
    // (au-delà de son bord : jeté plus tard, `gone`)
    gone.assign(step(cut, d).mul(step(0.5, bare)));
  });
  return { color: out, gone };
}

/** Jette les pixels au-delà du bord d'une route : après toute lecture d'image */
export function roadCut(gone: F) {
  If(gone.greaterThan(0.5), () => {
    Discard();
  });
}
