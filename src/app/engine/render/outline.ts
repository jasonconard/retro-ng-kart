// (types only: three/webgpu comes from the renderer's factory, loaded on demand)
import type * as ThreeWebGPU from "three/webgpu";

/*
 * Les contours du style dessiné (feuille de route graphique, étape 3e) : des traits
 * sombres autour des silhouettes et des grandes arêtes, d'épaisseur régulière, pas sur
 * chaque facette du sol low-poly (docs/nuit/style-reference-2026-12-20.png).
 *
 * Tracés par la passe plein écran qui recopie déjà l'image du flou de vitesse et du
 * flou de chaleur (render/motion-blur.ts) : l'image y est dessinée dans une cible
 * « comme l'écran » (render/screen-like-target.ts : même couleur, même MSAA, même
 * profondeur-stencil depth24plus-stencil8), sa profondeur gardée dans une texture et
 * lue ici, multiéchantillonnée (textureLoad, l'échantillon 0 : pas de résolution, donc
 * aucune cible d'un autre format). Les pipelines de la scène dans cette cible sont
 * ceux de l'écran : allumer les contours ne compile rien, la passe est préparée au
 * chargement avec le reste. Éteints (le style éteint), l'image va droit à l'écran comme
 * avant : rien à payer.
 *
 * La détection, sur 5 lectures de profondeur (le point et ses 4 voisins à `pas` px) :
 * - les silhouettes : la dérivée seconde de 1/z (affine à l'écran sur toute face plane,
 *   même rasante : nulle sur les plans), relative à 1/z ; le trait du seul côté de
 *   l'objet le plus proche (un trait, pas deux) ;
 * - les arêtes : les normales des 4 quarts autour du point, reconstruites depuis la
 *   profondeur (quart haut-droit, haut-gauche, bas-gauche, bas-droit), comparées deux à
 *   deux en face : l'angle de l'arête, pas la distance — les petites cassures du sol
 *   low-poly sous le seuil ; estompées plus tôt que les silhouettes avec la distance ;
 * - rien sur le ciel ni l'île lointaine (dessinée à part, sans profondeur), estompé au
 *   loin et dans le brouillard ; atténué sur ce qui luit (néons, fenêtres la nuit).
 * Les particules, l'eau transparente, les étiquettes n'écrivent pas la profondeur :
 * pas de trait autour.
 */

/** L'épaisseur des traits (px CSS : × la densité de l'image, au moins 1 px) */
export const OUTLINE_WIDTH = 1;
/** Les silhouettes : l'écart relatif de 1/z (début, plein) */
export const OUTLINE_SILHOUETTE = [0.04, 0.14] as const;
/** Les arêtes : 1 − cos de l'angle entre les normales (début, plein) */
export const OUTLINE_CREASE = [0.22, 0.5] as const;
/** Les traits estompés entre ces distances (px de la carte, devant la caméra) */
export const OUTLINE_FADE = [240, 900] as const;
/** Dans le brouillard : estompés entre ces parts de sa fin */
export const OUTLINE_FOG_FADE = [0.25, 0.6] as const;
/** Les arêtes estompées à cette part de la distance des silhouettes */
export const OUTLINE_CREASE_FADE = 0.5;
/** La couleur des traits le jour : multiplie la couleur dessous (un brun violet) */
export const OUTLINE_TINT_DAY = [0.3, 0.22, 0.27] as const;
/** La nuit : un bleu nuit, moins fort (la nuit déjà sombre) */
export const OUTLINE_TINT_NIGHT = [0.45, 0.5, 0.75] as const;
/** La force des traits le jour, la nuit (0..1) */
export const OUTLINE_STRENGTH_DAY = 0.85;
export const OUTLINE_STRENGTH_NIGHT = 0.6;
/** Sur ce qui luit (sa composante la plus forte) : atténués entre ces valeurs */
export const OUTLINE_GLOW = [0.9, 1] as const;
/** ...de tant au plus (la neige au soleil garde ses traits) */
export const OUTLINE_GLOW_CUT = 0.5;

/**
 * Les contours tracés cette image : le style dessiné allumé (`style`), sauf forcés
 * (hubDebug.outlines : true / false ; "copy" : éteints, l'image recopiée quand même)
 */
export function outlinesDrawn(
  style: boolean,
  forced: boolean | "copy" | null = null
): boolean {
  if (forced === null) {
    return style;
  }
  return forced === true;
}

/**
 * L'alpha écrit par ce qui ne prend pas de contours (l'herbe, les cultures : des
 * milliers de brins, des traits qui grouillent) : l'écran est opaque, l'alpha n'y
 * paraît pas ; les traits effacés sous OUTLINE_SKIP_KEEP
 */
export const OUTLINE_SKIP_ALPHA = 0.5;
export const OUTLINE_SKIP_KEEP = [0.55, 0.7] as const;
/**
 * L'alpha écrit par les types de décor dessinés en silhouette seule (étape 3f,
 * hub-props.ts SILHOUETTE_ONLY : des modèles aux facettes vives, des traits sur chaque
 * arête) : leur silhouette gardée (au-dessus d'OUTLINE_SKIP_KEEP), leurs arêtes
 * internes effacées sous OUTLINE_CREASE_KEEP
 */
export const OUTLINE_SILHOUETTE_ALPHA = 0.8;
export const OUTLINE_CREASE_KEEP = [0.86, 0.95] as const;
/**
 * Ces types-là le disent par le biome de leurs exemplaires (l'attribut `hubBiome`,
 * un entier sous ~30) : leur biome plus cette valeur, retirée par la lumière des
 * décors (hub/tsl/hub-lit.tsl.ts) qui écrit alors OUTLINE_SILHOUETTE_ALPHA — un
 * attribut déjà là, aucun matériau ni pipeline de plus
 */
export const OUTLINE_SILHOUETTE_BIOME = 64;
/**
 * L'alpha écrit par l'eau : pas de traits sur elle (ses vagues), ni sur ce qui se
 * découpe devant elle (le haut d'une plage devant la mer : l'écume y fait le bord, pas
 * un trait) — les traits effacés quand un voisin est sous OUTLINE_WATER_KEEP
 */
export const OUTLINE_WATER_ALPHA = 0;
export const OUTLINE_WATER_KEEP = [0.12, 0.3] as const;
/** ...sauf devant une eau bien plus loin (l'écart relatif de 1/z : une falaise) */
export const OUTLINE_WATER_CLIFF = [0.4, 0.65] as const;

/**
 * Le réglage des contours (« profile » : ceux du profil de l'île, `profileOn`) sous
 * le style dessiné (`style`)
 */
export function outlinesSetting(
  style: boolean,
  setting: "profile" | "on" | "off",
  profileOn: boolean
): boolean {
  return style && (setting === "on" || (setting === "profile" && profileOn));
}

/** Le pas des lectures (px de l'image) : l'épaisseur des traits */
export function outlineStep(pixelRatio: number, width = OUTLINE_WIDTH): number {
  return Math.max(1, Math.round(pixelRatio * width));
}

/**
 * Les distances où les traits s'estompent (début, fin) : OUTLINE_FADE, plus tôt dans
 * le brouillard (sa fin)
 */
export function outlineFade(fogFar: number): [number, number] {
  const far = Number.isFinite(fogFar) && fogFar > 0 ? fogFar : Infinity;
  return [
    Math.min(OUTLINE_FADE[0], far * OUTLINE_FOG_FADE[0]),
    Math.min(OUTLINE_FADE[1], far * OUTLINE_FOG_FADE[1]),
  ];
}

/**
 * La couleur et la force des traits (r, g, b, force) selon la nuit (0 jour, 1 nuit),
 * écrites dans `out`
 */
export function outlineTint(
  night: number,
  out: { set(x: number, y: number, z: number, w: number): unknown }
) {
  const t = Math.max(0, Math.min(1, night));
  const mix = (a: number, b: number) => a + (b - a) * t;
  out.set(
    mix(OUTLINE_TINT_DAY[0], OUTLINE_TINT_NIGHT[0]),
    mix(OUTLINE_TINT_DAY[1], OUTLINE_TINT_NIGHT[1]),
    mix(OUTLINE_TINT_DAY[2], OUTLINE_TINT_NIGHT[2]),
    mix(OUTLINE_STRENGTH_DAY, OUTLINE_STRENGTH_NIGHT)
  );
  return out;
}

type TSLApi = typeof ThreeWebGPU.TSL;
type Vec4Uniform = ThreeWebGPU.UniformNode<"vec4", ThreeWebGPU.Vector4>;
type Node<T extends string> = ThreeWebGPU.Node<T>;

/** Les uniformes des contours (un tampon : ceux du quad) */
export interface OutlineUniforms {
  /** x : allumés (0/1), y : le pas (px), z w : l'estompe (début, fin ; px de la carte) */
  main: Vec4Uniform;
  /** x y : tan de la demi-ouverture (largeur, hauteur), z w : near, far */
  view: Vec4Uniform;
  /** rgb : la couleur (multiplie), w : la force */
  tint: Vec4Uniform;
  /** x y : la taille de l'image (px) */
  size: Vec4Uniform;
}

export function outlineUniforms(webgpu: typeof ThreeWebGPU): OutlineUniforms {
  const { TSL, Vector4 } = webgpu;
  const make = (x: number, y: number, z: number, w: number) =>
    TSL.uniform(new Vector4(x, y, z, w)) as unknown as Vec4Uniform;
  return {
    main: make(0, 1, OUTLINE_FADE[0], OUTLINE_FADE[1]),
    view: make(0.5, 0.5, 1, 1000),
    tint: make(...OUTLINE_TINT_DAY, OUTLINE_STRENGTH_DAY),
    size: make(1, 1, 0, 0),
  };
}

/**
 * La couleur `color` de l'image au point `st` (0..1, y vers le bas) avec ses contours,
 * lus dans `depth` (la profondeur de l'image, multiéchantillonnée ou non) ; éteints
 * (main.x = 0) : `color` telle quelle, aucune lecture
 */
export function outlined(
  TSL: TSLApi,
  color: Node<"vec4">,
  st: Node<"vec2">,
  depth: ThreeWebGPU.Texture,
  image: ThreeWebGPU.Texture,
  u: OutlineUniforms
): Node<"vec4"> {
  const shade = TSL.Fn(() => {
    const result = TSL.vec4(color).toVar();
    TSL.If(u.main.x.greaterThan(0.5), () => {
      const size = u.size.xy;
      const step = TSL.int(u.main.y);
      const center = TSL.ivec2(TSL.floor(st.mul(size)));
      const last = TSL.ivec2(size).sub(1);
      // (clamp on integers: typed for floats only)
      const clampInt = TSL.clamp as unknown as (
        value: Node<"ivec2">,
        low: Node<"ivec2">,
        high: Node<"ivec2">
      ) => Node<"ivec2">;
      const near = u.view.z;
      const far = u.view.w;
      // (le point décalé de (dx, dy) pas, dans l'image)
      const at = (dx: number, dy: number) =>
        clampInt(
          center.add(TSL.ivec2(step.mul(dx), step.mul(dy))),
          TSL.ivec2(0, 0),
          last
        );
      // (sa distance devant la caméra)
      const distance = (dx: number, dy: number) => {
        const d = TSL.textureLoad(depth, at(dx, dy)).x;
        return TSL.perspectiveDepthToViewZ(d, near, far)
          .negate()
          .toVar() as unknown as Node<"float">;
      };
      const zC = distance(0, 0);
      const zL = distance(-1, 0);
      const zR = distance(1, 0);
      const zU = distance(0, -1);
      const zD = distance(0, 1);
      // Les silhouettes : 1/z, sa dérivée seconde relative, du côté le plus proche
      const wC = TSL.float(1).div(zC);
      const inv = (z: Node<"float">) => TSL.float(1).div(z);
      const lapX = inv(zL).add(inv(zR)).sub(wC.mul(2)).div(wC);
      const lapY = inv(zU).add(inv(zD)).sub(wC.mul(2)).div(wC);
      const nearer = TSL.max(lapX.negate(), lapY.negate()).max(0);
      const jump = TSL.max(lapX.abs(), lapY.abs());
      // (pas devant l'eau : son alpha chez les voisins, OUTLINE_WATER_ALPHA)
      const alpha = (dx: number, dy: number) =>
        TSL.textureLoad(image, at(dx, dy)).a;
      // (et au-dessus, en biais : derrière une crête, l'eau est plus haut à l'écran)
      const water = TSL.min(
        TSL.min(
          TSL.min(alpha(-1, 0), alpha(1, 0)),
          TSL.min(alpha(0, -1), alpha(0, 1))
        ),
        TSL.min(alpha(0, -2), TSL.min(alpha(-1, -1), alpha(1, -1)))
      );
      const silhouette = TSL.smoothstep(
        OUTLINE_SILHOUETTE[0],
        OUTLINE_SILHOUETTE[1],
        nearer
      ).mul(
        // (sauf un grand écart : une falaise, un rocher devant la mer gardent le leur)
        TSL.max(
          TSL.smoothstep(OUTLINE_WATER_KEEP[0], OUTLINE_WATER_KEEP[1], water),
          TSL.smoothstep(OUTLINE_WATER_CLIFF[0], OUTLINE_WATER_CLIFF[1], nearer)
        )
      );
      // Les arêtes : les normales des 4 quarts (les points en vue, à z = 1 sur l'axe)
      const k = TSL.vec2(
        u.view.x.mul(2).div(size.x),
        u.view.y.mul(2).div(size.y)
      ).mul(TSL.float(step));
      const dir = TSL.vec3(
        st.x.mul(2).sub(1).mul(u.view.x),
        TSL.float(1).sub(st.y.mul(2)).mul(u.view.y),
        1
      );
      const point = (z: Node<"float">, dx: number, dy: number) =>
        dir.add(TSL.vec3(k.x.mul(dx), k.y.mul(-dy), 0)).mul(z);
      const pC = dir.mul(zC);
      const eR = point(zR, 1, 0).sub(pC);
      const eL = point(zL, -1, 0).sub(pC);
      const eU = point(zU, 0, -1).sub(pC);
      const eD = point(zD, 0, 1).sub(pC);
      const n1 = TSL.normalize(TSL.cross(eR, eU));
      const n2 = TSL.normalize(TSL.cross(eU, eL));
      const n3 = TSL.normalize(TSL.cross(eL, eD));
      const n4 = TSL.normalize(TSL.cross(eD, eR));
      const bend = TSL.float(1).sub(TSL.min(TSL.dot(n1, n3), TSL.dot(n2, n4)));
      // (pas sur un bord de silhouette : ses normales n'y veulent rien dire)
      const flat = TSL.float(1).sub(
        TSL.smoothstep(OUTLINE_SILHOUETTE[0] * 0.5, OUTLINE_SILHOUETTE[0], jump)
      );
      const crease = TSL.smoothstep(
        OUTLINE_CREASE[0],
        OUTLINE_CREASE[1],
        bend
      ).mul(flat);
      // Estompés au loin (les arêtes plus tôt), rien sur le ciel
      const fadeStart = u.main.z;
      const fadeEnd = u.main.w;
      const kept = TSL.float(1).sub(TSL.smoothstep(fadeStart, fadeEnd, zC));
      const creaseKept = TSL.float(1).sub(
        TSL.smoothstep(
          fadeStart.mul(OUTLINE_CREASE_FADE),
          fadeEnd.mul(OUTLINE_CREASE_FADE),
          zC
        )
      );
      const sky = TSL.step(far.mul(0.999), zC);
      const lit = TSL.max(color.r, TSL.max(color.g, color.b));
      const glow = TSL.float(1).sub(
        TSL.smoothstep(OUTLINE_GLOW[0], OUTLINE_GLOW[1], lit).mul(
          OUTLINE_GLOW_CUT
        )
      );
      // (les arêtes coupées sur ce qui se dessine en silhouette seule :
      // OUTLINE_SILHOUETTE_ALPHA)
      const creaseOwn = TSL.smoothstep(
        OUTLINE_CREASE_KEEP[0],
        OUTLINE_CREASE_KEEP[1],
        color.a
      );
      const amount = TSL.max(
        silhouette.mul(kept),
        crease.mul(creaseKept).mul(creaseOwn)
      )
        .mul(TSL.float(1).sub(sky))
        .mul(glow)
        .mul(
          TSL.smoothstep(OUTLINE_SKIP_KEEP[0], OUTLINE_SKIP_KEEP[1], color.a)
        )
        .mul(u.tint.w)
        .clamp(0, 1);
      result.assign(
        TSL.vec4(TSL.mix(color.rgb, color.rgb.mul(u.tint.xyz), amount), color.a)
      );
    });
    return result;
  });
  return shade() as unknown as Node<"vec4">;
}
