import {
  BoxGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshToonMaterial,
  Shape,
  Texture,
} from "three";

/**
 * La VOILE du planeur (hub/progression/glider.ts) : deux ailes de toile azur nervurées
 * d'or, comme celles d'un cerf-volant dragon, sur les flancs de n'importe quel véhicule
 * (à la mesure de son empreinte). Sur les côtés et bas : elle ne cache ni le pilote ni ce
 * qu'il y a devant. Fermées (épaisses de quelques cm) : la même matière que le reste du
 * kart, fondue dans un seul maillage par aile (kart3d-merge.ts), rien de plus à préparer.
 */
const CLOTH = "#2f9fd8";
const CLOTH_EDGE = "#f4f7ff";
const RIB = "#e8b23a";
/** Une aile : sa portée (largeurs du véhicule), son relevé ouverte, repliée (rad) */
const SPAN = 1.35;
const RISE = 0.22;
const FOLDED = 1.35;
const THICK = 0.035;
/** Les pointes de son bord arrière : portée (0..1), recul (longueurs du véhicule) */
const TIPS = [
  [1, -0.1],
  [0.72, -0.36],
  [0.4, -0.47],
  [0.05, -0.44],
] as const;

/** Le contour d'une aile, de l'avant du flanc à l'arrière, des festons entre les pointes */
function outline(span: number, long: number, grow: number): Shape {
  const shape = new Shape();
  shape.moveTo(0, long * 0.2 + grow);
  shape.quadraticCurveTo(
    span * 0.55,
    long * 0.22 + grow,
    span * TIPS[0][0] + grow,
    long * TIPS[0][1]
  );
  for (let k = 1; k < TIPS.length; k++) {
    const [ax, az] = TIPS[k - 1];
    const [bx, bz] = TIPS[k];
    shape.quadraticCurveTo(
      ((ax + bx) / 2) * span,
      ((az + bz) / 2 + 0.09) * long - grow,
      bx * span,
      bz * long - grow
    );
  }
  shape.lineTo(0, long * TIPS.at(-1)![1] - grow);
  return shape;
}

/**
 * Les deux ailes ; chacune un groupe que `setSail` déplie (montrées ici : ce qui est caché
 * ne se fond pas ; la première image du kart les replie)
 */
export function buildSail(
  foot: { w: number; l: number; h: number },
  cloth: Texture
): Group {
  const toon = (name: string, color: string) =>
    new MeshToonMaterial({ name, color, gradientMap: cloth });
  const blue = toon("sail", CLOTH);
  const edge = toon("sail-edge", CLOTH_EDGE);
  const gold = toon("sail-rib", RIB);
  const span = foot.w * SPAN;
  const sail = new Group();
  for (const side of [-1, 1]) {
    const wing = new Group();
    wing.position.set(side * foot.w * 0.34, foot.h * 0.62, 0);
    wing.userData["side"] = side;
    // (dessinée à plat, portée vers +x, l'avant vers +y, puis couchée ; l'autre : en miroir)
    const flat = new Group();
    flat.scale.x = side;
    const sheet = (color: MeshToonMaterial, grow: number, lift: number) => {
      const mesh = new Mesh(
        new ExtrudeGeometry(outline(span, foot.l, grow), {
          depth: THICK,
          bevelEnabled: false,
          curveSegments: 4,
        }),
        color
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.position.y = lift;
      mesh.castShadow = true;
      flat.add(mesh);
    };
    sheet(blue, 0, THICK * 0.8);
    sheet(edge, foot.w * 0.05, 0);
    for (const [x, z] of TIPS.slice(0, 3)) {
      const dx = x * span;
      const dz = z * foot.l - foot.l * 0.12;
      const rib = new Mesh(
        new BoxGeometry(Math.hypot(dx, dz), THICK * 1.4, foot.w * 0.04),
        gold
      );
      rib.position.set(dx / 2, THICK * 1.2, foot.l * 0.12 + dz / 2);
      rib.rotation.y = -Math.atan2(dz, dx);
      flat.add(rib);
    }
    wing.add(flat);
    sail.add(wing);
  }
  return sail;
}

/** Les ailes dépliées à `k` (0..1) ; ouvertes, elles battent un peu dans le vent */
export function setSail(sail: Group, k: number, time: number) {
  sail.visible = k > 0.02;
  if (!sail.visible) {
    // (rien de ses mesures dans celles du kart)
    for (const wing of sail.children) {
      wing.scale.setScalar(0.001);
    }
    return;
  }
  const open = k + Math.sin(k * Math.PI) * 0.12;
  for (const wing of sail.children) {
    const side = wing.userData["side"] as number;
    wing.scale.set(0.15 + 0.85 * open, 1, 0.6 + 0.4 * k);
    wing.rotation.z =
      side * (RISE + (FOLDED - RISE) * (1 - k) + Math.sin(time * 5) * 0.03 * k);
  }
}
