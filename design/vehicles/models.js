/**
 * Retro NG Kart — the 3D vehicles and pilots, in low poly, built in code.
 *
 * Shared by the configurator (design/vehicles/index.html) and, later, by the game
 * (to be ported to TypeScript in src/app/engine/): only three.js, passed in, and a
 * canvas for the textures. Units: 1 = about a metre; y up, the vehicle faces +z;
 * the ground at y = 0 (the wheels sit on it).
 *
 * Each model is a group of flat-coloured faces (one merged mesh, colours per
 * vertex) and a few textured meshes: the kart's livery (sport lines drawn here,
 * mapped face by face, the pilot's PixelLab emblem once per panel), the pilots'
 * faces (PixelLab) and the carrot's skin (PixelLab). The parts that move (wheels,
 * steering, the pilot's torso, head and arms) are their own groups. `detail` < 1
 * gives the far version (LOD): fewer segments, the small details left out.
 */

export const GABARITS = {
  leger: { label: "Léger", scale: 0.88 },
  moyen: { label: "Moyen", scale: 1 },
  lourd: { label: "Lourd", scale: 1.14 },
};

/**
 * The 12 pilots: gabarit (proposed from their weight), colour, stats, and for the
 * ones built, their livery's colours (base, wide stripe, thin stripe) and skin
 */
export const PILOTS = [
  { id: "tooney", name: "Tooney", gabarit: "leger", color: "#F07AA8", stats: [4, 5, 1, 5, 3, 4], built: true, livery: ["#f5862a", "#fff6e6", "#3faa3a"], skin: "#f4e6cf" },
  { id: "nonna-nitro", name: "Nonna Nitro", gabarit: "leger", color: "#8040C0", stats: [3, 5, 2, 5, 4, 5] },
  { id: "ninja-drift", name: "Ninja Drift", gabarit: "leger", color: "#303050", stats: [4, 4, 2, 6, 2, 3] },
  { id: "turbo-tina", name: "Turbo Tina", gabarit: "leger", color: "#E02020", stats: [5, 5, 2, 4, 3, 3] },
  { id: "dark-bald", name: "Dark Bald", gabarit: "moyen", color: "#6A0A1E", stats: [2, 5, 2, 5, 5, 3] },
  { id: "hat-trick", name: "Hat Trick", gabarit: "moyen", color: "#C8A020", stats: [4, 4, 3, 3, 3, 2] },
  { id: "luna-star", name: "Luna Star", gabarit: "moyen", color: "#20C0C0", stats: [6, 2, 3, 3, 3, 3] },
  { id: "punk-fox", name: "Punk Fox", gabarit: "moyen", color: "#FF8000", stats: [5, 4, 3, 4, 3, 3] },
  { id: "loki", name: "Loki", gabarit: "lourd", color: "#8A5A2B", stats: [6, 1, 5, 3, 3, 2], built: true, livery: ["#6e4420", "#efe6cf", "#c8302a"], skin: "#e7b48e" },
  { id: "captain-bolt", name: "Captain Bolt", gabarit: "lourd", color: "#2080E0", stats: [6, 2, 6, 2, 4, 1] },
  { id: "rex-rumble", name: "Rex Rumble", gabarit: "lourd", color: "#40B020", stats: [5, 2, 6, 2, 4, 2] },
  { id: "chef-pepper", name: "Chef Pepper", gabarit: "lourd", color: "#E06020", stats: [4, 3, 5, 3, 5, 4] },
];

export const STAT_NAMES = ["Vitesse", "Accélération", "Poids", "Maniabilité", "Adhérence", "Chance"];

export const VEHICLES = [
  { id: "kart", label: "Kart" },
  { id: "drakkar", label: "Drakkar" },
  { id: "carotte", label: "Carotte" },
];

/** Wheels: radius, width, and their small effect on the stats (proposal) */
export const WHEELS = [
  { id: "slick", label: "Slick", r: 0.2, w: 0.24, deltas: [1, 0, 0, 0, -1, 0], note: "Plus rapide sur la route, glisse dans l'herbe" },
  { id: "classique", label: "Classique", r: 0.22, w: 0.17, deltas: [0, 0, 0, 0, 0, 0], note: "Équilibrée partout" },
  { id: "tout-terrain", label: "Tout-terrain", r: 0.27, w: 0.21, deltas: [-1, 0, 0, 0, 1, 0], note: "Moins ralentie hors piste, un peu moins rapide" },
];

export const ACCESSORIES = [
  { id: "aucun", label: "Aucun", deltas: [0, 0, 0, 0, 0, 0], note: "" },
  { id: "aileron", label: "Aileron", deltas: [0, 0, 0, 1, 0, 0], note: "Dérapages plus stables" },
  { id: "echappement", label: "Échappement", deltas: [0, 1, 0, 0, 0, 0], note: "Reprend plus vite" },
  { id: "pare-choc", label: "Pare-choc", deltas: [0, 0, 1, -1, 0, 0], note: "Pousse les autres, tourne un peu moins" },
  { id: "antenne", label: "Antenne", deltas: [0, 0, 0, 0, 0, 1], note: "Un peu plus de chance aux boîtes" },
];

const BASE_WHEEL_R = 0.22;
const TIRE = "#1e1c24";
const STEEL = "#9aa3ae";
const DARK = "#2b2a33";
/** The steering column's tilt from the vertical (radians): it rises towards the pilot */
const COLUMN_TILT = 0.95;

/** Collects coloured geometries, merges them into one mesh */
class Parts {
  constructor(T, detail) {
    this.T = T;
    this.detail = detail;
    this.pos = [];
    this.col = [];
  }
  /** n segments, fewer in the far version */
  seg(n) {
    return Math.max(3, Math.round(n * this.detail));
  }
  add(geom, color, matrix, shade = 1) {
    const T = this.T;
    const g = geom.index ? geom.toNonIndexed() : geom;
    if (matrix) g.applyMatrix4(matrix);
    const c = new T.Color(color);
    c.multiplyScalar(shade);
    const p = g.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      this.pos.push(p[i], p[i + 1], p[i + 2]);
      this.col.push(c.r, c.g, c.b);
    }
    geom.dispose();
    if (g !== geom) g.dispose();
  }
  /** Raw triangles (arrays of 9 numbers each) */
  tris(list, color) {
    const g = new this.T.BufferGeometry();
    g.setAttribute("position", new this.T.Float32BufferAttribute(list.flat(), 3));
    this.add(g, color);
  }
  mesh(material) {
    if (!this.pos.length) return new this.T.Group();
    const T = this.T;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return new T.Mesh(g, material);
  }
}

/** A matrix: position, rotation (radians, XYZ), scale */
function M(T, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new T.Matrix4().compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
    new T.Vector3(sx, sy, sz)
  );
}

/** A box whose front (+z) face is scaled by fx, fy (a nose, a pod) */
function taperBox(T, w, h, l, fx, fy) {
  const g = new T.BoxGeometry(w, h, l);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getZ(i) > 0) {
      p.setX(i, p.getX(i) * fx);
      p.setY(i, p.getY(i) * fy);
    }
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A tube swept along points, its radius at each point, closed in a point at the
 * end: a geometry with UVs (u around, v along). `ref` must never be parallel to
 * the curve (x for a curve in the y-z plane: a dragon's neck; z for a horn)
 */
function tube(T, pts, radii, sides, ref) {
  ref = ref ?? new T.Vector3(1, 0, 0);
  const V = pts.map((p) => new T.Vector3(...p));
  const last = V.length - 1;
  const rings = V.map((c, i) => {
    const t = V[Math.min(last, i + 1)].clone().sub(V[Math.max(0, i - 1)]).normalize();
    const n = new T.Vector3().crossVectors(t, ref).normalize();
    const b = new T.Vector3().crossVectors(n, t).normalize();
    return Array.from({ length: sides + 1 }, (_, k) => {
      const ang = (k / sides) * Math.PI * 2;
      return c.clone().addScaledVector(b, Math.cos(ang) * radii[i]).addScaledVector(n, Math.sin(ang) * radii[i]);
    });
  });
  const pos = [], uv = [];
  const push = (v, u, w) => (pos.push(v.x, v.y, v.z), uv.push(u, w));
  for (let i = 0; i < last; i++) {
    for (let k = 0; k < sides; k++) {
      const [a, b, c, d] = [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]];
      const [u0, u1, v0, v1] = [k / sides, (k + 1) / sides, i / last, (i + 1) / last];
      push(a, u0, v0), push(b, u1, v0), push(c, u1, v1);
      push(a, u0, v0), push(c, u1, v1), push(d, u0, v1);
    }
  }
  const dir = V[last].clone().sub(V[last - 1]).normalize().multiplyScalar(radii[last] * 1.6);
  const top = V[last].clone().add(dir);
  for (let k = 0; k < sides; k++) push(rings[last][k], k / sides, 1), push(rings[last][k + 1], (k + 1) / sides, 1), push(top, k / sides, 1);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  return g;
}


/* -------------------------------------------------------------- textures -- */

/** A canvas and its 2d context, drawing pixels (no smoothing) */
function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  return [c, x];
}

function pixelTexture(T, source, repeat = false) {
  const t = source instanceof HTMLCanvasElement ? new T.CanvasTexture(source) : new T.Texture(source);
  t.needsUpdate = true;
  t.magFilter = T.NearestFilter;
  t.minFilter = T.NearestFilter;
  t.colorSpace = T.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

function shadeHex(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/**
 * The kart's livery: an atlas of 6 tiles of 64 px (3 × 2), one per kind of face,
 * so that each panel gets its own drawing (and the emblem only once per panel)
 */
export const LIVERY_TILE = { side: 0, top: 1, front: 2, plain: 3, sideBare: 4, bonnet: 5 };

function liveryAtlas(T, colors, emblem) {
  const [base, wide, thin] = colors;
  const [c, x] = canvas(192, 128);
  const dark = shadeHex(base, 0.72);
  const light = shadeHex(base, 1.12);
  for (let t = 0; t < 6; t++) {
    const ox = (t % 3) * 64, oy = Math.floor(t / 3) * 64;
    x.fillStyle = base;
    x.fillRect(ox, oy, 64, 64);
    // a light pixel grain, the panel's edges darker
    x.fillStyle = light;
    for (let i = 0; i < 64; i += 4) for (let j = 0; j < 64; j += 4) if ((i * 7 + j * 3) % 11 === 0) x.fillRect(ox + j, oy + i, 2, 2);
    x.fillStyle = dark;
    x.fillRect(ox, oy, 64, 3);
    x.fillRect(ox, oy + 61, 64, 3);
    if (t === LIVERY_TILE.side || t === LIVERY_TILE.sideBare) {
      // two sport lines along the side, rising towards the front
      for (let i = 0; i < 64; i++) {
        const y = oy + 44 - Math.round(i * 0.22);
        x.fillStyle = wide;
        x.fillRect(ox + i, y - 8, 1, 7);
        x.fillStyle = thin;
        x.fillRect(ox + i, y + 2, 1, 3);
      }
    } else if (t !== LIVERY_TILE.plain) {
      // two racing stripes down the middle, a thin line between
      x.fillStyle = wide;
      x.fillRect(ox + 16, oy, 11, 64);
      x.fillRect(ox + 37, oy, 11, 64);
      x.fillStyle = thin;
      x.fillRect(ox + 30, oy, 4, 64);
    }
    if (emblem && t === LIVERY_TILE.side) x.drawImage(emblem, ox + 22, oy + 4, 28, 28);
    if (emblem && t === LIVERY_TILE.bonnet) x.drawImage(emblem, ox + 18, oy + 18, 28, 28);
  }
  return pixelTexture(T, c);
}

/** Each face of a box geometry (its groups: +x, -x, +y, -y, +z, -z) on a livery tile */
function liveryUV(geom, tiles) {
  const uv = geom.attributes.uv;
  tiles.forEach((tile, face) => {
    const u0 = (tile % 3) / 3, v0 = 1 - (Math.floor(tile / 3) + 1) / 2;
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, u0 + uv.getX(i) / 3, v0 + uv.getY(i) / 2);
  });
  return geom;
}

/**
 * A head's texture: the skin (or fur) all around, the PixelLab face on its front
 * (its plain background keyed out to the skin), for a sphere's own UVs
 */
function faceTexture(T, face, skin, crop, top = 16) {
  const [c, x] = canvas(256, 128);
  x.fillStyle = skin;
  x.fillRect(0, 0, 256, 128);
  if (face) {
    const [k, kx] = canvas(64, 64);
    kx.drawImage(face, crop[0], crop[1], crop[2], crop[3], 0, 0, 64, 64);
    const img = kx.getImageData(0, 0, 64, 64);
    const d = img.data;
    const bg = [d[0], d[1], d[2]];
    const s = new T.Color(skin);
    const sk = [Math.round(s.r * 255), Math.round(s.g * 255), Math.round(s.b * 255)];
    for (let i = 0; i < d.length; i += 4) {
      const near = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 40;
      if (near || d[i + 3] < 128) [d[i], d[i + 1], d[i + 2], d[i + 3]] = [...sk, 255];
    }
    kx.putImageData(img, 0, 0);
    // the sphere's front is at u = 0.25: the face spans about a quarter of its width
    x.drawImage(k, 24, top, 80, 96);
  }
  return pixelTexture(T, c);
}

/* --------------------------------------------------- the pilots' atlases -- */

/** A small seeded random generator: the drawn textures are the same every time */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A pilot's atlas: 4 × 4 tiles of 128 px, each drawn in 64 × 64 "pixels" of 2 × 2 */
const ATLAS = 512, GRID = 4, CELLS = 64;

/**
 * The tile painters: px(x, y, colour) sets a pixel (wrapping), clear(x, y) makes it
 * transparent; R is the tile's random; c its colours [base, dark, light, …]
 */
const PAINT = {
  plain(px, R, [base, dark, light]) {
    for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) px(x, y, base);
    for (let i = 0; i < 160; i++) px(R() * CELLS, R() * CELLS, R() < 0.5 ? dark : light);
  },
  fur(px, R, [base, dark, light]) {
    PAINT.plain(px, R, [base, base, base]);
    // tufts: short strands, curling, in a darker and a lighter tone
    for (let i = 0; i < 420; i++) {
      const x = R() * CELLS, y = R() * CELLS, len = 3 + R() * 5, col = R() < 0.55 ? dark : light, bend = R() < 0.5 ? -1 : 1;
      for (let k = 0; k < len; k++) px(x + (k > len / 2 ? bend : 0), y + k, col);
    }
  },
  furEdge(px, R, c, clear) {
    PAINT.fur(px, R, c);
    // the cloak's hem: ragged tufts, transparent below
    for (let x = 0; x < CELLS; x += 2) {
      const h = 1 + Math.floor(R() * 7);
      for (let y = CELLS - h; y < CELLS; y++) clear(x, y), clear(x + 1, y);
      px(x, CELLS - h - 1, c[1]);
    }
  },
  weave(px, R, [base, dark, light]) {
    for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) px(x, y, (x + y) % 4 < 2 ? base : dark);
    for (let i = 0; i < 60; i++) px(R() * CELLS, R() * CELLS, light);
  },
  trim(px, R, [base, dark, light, gold, cream, edge]) {
    PAINT.weave(px, R, [base, dark, light]);
    // an embroidered hem: a gold band, a cream zigzag, red knots on its points
    for (let x = 0; x < CELLS; x++) {
      for (let y = 46; y < 60; y++) px(x, y, gold);
      px(x, 45, edge), px(x, 60, edge), px(x, 61, edge);
      const z = Math.abs((x % 12) - 6);
      px(x, 49 + z, cream), px(x, 50 + z, cream);
      if (x % 12 === 0) px(x, 52, edge), px(x + 1, 52, edge);
    }
  },
  leather(px, R, [base, dark, light, stitch]) {
    PAINT.plain(px, R, [base, base, base]);
    for (let i = 0; i < 90; i++) {
      const x = R() * CELLS, y = R() * CELLS, col = R() < 0.7 ? dark : light;
      px(x, y, col), px(x + 1, y, col);
    }
    for (let x = 0; x < CELLS; x++) {
      px(x, 0, dark), px(x, CELLS - 1, dark);
      if (x % 4 < 2) px(x, 3, stitch), px(x, CELLS - 4, stitch);
    }
  },
  metal(px, R, [base, dark, light]) {
    // brighter on top, ridges down the dome, a band of rivets at the rim
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) px(x, y, y < 20 && (x + y) % 7 === 0 ? light : base);
    }
    for (let y = 0; y < 50; y++) for (let x = 0; x < CELLS; x += 16) px(x, y, dark), px(x + 1, y, light);
    for (let x = 0; x < CELLS; x++) {
      for (let y = 50; y < 61; y++) px(x, y, dark);
      px(x, 50, light);
      if (x % 8 === 4) px(x, 54, light), px(x + 1, 54, light), px(x, 55, light), px(x + 1, 56, base);
    }
  },
  hair(px, R, [base, dark, light]) {
    PAINT.plain(px, R, [base, base, base]);
    // long strands running down
    for (let i = 0; i < 160; i++) {
      const x = R() * CELLS, y = R() * CELLS, len = 4 + R() * 9, col = R() < 0.5 ? dark : light;
      for (let k = 0; k < len; k++) px(x, y + k, col);
    }
  },
  horn(px, R, [bone, tip, ring]) {
    const a = new Color3(bone), b = new Color3(tip);
    for (let y = 0; y < CELLS; y++) {
      const col = b.mix(a, Math.min(1, y / 40));
      for (let x = 0; x < CELLS; x++) px(x, y, y % 9 === 0 && y > 8 ? ring : col);
    }
  },
  wraps(px, R, [linen, strap, dark]) {
    // leg wraps: linen, crossed by leather straps
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        const d = (x + y) % 16, e = (x - y + 64) % 16;
        px(x, y, d < 3 || e < 3 ? strap : y % 3 === 0 ? dark : linen);
      }
    }
  },
  knit(px, R, [base, dark, light]) {
    // knitted rows of little V's, a light stripe every 16 rows
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        const v = (x % 4 === 0 || x % 4 === 3) === (y % 2 === 0);
        px(x, y, y % 16 > 11 ? (v ? light : base) : v ? dark : base);
      }
    }
  },
  glass(px, R, [base, dark, light]) {
    for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) px(x, y, y > 40 ? dark : base);
    for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) if (Math.abs(x - y - 8) < 4 || Math.abs(x - y + 14) < 2) px(x, y, light);
  },
  glove(px, R, [base, dark, light]) {
    PAINT.plain(px, R, [base, dark, light]);
    for (let y = 0; y < CELLS; y++) for (const x of [21, 42]) if (y % 3) px(x, y, dark);
  },
  treadSlick(px, R, [base, dark, light]) {
    PAINT.plain(px, R, [base, dark, base]);
    for (let x = 0; x < CELLS; x++) px(x, 31, light), px(x, 6, dark), px(x, 57, dark);
  },
  treadClassic(px, R, [base, dark, light]) {
    PAINT.plain(px, R, [base, dark, base]);
    // two grooves around, sipes slanting between them
    for (let x = 0; x < CELLS; x++) {
      for (const y of [20, 21, 22, 41, 42, 43]) px(x, y, dark);
      px(x, 23, light), px(x, 44, light);
      if (x % 8 < 2) for (let y = 4; y < 60; y++) if (y < 20 || y > 44 || (y > 23 && y < 41)) px(x + (y >> 3), y, dark);
    }
  },
  treadOffroad(px, R, [base, dark, light]) {
    // big staggered blocks, deep grooves, a lit edge on each block
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        const row = Math.floor(y / 16), bx = (x + (row % 2) * 8) % 16, by = y % 16;
        const groove = bx < 4 || by < 3;
        px(x, y, groove ? dark : bx === 4 || by === 3 ? light : base);
      }
    }
  },
  sidewall(px, R, [base, dark, light]) {
    // rows = from the rim (bottom) to the tread (top): a bead, lettering, a shoulder
    PAINT.plain(px, R, [base, base, base]);
    for (let x = 0; x < CELLS; x++) {
      px(x, 56, light), px(x, 57, dark), px(x, 4, dark), px(x, 5, dark);
      if (x % 16 < 10) for (let y = 26; y < 34; y++) if ((x + y) % 3) px(x, y, light);
    }
  },
  rimSlick(px, R, [base, dark, light]) {
    // a racing rim seen face on: a lip, five round holes, a hub and its nuts
    PAINT.radial(px, (d, a) => {
      if (d > 30) return null;
      if (d > 27) return light;
      for (let k = 0; k < 5; k++) {
        const ha = (k / 5) * Math.PI * 2, hx = Math.cos(ha) * 17, hy = Math.sin(ha) * 17;
        if (Math.hypot(Math.cos(a) * d - hx, Math.sin(a) * d - hy) < 6) return dark;
      }
      if (d < 4) return light;
      if (d < 8) return dark;
      return base;
    });
  },
  rimClassic(px, R, [base, dark, light]) {
    PAINT.radial(px, (d, a) => {
      if (d > 30) return null;
      if (d > 26) return light;
      if (d < 7) return d < 4 ? light : base;
      const k = (a / (Math.PI * 2)) * 6;
      return Math.abs(k - Math.round(k)) < 0.14 ? base : dark;
    });
  },
  rimOffroad(px, R, [base, dark, light]) {
    PAINT.radial(px, (d, a) => {
      if (d > 30) return null;
      const k = (a / (Math.PI * 2)) * 12;
      if (d > 24) return Math.abs(k - Math.round(k)) < 0.18 && d < 29 ? light : base;
      const s = (a / (Math.PI * 2)) * 8;
      if (d > 12 && d < 21 && Math.abs(s - Math.round(s)) < 0.22) return dark;
      if (d < 8) return d < 5 ? light : dark;
      return base;
    });
  },
  radial(px, f) {
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        const dx = x - 31.5, dy = y - 31.5, c = f(Math.hypot(dx, dy), (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2));
        if (c) px(x, y, c);
      }
    }
  },
  brushed(px, R, [base, dark, light]) {
    PAINT.plain(px, R, [base, base, base]);
    for (let i = 0; i < 70; i++) {
      const x = R() * CELLS, y = R() * CELLS, len = 6 + R() * 14, col = R() < 0.5 ? dark : light;
      for (let k = 0; k < len; k++) px(x + k, y, col);
    }
    for (const [x, y] of [[8, 8], [56, 8], [8, 56], [56, 56]]) px(x, y, light), px(x + 1, y + 1, dark);
  },
  chrome(px, R, [base, dark, light]) {
    // bands around a tube: one bright, one dark
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        const b = x % 32;
        px(x, y, b < 5 ? light : b < 8 ? base : b > 20 && b < 26 ? dark : base);
      }
    }
  },
  seat(px, R, [base, dark, light]) {
    // quilted diamonds, a button at each crossing
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        const d = (x + y) % 12, e = (x - y + 64) % 12;
        px(x, y, d === 0 || e === 0 ? dark : d === 1 || e === 1 ? light : base);
        if (d === 0 && e === 0) px(x, y, light);
      }
    }
  },
  engine(px, R, [base, dark, light]) {
    for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) px(x, y, y % 6 === 0 ? dark : y % 6 === 1 ? light : base);
    for (const [x, y] of [[6, 3], [58, 3], [6, 57], [58, 57], [32, 3], [32, 57]]) px(x, y, light);
  },
  planks(px, R, [base, dark, light]) {
    // planks along u, their grain, a seam between, nails at the joints
    PAINT.plain(px, R, [base, base, base]);
    for (let i = 0; i < 120; i++) {
      const x = R() * CELLS, y = R() * CELLS, len = 5 + R() * 16, col = R() < 0.6 ? dark : light;
      for (let k = 0; k < len; k++) px(x + k, y, col);
    }
    for (let y = 0; y < CELLS; y += 8) {
      for (let x = 0; x < CELLS; x++) px(x, y, dark);
      const j = (y * 5) % 32;
      px(j, y + 2, light), px(j, y + 5, light), px(j + 1, y + 1, dark), px(j + 1, y + 7, dark);
    }
  },
  panel(px, R, [base, dark, light]) {
    // a painted panel (tinted by the colour): seams and rivets
    PAINT.plain(px, R, [base, base, light]);
    for (let x = 0; x < CELLS; x++) px(x, 0, dark), px(x, 32, dark), px(x, 33, light);
    for (let y = 0; y < CELLS; y++) px(0, y, dark), px(1, y, light);
    for (let x = 4; x < CELLS; x += 8) px(x, 3, dark), px(x, 29, dark), px(x, 36, dark), px(x, 61, dark);
  },
  leaf(px, R, [base, dark, light]) {
    PAINT.plain(px, R, [base, dark, base]);
    for (let y = 0; y < CELLS; y++) {
      px(31, y, light), px(32, y, light);
      if (y % 8 === 0) for (let k = 1; k < 14; k++) px(32 + k, y - (k >> 1), light), px(31 - k, y - (k >> 1), light);
    }
  },
  grip(px, R, [base, dark, light]) {
    for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) px(x, y, (x + y * 2) % 10 < 2 ? dark : (x + y * 2) % 10 === 2 ? light : base);
  },
  carbon(px, R, [base, dark, light]) {
    for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) px(x, y, (Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? ((x + y) % 4 < 2 ? light : base) : dark);
  },
};

/** A tiny colour (hex in, css out) for the painters */
class Color3 {
  constructor(hex) {
    const n = parseInt(hex.slice(1), 16);
    this.c = [n >> 16, (n >> 8) & 255, n & 255];
  }
  mix(o, t) {
    const m = this.c.map((v, i) => Math.round(v + (o.c[i] - v) * t));
    return `rgb(${m.join(",")})`;
  }
}

/** Draws an atlas from its tiles: [painter, colours] in tile order */
function drawAtlas(T, tiles, seed) {
  const [c, x] = canvas(ATLAS, ATLAS);
  const size = ATLAS / GRID, cell = size / CELLS;
  tiles.forEach(([paint, colors], i) => {
    const ox = (i % GRID) * size, oy = Math.floor(i / GRID) * size;
    const wrap = (v) => ((Math.floor(v) % CELLS) + CELLS) % CELLS;
    const px = (cx, cy, col) => {
      x.fillStyle = col;
      x.fillRect(ox + wrap(cx) * cell, oy + wrap(cy) * cell, cell, cell);
    };
    const clear = (cx, cy) => x.clearRect(ox + wrap(cx) * cell, oy + wrap(cy) * cell, cell, cell);
    PAINT[paint](px, rng(seed + i * 97), colors, clear);
  });
  return pixelTexture(T, c);
}

/** Loki's atlas: what each tile is */
const LOKI = { fur: 0, cloak: 1, tunic: 2, hem: 3, leather: 4, steel: 5, hair: 6, horn: 7, trousers: 8, wraps: 9, skin: 10, gold: 11, boot: 12 };
const LOKI_TILES = [
  ["fur", ["#e9dcc0", "#d6c6a2", "#fbf3e0"]],
  ["furEdge", ["#e9dcc0", "#d0bf98", "#fbf3e0"]],
  ["weave", ["#9a3324", "#80291d", "#c0503e"]],
  ["trim", ["#9a3324", "#80291d", "#c0503e", "#d9a632", "#f3e6c4", "#4a140e"]],
  ["leather", ["#6a4424", "#4b2e17", "#8a5e36", "#e9d9b0"]],
  ["metal", ["#a3adb8", "#66707c", "#dfe6ee"]],
  ["hair", ["#c4622a", "#8a3a16", "#ee9a50"]],
  ["horn", ["#efe6cf", "#6e5e48", "#cdbf9f"]],
  ["weave", ["#6b6250", "#585040", "#8a7f68"]],
  ["wraps", ["#cbb994", "#5a3a22", "#b5a27c"]],
  ["plain", ["#e7b48e", "#d49c78", "#f3c6a4"]],
  ["plain", ["#e0b030", "#a87e1c", "#ffe27a"]],
  ["fur", ["#6e4a2c", "#4a301b", "#93704e"]],
];

/** Tooney's atlas */
const TOONEY = { fur: 0, belly: 1, knit: 2, pink: 3, leather: 4, steel: 5, glass: 6, glove: 7 };
const TOONEY_TILES = [
  ["fur", ["#f4e6cf", "#e6d4b6", "#fffaf0"]],
  ["fur", ["#fff7ea", "#f2e8d8", "#ffffff"]],
  ["knit", ["#d8352a", "#a82418", "#f6d36a"]],
  ["plain", ["#f4a2b8", "#e2849e", "#ffc4d4"]],
  ["leather", ["#7a4a26", "#55321a", "#9a6a40", "#e9d9b0"]],
  ["metal", ["#b7c0ca", "#6e7884", "#eef3f8"]],
  ["glass", ["#6cc8ec", "#2f7fb0", "#e8fbff"]],
  ["glove", ["#ffffff", "#d6d6e2", "#ffffff"]],
];

/**
 * The vehicles' atlas, shared by all: tyres, rims, metals, seat, engine, wood,
 * a painted panel, leaves, a grip, carbon. The light ones are tinted by the
 * vertex colour (the rim colour, the pilot's colour, the oak's)
 */
const GEAR = { slick: 0, classic: 1, offroad: 2, sidewall: 3, rimSlick: 4, rimClassic: 5, rimOffroad: 6, metal: 7, chrome: 8, seat: 9, engine: 10, planks: 11, panel: 12, leaf: 13, grip: 14, carbon: 15 };
const GEAR_TILES = [
  ["treadSlick", ["#2a2830", "#1a1920", "#4a4852"]],
  ["treadClassic", ["#2a2830", "#141318", "#45434d"]],
  ["treadOffroad", ["#2e2c34", "#121116", "#4c4a54"]],
  ["sidewall", ["#2a2830", "#18171d", "#5a5862"]],
  ["rimSlick", ["#e4e8ee", "#3a3d44", "#ffffff"]],
  ["rimClassic", ["#e4e8ee", "#2a2c33", "#ffffff"]],
  ["rimOffroad", ["#e4e8ee", "#2a2c33", "#ffffff"]],
  ["brushed", ["#4a4a56", "#34343e", "#6a6a78"]],
  ["chrome", ["#c9d1da", "#7d8794", "#ffffff"]],
  ["seat", ["#e8e8e8", "#9a9a9a", "#ffffff"]],
  ["engine", ["#8a929c", "#4e545c", "#c4ccd4"]],
  ["planks", ["#a8723c", "#7a4e24", "#c48c52"]],
  ["panel", ["#f0f0f0", "#a8a8a8", "#ffffff"]],
  ["leaf", ["#4cbc44", "#2f8a2c", "#8ee07c"]],
  ["grip", ["#2b2a33", "#141318", "#4a4852"]],
  ["carbon", ["#2a2a30", "#18181c", "#44444c"]],
];

/** Collects textured geometries, their UVs moved into a tile of the pilot's atlas */
class TexParts {
  constructor(T, detail) {
    this.T = T;
    this.detail = detail;
    this.pos = [];
    this.uv = [];
    this.col = [];
  }
  seg(n) {
    return Math.max(3, Math.round(n * this.detail));
  }
  /** A geometry on a tile, tinted by `color` (white: the tile as drawn) */
  add(geom, tile, matrix, color = "#ffffff", shade = 1) {
    const c = new this.T.Color(color).multiplyScalar(shade);
    const g = geom.index ? geom.toNonIndexed() : geom;
    if (matrix) g.applyMatrix4(matrix);
    const s = 1 / GRID, e = 0.75 / ATLAS;
    const u0 = (tile % GRID) * s, v0 = 1 - (Math.floor(tile / GRID) + 1) * s;
    const p = g.attributes.position.array, uv = g.attributes.uv.array;
    const clamp = (v) => Math.min(1, Math.max(0, v));
    for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
      this.pos.push(p[i], p[i + 1], p[i + 2]);
      this.uv.push(u0 + e + clamp(uv[j]) * (s - 2 * e), v0 + e + clamp(uv[j + 1]) * (s - 2 * e));
      this.col.push(c.r, c.g, c.b);
    }
    geom.dispose();
    if (g !== geom) g.dispose();
  }
  mesh(material) {
    const T = this.T;
    if (!this.pos.length) return new T.Group();
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new T.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return new T.Mesh(g, material);
  }
}

/** The materials: the flat one, and the textured ones made from the PixelLab images */
export function materials(T, images = {}) {
  const flat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const tex = (t) => new T.MeshLambertMaterial({ map: t, flatShading: true });
  const livery = {}, face = {};
  for (const p of PILOTS.filter((p) => p.built)) {
    livery[p.id] = tex(liveryAtlas(T, p.livery, images["embleme-" + p.id]));
    const crop = p.id === "tooney" ? [10, 22, 44, 40] : [8, 6, 48, 58];
    face[p.id] = tex(faceTexture(T, images["visage-" + p.id], p.skin, crop, p.id === "loki" ? 30 : 16));
  }
  let carrot = null;
  if (images["peau-carotte"]) {
    const t = pixelTexture(T, images["peau-carotte"], true);
    t.repeat.set(3, 2);
    carrot = tex(t);
  }
  const atlas = (tiles, seed) => new T.MeshLambertMaterial({ map: drawAtlas(T, tiles, seed), vertexColors: true, flatShading: true, side: T.DoubleSide, alphaTest: 0.5 });
  const pilot = { loki: atlas(LOKI_TILES, 7), tooney: atlas(TOONEY_TILES, 11) };
  const gear = atlas(GEAR_TILES, 3);
  return { flat, livery, face, carrot, pilot, gear };
}

/* ---------------------------------------------------------------- wheels -- */

/** A matrix placing a piece's y axis along `dir` (a tube between two points) */
function along(T, from, to, sx = 1, sz = 1) {
  const a = new T.Vector3(...from), b = new T.Vector3(...to);
  const d = b.clone().sub(a);
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize());
  return { m: new T.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new T.Vector3(sx, 1, sz)), len: d.length() };
}

/** A rod (open cylinder) from one point to another, into G */
function rod(T, G, from, to, r, tile, color, sides = 6) {
  const { m, len } = along(T, from, to);
  G.add(new T.CylinderGeometry(r, r, len, sides, 1, true), tile, m, color);
}

const LATHE_X = (T) => M(T, 0, 0, 0, 0, 0, Math.PI / 2);

/**
 * A wheel: spins around x. A rounded tyre (tread texture: slick, grooves or big
 * blocks), its sidewalls, a recessed rim face on the outer side (`side` = +1 or -1
 * along x) in `rim` colour, its barrel and hub
 */
export function buildWheel(T, mats, type, detail, rim = STEEL, side = 1) {
  const spec = WHEELS.find((w) => w.id === type) ?? WHEELS[1];
  const G = new TexParts(T, detail);
  const { r, w } = spec;
  const seg = G.seg(12);
  const tread = { slick: GEAR.slick, classique: GEAR.classic, "tout-terrain": GEAR.offroad }[type];
  const face = { slick: GEAR.rimSlick, classique: GEAR.rimClassic, "tout-terrain": GEAR.rimOffroad }[type];
  const rr = r * (type === "tout-terrain" ? 0.58 : type === "slick" ? 0.66 : 0.62);
  const h = w / 2;
  const lathe = (pts) => new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), seg);
  G.add(lathe([[r * 0.9, -h], [r, -h * 0.55], [r, h * 0.55], [r * 0.9, h]]), tread, LATHE_X(T));
  for (const s of [-1, 1]) G.add(lathe([[rr, s * h * 0.94], [r * 0.9, s * h]]), GEAR.sidewall, LATHE_X(T));
  // the rim: its face recessed on the outer side, a plain disc inside
  const out = side * h * 0.35;
  G.add(new T.CircleGeometry(rr, seg), face, M(T, out, 0, 0, 0, (side * Math.PI) / 2, 0), rim);
  G.add(new T.CylinderGeometry(rr, rr, h * 0.6, seg, 1, true), GEAR.chrome, M(T, side * h * 0.65, 0, 0, 0, 0, Math.PI / 2), rim, 0.8);
  G.add(new T.CircleGeometry(rr, seg), GEAR.metal, M(T, -side * h * 0.94, 0, 0, 0, (-side * Math.PI) / 2, 0));
  G.add(new T.CylinderGeometry(r * 0.13, r * 0.16, h * 0.5, 6), GEAR.chrome, M(T, out + side * h * 0.2, 0, 0, 0, 0, Math.PI / 2), rim);
  const g = new T.Group();
  g.add(G.mesh(mats.gear));
  g.userData.r = r;
  return g;
}

/* -------------------------------------------------------------- vehicles -- */

/**
 * A vehicle (unscaled, for the gabarit "moyen"): its group, the mount points of
 * its wheels, seat, steering wheel and accessories, its footprint (collision)
 */
export function buildVehicle(T, mats, kind, opts) {
  const { detail = 1, color = "#d04050", livery = null, wheel = "classique", rim = STEEL, accessory = "aucun" } = opts;
  // the stock exhausts, replaced by the bigger ones of the accessory
  const stock = accessory !== "echappement";
  const spec = WHEELS.find((w) => w.id === wheel) ?? WHEELS[1];
  const lift = spec.r - BASE_WHEEL_R;
  const root = new T.Group();
  const body = new T.Group();
  body.position.y = lift;
  root.add(body);
  const G = new TexParts(T, detail);
  const sg = (n) => G.seg(n);
  const near = detail >= 1;
  const mounts = {};
  let foot;
  const Y = new T.Vector3(0, 1, 0);
  const pipe = (pts, r, tile, col, sides = sg(6)) => G.add(tube(T, pts, pts.map(() => r), sides, Y), tile, null, col);

  if (kind === "kart") {
    // the livery's panels: each face on its own tile of the livery
    const L = LIVERY_TILE;
    const tex = livery && mats.livery[livery];
    const panel = (geom, tiles, m) => {
      if (tex) {
        const mesh = new T.Mesh(liveryUV(geom, tiles), tex);
        mesh.applyMatrix4(m);
        body.add(mesh);
      } else G.add(geom, GEAR.panel, m, color);
    };
    for (const s of [-1, 1]) {
      const sides = s > 0 ? [L.side, L.plain] : [L.plain, L.side];
      panel(taperBox(T, 0.22, 0.17, 0.84, 0.8, 0.75), [...sides, L.top, L.plain, L.front, L.plain], M(T, s * 0.42, 0.24, -0.06));
    }
    panel(taperBox(T, 0.62, 0.2, 0.56, 0.55, 0.5), [L.sideBare, L.sideBare, L.bonnet, L.plain, L.front, L.plain], M(T, 0, 0.25, 0.6));
    // the frame: a floor pan, tube rails, bumpers front and back, side bars
    G.add(taperBox(T, 0.8, 0.03, 1.5, 0.8, 1), GEAR.metal, M(T, 0, 0.12, 0));
    for (const s of [-1, 1]) {
      rod(T, G, [s * 0.34, 0.13, -0.78], [s * 0.3, 0.13, 0.82], 0.024, GEAR.chrome, DARK, sg(6));
      pipe([[s * 0.32, 0.13, 0.42], [s * 0.5, 0.15, 0.32], [s * 0.56, 0.16, 0.12], [s * 0.56, 0.16, -0.16], [s * 0.5, 0.15, -0.36], [s * 0.33, 0.13, -0.46]], 0.022, GEAR.chrome, STEEL);
    }
    pipe([[-0.3, 0.13, 0.8], [-0.4, 0.15, 0.88], [-0.2, 0.16, 0.95], [0.2, 0.16, 0.95], [0.4, 0.15, 0.88], [0.3, 0.13, 0.8]], 0.026, GEAR.chrome, STEEL);
    pipe([[-0.34, 0.14, -0.76], [-0.5, 0.17, -0.86], [-0.3, 0.19, -0.93], [0.3, 0.19, -0.93], [0.5, 0.17, -0.86], [0.34, 0.14, -0.76]], 0.026, GEAR.chrome, STEEL);
    // the axles and the front stub axles
    rod(T, G, [-0.6, BASE_WHEEL_R, -0.6], [0.6, BASE_WHEEL_R, -0.6], 0.022, GEAR.metal, "#ffffff", sg(6));
    for (const s of [-1, 1]) rod(T, G, [s * 0.3, BASE_WHEEL_R - 0.06, 0.6], [s * 0.6, BASE_WHEEL_R, 0.6], 0.02, GEAR.metal, "#ffffff", sg(5));
    // the dashboard, the bucket seat (quilted), the engine and its exhausts
    G.add(new T.BoxGeometry(0.66, 0.035, 0.12), GEAR.carbon, M(T, 0, 0.36, 0.38, -0.25, 0, 0));
    G.add(new T.BoxGeometry(0.42, 0.06, 0.36), GEAR.seat, M(T, 0, 0.18, -0.14), "#5a2a3a");
    G.add(new T.CylinderGeometry(0.23, 0.2, 0.42, sg(12), 1, true, Math.PI * 0.55, Math.PI * 0.9), GEAR.seat, M(T, 0, 0.38, -0.2, -0.22, 0, 0, 1, 1, 0.62), "#5a2a3a");
    G.add(new T.TorusGeometry(0.215, 0.022, 4, sg(12), Math.PI * 0.9), GEAR.grip, M(T, 0, 0.6, -0.27, Math.PI / 2 - 0.22, 0, Math.PI * 0.05, 1, 0.62, 1));
    G.add(new T.BoxGeometry(0.3, 0.2, 0.26), GEAR.engine, M(T, 0, 0.26, -0.64));
    G.add(new T.CylinderGeometry(0.09, 0.1, 0.16, sg(8)), GEAR.engine, M(T, 0, 0.44, -0.64, 0, 0, 0), "#d0d4da");
    if (near) for (let i = 0; i < 4; i++) G.add(new T.CylinderGeometry(0.13, 0.13, 0.012, sg(8)), GEAR.metal, M(T, 0, 0.39 + i * 0.035, -0.64), "#c0c4ca");
    G.add(new T.CylinderGeometry(0.07, 0.07, 0.14, sg(8)), GEAR.chrome, M(T, -0.22, 0.32, -0.62, 0, 0, Math.PI / 2), "#d8352a");
    if (stock) for (const e of [-1, 1]) pipe([[0.1 * e, 0.3, -0.6], [0.16 * e, 0.27, -0.7], [0.14 * e, 0.29, -0.8], [0.12 * e, 0.3, -0.85]], 0.024, GEAR.chrome, STEEL);
    mounts.wheels = [
      { x: -0.6, z: 0.6, front: true },
      { x: 0.6, z: 0.6, front: true },
      { x: -0.6, z: -0.6, front: false },
      { x: 0.6, z: -0.6, front: false },
    ];
    mounts.seat = new T.Vector3(0, 0.24, -0.14);
    mounts.steer = new T.Vector3(0, 0.5, 0.22);
    mounts.wing = new T.Vector3(0, 0.44, -0.8);
    mounts.exhaust = [new T.Vector3(-0.12, 0.3, -0.86), new T.Vector3(0.12, 0.3, -0.86)];
    mounts.bumper = new T.Vector3(0, 0.17, 0.95);
    mounts.antenna = new T.Vector3(-0.36, 0.34, -0.7);
    foot = { w: 1.4, l: 1.9, h: 1.0 };
  } else if (kind === "drakkar") {
    // the hull: oak strakes lofted along z (planks along the hull), open on top
    const n = sg(8);
    const zs = [-0.95, -0.7, -0.35, 0, 0.35, 0.7, 0.95];
    const half = (z) => 0.6 * Math.cos((z / 1.05) * (Math.PI / 2)) ** 0.7 + 0.04;
    const rimY = (z) => 0.62 + 0.06 * (z / 0.95) ** 2;
    const rings = zs.map((z) => {
      const w = half(z), depth = 0.42 + 0.1 * Math.abs(z);
      return Array.from({ length: n + 1 }, (_, i) => {
        const a = Math.PI * (i / n);
        return [Math.cos(a) * w, rimY(z) - Math.sin(a) * depth, z];
      });
    });
    const pos = [], uv = [];
    const vtx = (p, u, v) => (pos.push(...p), uv.push(u, v));
    for (let k = 0; k < rings.length - 1; k++) {
      for (let i = 0; i < n; i++) {
        const [a, b, c, d] = [rings[k][i], rings[k][i + 1], rings[k + 1][i + 1], rings[k + 1][i]];
        const [u0, u1, v0, v1] = [k / (zs.length - 1), (k + 1) / (zs.length - 1), i / n, (i + 1) / n];
        vtx(a, u0, v0), vtx(b, u0, v1), vtx(c, u1, v1), vtx(a, u0, v0), vtx(c, u1, v1), vtx(d, u1, v0);
      }
    }
    for (const s of [-1, 1]) {
      const r = rings[s > 0 ? rings.length - 1 : 0];
      const tip = [0, 0.6, 1.07 * s];
      for (let i = 0; i < n; i++) vtx(r[i], 0.5, i / n), vtx(r[i + 1], 0.5, (i + 1) / n), vtx(tip, 0.5 + s * 0.1, 0.5);
    }
    const hull = new T.BufferGeometry();
    hull.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    hull.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    G.add(hull, GEAR.planks);
    // the gunwales, darker; the deck; planks over the wheels (the tyres hidden)
    for (const s of [-1, 1]) pipe(zs.map((z) => [s * half(z), rimY(z) + 0.01, z]), 0.03, GEAR.planks, "#8a6a4a");
    G.add(new T.BoxGeometry(0.62, 0.04, 1.7), GEAR.planks, M(T, 0, 0.2, 0), "#9a8a7a");
    const cover = spec.r + BASE_WHEEL_R + 0.03;
    for (const z of [0.56, -0.56]) G.add(new T.BoxGeometry(0.8, 0.04, 0.34), GEAR.planks, M(T, 0, cover, z));
    // the dragon: a carved neck rising from the bow, its head, jaw, eyes, horns and
    // mane; a curl at the stern
    const sides = sg(8);
    const WOOD = "#c89a6a";
    G.add(tube(T, [[0, 0.56, 1.0], [0, 0.74, 1.12], [0, 0.95, 1.17], [0, 1.1, 1.13], [0, 1.2, 1.2], [0, 1.24, 1.32], [0, 1.22, 1.44]], [0.11, 0.1, 0.09, 0.085, 0.09, 0.08, 0.05], sides), GEAR.planks, null, WOOD);
    G.add(tube(T, [[0, 1.13, 1.22], [0, 1.1, 1.32], [0, 1.1, 1.4]], [0.05, 0.045, 0.03], sg(6)), GEAR.planks, null, "#8a6a4a");
    G.add(tube(T, [[0, 0.58, -1.0], [0, 0.76, -1.1], [0, 0.94, -1.14], [0, 1.06, -1.08], [0, 1.09, -0.98], [0, 1.03, -0.92]], [0.09, 0.08, 0.07, 0.06, 0.045, 0.03], sides), GEAR.planks, null, WOOD);
    for (const s of [-1, 1]) {
      G.add(new T.IcosahedronGeometry(0.026, 0), GEAR.panel, M(T, s * 0.07, 1.27, 1.3), "#ffd23d");
      G.add(new T.ConeGeometry(0.03, 0.16, 5), GEAR.panel, M(T, s * 0.05, 1.33, 1.16, -0.7, 0, s * 0.35), "#efe6cf");
    }
    if (near) {
      for (let i = 0; i < 5; i++) G.add(new T.ConeGeometry(0.03, 0.08, 4), GEAR.planks, M(T, 0, 0.8 + i * 0.09, 1.07 + Math.sin(i) * 0.05, -0.9, 0, 0), "#7a5a3a");
      for (let i = 0; i < 4; i++) G.add(new T.ConeGeometry(0.012, 0.035, 3), GEAR.panel, M(T, (i - 1.5) * 0.02, 1.08, 1.36 + (i % 2) * 0.02, Math.PI, 0, 0), "#ffffff");
    }
    // shields on both sides: painted halves (the middle ones in the pilot's colour),
    // an iron rim, a boss
    for (const s of [-1, 1]) {
      for (const z of [-0.5, 0, 0.5]) {
        const m = M(T, s * (half(z) + 0.03), 0.5, z, 0, 0, Math.PI / 2);
        G.add(new T.CylinderGeometry(0.13, 0.13, 0.03, sg(10), 1, false, 0, Math.PI), GEAR.panel, m, z === 0 ? color : "#c8302a");
        G.add(new T.CylinderGeometry(0.13, 0.13, 0.03, sg(10), 1, false, Math.PI, Math.PI), GEAR.panel, m, "#efe6cf");
        G.add(new T.TorusGeometry(0.13, 0.012, 3, sg(10)), GEAR.metal, M(T, s * (half(z) + 0.035), 0.5, z, 0, Math.PI / 2, 0), "#c0c4ca");
        G.add(new T.SphereGeometry(0.04, sg(6), 3, 0, Math.PI * 2, 0, Math.PI / 2), GEAR.chrome, M(T, s * (half(z) + 0.045), 0.5, z, 0, 0, -s * Math.PI / 2), "#c0c4ca");
      }
    }
    G.add(new T.BoxGeometry(0.42, 0.06, 0.36), GEAR.seat, M(T, 0, 0.26, -0.14), "#6a4a2a");
    G.add(new T.BoxGeometry(0.44, 0.36, 0.08), GEAR.planks, M(T, 0, 0.44, -0.34, -0.2, 0, 0), "#9a7a5a");
    if (stock) for (const e of [-1, 1]) {
      rod(T, G, [e * 0.12, 0.42, -0.86], [e * 0.15, 0.43, -1.1], 0.032, GEAR.chrome, STEEL, sg(8));
      G.add(new T.TorusGeometry(0.034, 0.01, 3, sg(8)), GEAR.metal, M(T, e * 0.15, 0.43, -1.1), "#6a6e76");
    }
    mounts.wheels = [
      { x: -0.46, z: 0.56, front: true },
      { x: 0.46, z: 0.56, front: true },
      { x: -0.46, z: -0.56, front: false },
      { x: 0.46, z: -0.56, front: false },
    ];
    mounts.seat = new T.Vector3(0, 0.29, -0.14);
    mounts.steer = new T.Vector3(0, 0.6, 0.2);
    mounts.wing = new T.Vector3(0, 0.62, -0.86);
    mounts.exhaust = [new T.Vector3(-0.15, 0.43, -1.12), new T.Vector3(0.15, 0.43, -1.12)];
    mounts.bumper = new T.Vector3(0, 0.3, 1.1);
    mounts.antenna = new T.Vector3(-0.3, 0.6, -0.7);
    foot = { w: 1.3, l: 2.5, h: 1.3 };
  } else {
    // the carrot: a ridged cone lying along z, its tip forward, a rounded back, its
    // skin (PixelLab), and a tuft of sprigs behind
    const seg = sg(12);
    const cone = new T.CylinderGeometry(0.06, 0.42, 1.75, seg, 7, true);
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const ring = Math.round((p.getY(i) / 1.75 + 0.5) * 7);
      const k = ring % 2 ? 0.96 : 1.02;
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k * 0.92);
    }
    cone.computeVertexNormals();
    const back = new T.SphereGeometry(0.42 * 1.02, seg, sg(4), 0, Math.PI * 2, 0, Math.PI / 2);
    const coneM = M(T, 0, 0.42, 0.05, Math.PI / 2, 0, 0);
    const backM = M(T, 0, 0.42, -0.825, -Math.PI / 2, 0, 0, 1, 0.42, 0.92);
    if (mats.carrot) {
      for (const [g, m] of [[cone, coneM], [back, backM]]) {
        const mesh = new T.Mesh(g, mats.carrot);
        mesh.applyMatrix4(m);
        body.add(mesh);
      }
    } else {
      G.add(cone, GEAR.panel, coneM, "#f07a1c");
      G.add(back, GEAR.panel, backM, "#f07a1c");
    }
    // the cockpit's leather rim, the tuft of sprigs (stems and veined leaves)
    G.add(new T.TorusGeometry(0.28, 0.04, 4, sg(12)), GEAR.seat, M(T, 0, 0.64, -0.18, Math.PI / 2, 0, 0, 1, 1.25, 1), "#6a4424");
    G.add(new T.CylinderGeometry(0.27, 0.27, 0.06, sg(12)), GEAR.seat, M(T, 0, 0.6, -0.18, 0, 0, 0, 1, 1, 1.25), "#3a2412");
    const sprigs = near ? 4 : 3;
    for (let i = 0; i < sprigs; i++) {
      const a = ((i - (sprigs - 1) / 2) / (sprigs - 1)) * 1.1;
      const stem = new T.Vector3(Math.sin(a) * 0.5, Math.cos(a), -0.55).normalize();
      const foot0 = new T.Vector3(Math.sin(a) * 0.05, 0.62, -0.98);
      const mid = foot0.clone().addScaledVector(stem, 0.17);
      const q = new T.Quaternion().setFromUnitVectors(Y, stem);
      G.add(new T.CylinderGeometry(0.013, 0.02, 0.34, 5).applyQuaternion(q).translate(mid.x, mid.y, mid.z), GEAR.leaf, null, "#6aa060");
      const leaves = near ? 3 : 2;
      for (let k = 0; k < leaves; k++) {
        const c = foot0.clone().addScaledVector(stem, 0.3 + k * 0.08);
        const leaf = new T.SphereGeometry(0.05, sg(6), 4).scale(0.7, 1.4, 0.3).applyQuaternion(q).translate(c.x + (k % 2 ? 0.03 : -0.03), c.y, c.z);
        G.add(leaf, GEAR.leaf, null, k % 2 ? "#ffffff" : "#d8f0d0");
      }
    }
    G.add(new T.BoxGeometry(0.66, 0.04, 1.2), GEAR.metal, M(T, 0, 0.16, -0.05));
    rod(T, G, [-0.5, BASE_WHEEL_R, -0.58], [0.5, BASE_WHEEL_R, -0.58], 0.022, GEAR.metal, "#ffffff", sg(6));
    rod(T, G, [-0.48, BASE_WHEEL_R, 0.5], [0.48, BASE_WHEEL_R, 0.5], 0.02, GEAR.metal, "#ffffff", sg(6));
    G.add(new T.BoxGeometry(0.4, 0.34, 0.08), GEAR.seat, M(T, 0, 0.62, -0.36, -0.2, 0, 0), "#5a3a22");
    // two little exhausts poking out of the rounded back, the flames at their tips
    if (stock) for (const e of [-1, 1]) {
      rod(T, G, [e * 0.16, 0.31, -0.9], [e * 0.17, 0.32, -1.06], 0.034, GEAR.chrome, STEEL, sg(8));
      G.add(new T.TorusGeometry(0.036, 0.01, 3, sg(8)), GEAR.metal, M(T, e * 0.17, 0.32, -1.06), "#6a6e76");
    }
    mounts.wheels = [
      { x: -0.48, z: 0.5, front: true },
      { x: 0.48, z: 0.5, front: true },
      { x: -0.5, z: -0.58, front: false },
      { x: 0.5, z: -0.58, front: false },
    ];
    mounts.seat = new T.Vector3(0, 0.45, -0.16);
    mounts.steer = new T.Vector3(0, 0.74, 0.18);
    mounts.wing = new T.Vector3(0, 0.66, -0.74);
    mounts.exhaust = [new T.Vector3(-0.17, 0.32, -1.08), new T.Vector3(0.17, 0.32, -1.08)];
    mounts.bumper = new T.Vector3(0, 0.22, 0.86);
    mounts.antenna = new T.Vector3(-0.3, 0.6, -0.62);
    foot = { w: 1.24, l: 2.05, h: 1.2 };
  }

  // the steering column, from the dashboard up to the wheel, and the wheel facing
  // the pilot (perpendicular to the column): a taped grip, three spokes, a hub
  const s = mounts.steer;
  const dir = new T.Vector3(0, Math.cos(COLUMN_TILT), -Math.sin(COLUMN_TILT));
  const len = 0.36;
  const mid = s.clone().addScaledVector(dir, -len / 2 - 0.02);
  G.add(new T.CylinderGeometry(0.022, 0.026, len, 6, 1, true), GEAR.chrome, M(T, mid.x, mid.y, mid.z, -COLUMN_TILT, 0, 0), DARK);
  body.add(G.mesh(mats.gear));
  const steer = new T.Group();
  steer.position.copy(s);
  const base = Math.PI / 2 - COLUMN_TILT;
  steer.rotation.x = base;
  steer.userData.base = base;
  const SW = new TexParts(T, detail);
  SW.add(new T.TorusGeometry(0.11, 0.022, 5, SW.seg(14)), GEAR.grip);
  for (const a of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) SW.add(new T.BoxGeometry(0.1, 0.022, 0.016), GEAR.metal, M(T, Math.cos(a - Math.PI / 2) * 0.05, Math.sin(a - Math.PI / 2) * 0.05, 0, 0, 0, a - Math.PI / 2), "#c0c4ca");
  SW.add(new T.CylinderGeometry(0.035, 0.035, 0.03, 8), GEAR.chrome, M(T, 0, 0, 0, Math.PI / 2, 0, 0), color);
  steer.add(SW.mesh(mats.gear));
  body.add(steer);

  // the wheels; the front ones in a pivot that steers
  const wheels = [];
  for (const wm of mounts.wheels) {
    const pivot = new T.Group();
    pivot.position.set(wm.x, spec.r, wm.z);
    const w = buildWheel(T, mats, wheel, detail, rim, Math.sign(wm.x));
    pivot.add(w);
    root.add(pivot);
    wheels.push({ pivot, wheel: w, front: wm.front });
  }
  for (const k of ["seat", "steer", "wing", "bumper", "antenna"]) mounts[k].y += lift;
  for (const e of mounts.exhaust) e.y += lift;
  return { root, body, steer, wheels, mounts, foot, lift };
}

/* ----------------------------------------------------------- accessories -- */

/** An accessory on its mount; returns the exhausts' tips if it moves them */
export function buildAccessory(T, mats, id, mounts, color, detail) {
  const G = new TexParts(T, detail);
  const sg = (n) => G.seg(n);
  const g = new T.Group();
  const Y = new T.Vector3(0, 1, 0);
  let exhaust = null;
  if (id === "aileron") {
    // a cambered wing in the pilot's colour, a flap, carbon end plates, struts
    const m = mounts.wing;
    for (const s of [-1, 1]) rod(T, G, [m.x + s * 0.16, m.y - 0.02, m.z + 0.04], [m.x + s * 0.2, m.y + 0.3, m.z - 0.04], 0.02, GEAR.chrome, DARK, sg(6));
    const wing = new T.CylinderGeometry(1, 1, 0.84, sg(10), 1, false);
    wing.scale(0.13, 1, 0.025);
    G.add(wing, GEAR.panel, M(T, m.x, m.y + 0.31, m.z - 0.04, 0.18, 0, Math.PI / 2, 1, 1, 1), color);
    const flap = new T.CylinderGeometry(1, 1, 0.8, sg(8), 1, false);
    flap.scale(0.06, 1, 0.014);
    G.add(flap, GEAR.panel, M(T, m.x, m.y + 0.37, m.z - 0.17, 0.5, 0, Math.PI / 2), color, 0.85);
    for (const s of [-1, 1]) G.add(new T.BoxGeometry(0.02, 0.16, 0.34), GEAR.carbon, M(T, m.x + s * 0.43, m.y + 0.32, m.z - 0.08));
  } else if (id === "echappement") {
    // two chrome pipes curving up and back, a heat shield, dark tips
    exhaust = [];
    for (const e of mounts.exhaust) {
      const pts = [[e.x, e.y - 0.02, e.z + 0.2], [e.x, e.y, e.z + 0.04], [e.x, e.y + 0.06, e.z - 0.1], [e.x, e.y + 0.13, e.z - 0.22]];
      G.add(tube(T, pts, [0.05, 0.054, 0.058, 0.062], sg(8), new T.Vector3(1, 0, 0)), GEAR.chrome, null, "#ffffff");
      const tip = along(T, [e.x, e.y + 0.11, e.z - 0.2], [e.x, e.y + 0.155, e.z - 0.27]);
      G.add(new T.CylinderGeometry(0.07, 0.07, tip.len, sg(8), 1, true), GEAR.metal, tip.m, "#a0a4aa");
      if (detail >= 1) G.add(new T.CylinderGeometry(0.06, 0.06, 0.1, sg(8), 1, true, -Math.PI / 2, Math.PI), GEAR.panel, M(T, e.x, e.y + 0.03, e.z - 0.04, -1.0, 0, 0), color);
      exhaust.push(new T.Vector3(e.x, e.y + 0.16, e.z - 0.29));
    }
  } else if (id === "pare-choc") {
    // a curved bar in the pilot's colour, rubber ends, iron mounts, a skid plate
    const m = mounts.bumper;
    const bar = [[-0.56, 0, -0.08], [-0.46, 0, 0.04], [-0.24, 0, 0.1], [0.24, 0, 0.1], [0.46, 0, 0.04], [0.56, 0, -0.08]].map(([x, y, z]) => [m.x + x, m.y + y, m.z + z]);
    G.add(tube(T, bar, bar.map(() => 0.05), sg(8), Y), GEAR.panel, null, color);
    for (const s of [-1, 1]) {
      G.add(new T.SphereGeometry(0.065, sg(8), sg(5)), GEAR.grip, M(T, m.x + s * 0.56, m.y, m.z - 0.08));
      G.add(new T.BoxGeometry(0.05, 0.06, 0.16), GEAR.metal, M(T, m.x + s * 0.26, m.y, m.z - 0.0));
    }
    G.add(new T.BoxGeometry(0.5, 0.1, 0.04), GEAR.carbon, M(T, m.x, m.y - 0.04, m.z + 0.1, -0.2, 0, 0));
  } else if (id === "antenne") {
    // a spring at the base, a whip, a ball, a flag that waves
    const m = mounts.antenna;
    G.add(new T.CylinderGeometry(0.03, 0.035, 0.04, 6), GEAR.metal, M(T, m.x, m.y + 0.02, m.z));
    for (let i = 0; i < (detail >= 1 ? 4 : 2); i++) G.add(new T.TorusGeometry(0.018, 0.006, 3, 6), GEAR.chrome, M(T, m.x, m.y + 0.05 + i * 0.016, m.z, Math.PI / 2, 0, 0));
    G.add(new T.CylinderGeometry(0.008, 0.014, 0.66, 5, 1, true), GEAR.chrome, M(T, m.x, m.y + 0.42, m.z), DARK);
    G.add(new T.IcosahedronGeometry(0.045, 1), GEAR.panel, M(T, m.x, m.y + 0.76, m.z), color);
    const flag = new T.Group();
    flag.position.set(m.x, m.y + 0.62, m.z);
    const F = new TexParts(T, detail);
    const cloth = new T.PlaneGeometry(0.2, 0.12, 2, 1);
    F.add(cloth, GEAR.panel, M(T, 0, 0, -0.1, 0, Math.PI / 2, 0), color);
    flag.add(F.mesh(mats.gear));
    flag.userData.flag = true;
    g.add(flag);
  }
  g.add(G.mesh(mats.gear));
  return { group: g, exhaust };
}

/* ---------------------------------------------------------------- pilots -- */

/** A rounded limb along +z from its group's origin (a capsule) */
function limb(T, r, len, detail) {
  const g = new T.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 2, Math.max(5, Math.round(7 * detail)));
  g.applyMatrix4(M(T, 0, 0, len / 2, Math.PI / 2, 0, 0));
  return g;
}

/**
 * A pilot sitting at the origin (the seat), hands on a steering wheel at `steer`
 * (relative to the seat): torso, head and arms in their own groups; the face a
 * PixelLab texture on the head's sphere
 */
export function buildPilot(T, mats, id, steer, detail) {
  const P = new Parts(T, detail);
  const root = new T.Group();
  const torso = new T.Group();
  const head = new T.Group();
  const arms = [new T.Group(), new T.Group()];
  root.add(torso);
  torso.add(head);
  torso.add(arms[0], arms[1]);
  const t = new Parts(T, detail);
  const h = new Parts(T, detail);
  const a = [new Parts(T, detail), new Parts(T, detail)];
  const ears = [];
  const ico = (r) => new T.IcosahedronGeometry(r, detail >= 1 ? 1 : 0);
  const faceMesh = (r, sy) => {
    const m = new T.Mesh(new T.SphereGeometry(r, h.seg(12), h.seg(9)), mats.face[id] ?? mats.flat);
    m.scale.set(1, sy, 1);
    return m;
  };
  let reach;

  if (id === "loki") {
    // textured pieces, one atlas: legs (root), body (torso), head, arms
    const K = LOKI, mat = mats.pilot.loki;
    const L = new TexParts(T, detail), B = new TexParts(T, detail), H = new TexParts(T, detail);
    const A = [new TexParts(T, detail), new TexParts(T, detail)];
    const sg = (n) => L.seg(n);
    const lathe = (pts, seg, start = Math.PI, len = Math.PI * 2) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg, start, len);
    // legs: wool trousers, linen wraps crossed with straps, leather boots with fur cuffs
    for (const s of [-1, 1]) {
      L.add(new T.CylinderGeometry(0.088, 0.08, 0.3, sg(9), 1, true), K.trousers, M(T, s * 0.13, 0.07, 0.15, Math.PI / 2, 0, 0));
      L.add(new T.SphereGeometry(0.085, sg(9), sg(5)), K.trousers, M(T, s * 0.13, 0.07, 0.3));
      L.add(new T.CylinderGeometry(0.076, 0.068, 0.19, sg(9), 1, true), K.wraps, M(T, s * 0.135, 0.035, 0.38, -1.16, 0, 0));
      L.add(new T.TorusGeometry(0.075, 0.034, 4, sg(9)), K.boot, M(T, s * 0.14, 0.0, 0.46, 0.41, 0, 0));
      L.add(new T.CapsuleGeometry(0.07, 0.1, 2, sg(8)), K.leather, M(T, s * 0.14, -0.02, 0.53, Math.PI / 2, 0, 0, 1.05, 1, 0.85));
    }
    // the body: a red wool tunic, its embroidered hem, a belt and its gold buckle
    B.add(lathe([[0.2, 0.1], [0.265, 0.2], [0.285, 0.32], [0.28, 0.44], [0.255, 0.54], [0.2, 0.62], [0.1, 0.68], [0.05, 0.7]], sg(14)), K.tunic, M(T, 0, 0, 0, 0, 0, 0, 1, 1, 0.78));
    B.add(new T.CylinderGeometry(0.275, 0.315, 0.15, sg(14), 1, true), K.hem, M(T, 0, 0.1, 0, 0, Math.PI, 0, 1, 1, 0.84));
    B.add(new T.CylinderGeometry(0.287, 0.29, 0.065, sg(14), 1, true), K.leather, M(T, 0, 0.19, 0, 0, Math.PI, 0, 1, 1, 0.8));
    B.add(new T.BoxGeometry(0.1, 0.075, 0.03), K.gold, M(T, 0, 0.19, 0.235));
    // the fur: a thick collar, a cloak down the back with a ragged hem, shoulder pelts
    B.add(new T.TorusGeometry(0.15, 0.075, sg(6), sg(14)), K.fur, M(T, 0, 0.64, -0.01, Math.PI / 2, 0, 0, 1, 0.86, 1));
    B.add(lathe([[0.335, 0.08], [0.335, 0.28], [0.315, 0.46], [0.275, 0.58], [0.19, 0.66]], sg(14), Math.PI * 0.42, Math.PI * 1.16), K.cloak, M(T, 0, 0, -0.005, 0, 0, 0, 1, 1, 0.82));
    for (const s of [-1, 1]) {
      B.add(new T.SphereGeometry(0.125, sg(9), sg(4), 0, Math.PI * 2, 0, Math.PI / 2), K.fur, M(T, s * 0.26, 0.58, 0, 0, 0, -s * 0.45, 1.1, 0.8, 1.05));
    }
    // the head: the face a texture (eyes, nose, cheeks); a braided ginger beard and
    // moustache, hair down the back; the riveted helmet, its nose guard and horns
    head.add(faceMesh(0.155, 1.12));
    const beard = new T.CylinderGeometry(0.11, 0.035, 0.22, sg(10), 3);
    const bp = beard.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      if (Math.abs(bp.getY(i)) < 0.06) bp.setXYZ(i, bp.getX(i) * 1.15, bp.getY(i), bp.getZ(i) * 1.15);
    }
    H.add(beard, K.hair, M(T, 0, -0.18, 0.115, -0.5, 0, 0, 1, 1, 0.75));
    H.add(new T.SphereGeometry(0.164, sg(10), sg(5), Math.PI * 1.05, Math.PI * 0.9, Math.PI * 0.3, Math.PI * 0.5), K.hair, M(T, 0, 0, 0, 0, 0, 0, 1, 1.12, 1));
    for (const s of [-1, 1]) H.add(new T.CapsuleGeometry(0.022, 0.08, 2, sg(5)), K.hair, M(T, s * 0.052, -0.06, 0.15, 0, 0, s * 1.1));
    if (detail >= 1) {
      H.add(new T.CylinderGeometry(0.03, 0.03, 0.025, 6), K.gold, M(T, 0, -0.29, 0.19, -0.3, 0, 0));
      for (const [y, z, r] of [[-0.318, 0.196, 0.032], [-0.352, 0.203, 0.03], [-0.385, 0.208, 0.026]]) H.add(new T.IcosahedronGeometry(r, 0), K.hair, M(T, 0, y, z));
    }
    H.add(new T.SphereGeometry(0.17, sg(12), sg(5), 0, Math.PI * 2, 0, Math.PI / 2), K.steel, M(T, 0, 0.075, 0));
    H.add(new T.CylinderGeometry(0.176, 0.176, 0.045, sg(12), 1, true), K.steel, M(T, 0, 0.08, 0));
    H.add(new T.BoxGeometry(0.03, 0.08, 0.03), K.steel, M(T, 0, 0.035, 0.168));
    H.add(new T.ConeGeometry(0.025, 0.06, 5), K.steel, M(T, 0, 0.265, 0));
    const Z = new T.Vector3(0, 0, 1);
    for (const s of [-1, 1]) {
      const horn = [[0.14, 0.115, 0], [0.22, 0.125, 0.01], [0.29, 0.165, 0.03], [0.33, 0.245, 0.05], [0.335, 0.325, 0.07], [0.32, 0.385, 0.085]];
      H.add(tube(T, horn.map(([x, y, z]) => [s * x, y, z]), [0.05, 0.045, 0.036, 0.026, 0.017, 0.008], sg(7), Z), K.horn);
      H.add(new T.CylinderGeometry(0.056, 0.056, 0.03, sg(8), 1, true), K.gold, M(T, s * 0.175, 0.12, 0.005, 0, 0, Math.PI / 2 - s * 0.12));
    }
    head.position.set(0, 0.86, 0.03);
    // the arms: sleeves, leather bracers, bare hands (a thumb on the wheel)
    for (const [i, s] of [[0, -1], [1, 1]]) {
      A[i].add(new T.SphereGeometry(0.075, sg(8), sg(5)), K.tunic);
      A[i].add(new T.CylinderGeometry(0.066, 0.075, 0.2, sg(8), 1, true), K.tunic, M(T, 0, 0, 0.1, Math.PI / 2, 0, 0));
      A[i].add(new T.CylinderGeometry(0.062, 0.073, 0.17, sg(8), 1, false), K.leather, M(T, 0, 0, 0.275, Math.PI / 2, 0, 0));
      A[i].add(new T.SphereGeometry(0.058, sg(8), sg(6)), K.skin, M(T, 0, 0, 0.39, 0, 0, 0, 1, 0.8, 1.15));
      A[i].add(new T.CapsuleGeometry(0.02, 0.035, 2, 5), K.skin, M(T, -s * 0.045, 0.025, 0.38, 0.6, 0, 0));
      arms[i].position.set(s * 0.31, 0.56, 0.02);
    }
    root.add(L.mesh(mat));
    torso.add(B.mesh(mat));
    head.add(H.mesh(mat));
    arms.forEach((g, i) => g.add(A[i].mesh(mat)));
    reach = 0.42;
  } else {
    // Tooney: textured pieces on one atlas, like Loki
    const K = TOONEY, mat = mats.pilot.tooney;
    const L = new TexParts(T, detail), B = new TexParts(T, detail), H = new TexParts(T, detail);
    const A = [new TexParts(T, detail), new TexParts(T, detail)];
    const sg = (n) => L.seg(n);
    const lathe = (pts, seg, start = Math.PI, len = Math.PI * 2) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg, start, len);
    const Y = new T.Vector3(0, 1, 0);
    // legs: round thighs, long rabbit feet with white toes
    for (const s of [-1, 1]) {
      L.add(new T.SphereGeometry(0.085, sg(9), sg(6)), K.fur, M(T, s * 0.09, 0.07, 0.08, 0, 0, 0, 1, 0.8, 1.35));
      L.add(new T.CapsuleGeometry(0.05, 0.2, 3, sg(8)), K.fur, M(T, s * 0.095, 0.03, 0.3, Math.PI / 2, 0, 0, 1.1, 1, 0.65));
      L.add(new T.SphereGeometry(0.052, sg(8), sg(5)), K.belly, M(T, s * 0.095, 0.035, 0.42, 0, 0, 0, 1.1, 0.7, 0.9));
    }
    // the body: a pear of fur, a lighter belly, a pompom tail; the knitted scarf
    B.add(lathe([[0.14, 0.04], [0.19, 0.13], [0.205, 0.24], [0.185, 0.34], [0.145, 0.42], [0.085, 0.47], [0.04, 0.49]], sg(14)), K.fur, M(T, 0, 0, 0, 0, 0, 0, 1, 1, 0.86));
    B.add(new T.SphereGeometry(0.182, sg(10), sg(8), Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.28, Math.PI * 0.5), K.belly, M(T, 0, 0.24, 0, 0, 0, 0, 0.9, 1.25, 0.95));
    B.add(new T.IcosahedronGeometry(0.075, 1), K.belly, M(T, 0, 0.12, -0.18));
    B.add(new T.TorusGeometry(0.105, 0.045, sg(6), sg(14)), K.knit, M(T, 0, 0.45, 0, Math.PI / 2, 0, 0));
    B.add(new T.SphereGeometry(0.045, sg(8), sg(5)), K.knit, M(T, 0.07, 0.43, 0.09));
    // the head: the face a texture; cheek fluff, a tuft; aviator goggles on the brow
    head.add(faceMesh(0.16, 0.95));
    for (const s of [-1, 1]) H.add(new T.SphereGeometry(0.05, sg(8), sg(5)), K.fur, M(T, s * 0.125, -0.07, 0.04, 0, 0, 0, 0.8, 0.9, 1));
    if (detail >= 1) for (let i = 0; i < 3; i++) H.add(new T.ConeGeometry(0.025, 0.08, 5), K.fur, M(T, (i - 1) * 0.03, 0.17, 0.05 + (i % 2) * 0.02, 0.3, 0, (i - 1) * -0.5));
    H.add(new T.TorusGeometry(0.158, 0.016, 4, sg(16)), K.leather, M(T, 0, 0.075, -0.01, Math.PI / 2 - 0.62, 0, 0, 1, 1, 0.98));
    for (const s of [-1, 1]) {
      const n = new T.Vector3(s * 0.3, 0.8, 0.52).normalize();
      const q = new T.Quaternion().setFromUnitVectors(Y, n);
      const at = n.clone().multiplyScalar(0.162);
      const place = (geom, off) => geom.applyQuaternion(q).translate(at.x + n.x * off, at.y * 0.95 + n.y * off, at.z + n.z * off);
      H.add(place(new T.CylinderGeometry(0.046, 0.05, 0.06, sg(10), 1, true), 0.05), K.steel);
      H.add(place(new T.CircleGeometry(0.044, sg(10)).rotateX(-Math.PI / 2), 0.079), K.glass);
    }
    head.position.set(0, 0.6, 0.02);
    // long round ears (they flop), pink inside, a little bent back
    for (const s of [-1, 1]) {
      const ear = new T.Group();
      ear.position.set(s * 0.07, 0.12, -0.01);
      ear.rotation.z = -s * 0.16;
      const E = new TexParts(T, detail);
      E.add(new T.SphereGeometry(1, E.seg(10), E.seg(8)), K.fur, M(T, 0, 0.18, -0.02, -0.12, 0, 0, 0.06, 0.2, 0.034));
      E.add(new T.SphereGeometry(1, E.seg(10), E.seg(6)), K.pink, M(T, 0, 0.17, 0.0, -0.12, 0, 0, 0.036, 0.15, 0.014));
      ear.add(E.mesh(mat));
      head.add(ear);
      ears.push(ear);
    }
    // the scarf's tail, flowing behind (it flaps), a fringe at its end
    const tail = new T.Group();
    tail.position.set(0.06, 0.44, -0.12);
    const S = new TexParts(T, detail);
    S.add(tube(T, [[0, 0, 0.04], [0.01, -0.02, -0.06], [0.02, -0.01, -0.15], [0.03, 0.01, -0.24]], [0.035, 0.032, 0.03, 0.028], S.seg(6)), K.knit, M(T, 0, 0, 0, 0, 0, 0, 1, 0.55, 1));
    if (detail >= 1) for (let i = 0; i < 3; i++) S.add(new T.ConeGeometry(0.01, 0.05, 3), K.knit, M(T, 0.02 + (i - 1) * 0.018, 0.0, -0.28, -Math.PI / 2, 0, 0));
    tail.add(S.mesh(mat));
    torso.add(tail);
    root.userData.scarf = tail;
    // arms: fur, white cartoon gloves with a rolled cuff and a thumb
    for (const [i, s] of [[0, -1], [1, 1]]) {
      A[i].add(new T.SphereGeometry(0.052, sg(8), sg(5)), K.fur);
      A[i].add(new T.CylinderGeometry(0.04, 0.047, 0.17, sg(8), 1, true), K.fur, M(T, 0, 0, 0.085, Math.PI / 2, 0, 0));
      A[i].add(new T.TorusGeometry(0.045, 0.016, 4, sg(8)), K.glove, M(T, 0, 0, 0.19));
      A[i].add(new T.SphereGeometry(0.052, sg(8), sg(6)), K.glove, M(T, 0, 0, 0.25, 0, 0, 0, 1, 0.85, 1.15));
      A[i].add(new T.CapsuleGeometry(0.018, 0.03, 2, 5), K.glove, M(T, -s * 0.04, 0.025, 0.24, 0.6, 0, 0));
      arms[i].position.set(s * 0.17, 0.36, 0.03);
    }
    root.add(L.mesh(mat));
    torso.add(B.mesh(mat));
    head.add(H.mesh(mat));
    arms.forEach((g, i) => g.add(A[i].mesh(mat)));
    reach = 0.27;
  }
  root.add(P.mesh(mats.flat));
  torso.add(t.mesh(mats.flat));
  head.add(h.mesh(mats.flat));
  arms.forEach((g, i) => g.add(a[i].mesh(mats.flat)));
  // the arms aimed at the steering wheel's rim, stretched to reach it
  arms.forEach((g, i) => {
    const target = new T.Vector3(steer.x + (i ? 0.1 : -0.1), steer.y, steer.z);
    g.lookAt(target);
    g.scale.z = Math.min(1.5, g.position.distanceTo(target) / reach);
    g.userData.rest = g.quaternion.clone();
  });
  return { root, torso, head, arms, ears, scarf: root.userData.scarf ?? null };
}

/** Triangles in a group */
export function triangles(obj) {
  let n = 0;
  obj.traverse((o) => {
    if (o.isMesh && o.visible) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return Math.round(n);
}
