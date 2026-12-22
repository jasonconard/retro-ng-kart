import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";

/**
 * Les départs des défis vus sur l'île, colorés selon la médaille gagnée (pas fait :
 * violet, celui des défis sur la carte ; bronze ; argent ; or, pâle) :
 *
 * - sur la grande île, un CERCLE AU SOL et son léger halo au départ de chaque défi
 *   près du kart (RING_RANGE) : tous dans un seul maillage, refait quand le kart a
 *   bougé, qu'une médaille change ou que le sol sous un départ est chargé (posé sur
 *   le relief) ;
 * - sur l'île du prélude (`beacon`), en plus, une COLONNE DE LUMIÈRE au-dessus du
 *   départ, vue de loin, de jour comme de nuit (comme celles des sites :
 *   hub-markers.ts ; dans la scène proche ou la lointaine selon la distance).
 *
 * Aucun matériau nouveau : les réglages des colonnes de lumière des sites (additif,
 * couleurs par sommet, sans brouillard), leur pipeline fait au chargement ; un
 * triangle témoin dans chaque scène le prépare même sans départ près du départ du
 * kart. Peu de dessins : un pour tous les cercles, un par colonne (trois au prélude).
 */

/** Un départ à marquer : où, sa médaille (0 à 3), une colonne au-dessus (le prélude) */
export interface ChallengeStartMark {
  x: number;
  y: number;
  medal: number;
  beacon?: boolean;
}

/** Les couleurs (linéaires, comme les colonnes des sites) : pas fait, bronze, argent, or */
const MEDAL_COLORS = ["#a98bff", "#ff8a3a", "#d4e4f4", "#ffd23a"] as const;
/** L'or gagné : la couleur à cette part (pâle : plus rien à faire) */
const GOLD_DIM = 0.32;
/** Les cercles : montrés si près du kart (px), refaits s'il a bougé de tant (px) */
const RING_RANGE = 1500;
const RING_MOVE = 300;
/** Le cercle : ses rayons (px), son halo dehors et dedans, ses côtés, sa hauteur */
const RING_IN = 30;
const RING_OUT = 37;
const HALO_OUT = 70;
const HALO_IN = 16;
const RING_SIDES = 28;
const RING_LIFT = 1.4;
/** La colonne : son rayon au pied, en haut, sa hauteur (px), ses côtés */
const BEAM_FOOT = 15;
const BEAM_TOP = 9;
const BEAM_HEIGHT = 900;
const BEAM_SIDES = 10;

type HeightAt = (x: number, y: number) => number;
type Loaded = (x: number, y: number) => boolean;

function rgb(medal: number): [number, number, number] {
  const color = new Color().setStyle(
    MEDAL_COLORS[Math.max(0, Math.min(3, medal))],
    LinearSRGBColorSpace
  );
  const k = medal >= 3 ? GOLD_DIM : 1;
  return [color.r * k, color.g * k, color.b * k];
}

function beamMaterial(): MeshBasicMaterial {
  // (les réglages des colonnes de lumière : hub-markers.ts beamMaterial)
  return new MeshBasicMaterial({
    color: 0xff_ff_ff,
    vertexColors: true,
    transparent: true,
    opacity: 0.5,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    fog: false,
  });
}

function geometryOf(positions: number[], colors: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/** Un triangle de rien : le pipeline préparé au chargement, rien de dessiné */
function witness(): BufferGeometry {
  return geometryOf([0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0]);
}

/** Les cercles et halos de ces départs (coordonnées du monde : x, -y, z) */
export function ringGeometry(
  marks: readonly ChallengeStartMark[],
  heightAt: HeightAt
): { positions: number[]; colors: number[] } {
  const positions: number[] = [];
  const colors: number[] = [];
  for (const mark of marks) {
    const [r, g, b] = rgb(mark.medal);
    const point = (radius: number, k: number): number[] => {
      const a = (k / RING_SIDES) * Math.PI * 2;
      const x = mark.x + Math.cos(a) * radius;
      const y = mark.y + Math.sin(a) * radius;
      return [x, -y, heightAt(x, y) + RING_LIFT];
    };
    /** Une bande de r0 à r1, sa lumière de l0 à l1 (0 : rien, additif) */
    const band = (r0: number, r1: number, l0: number, l1: number) => {
      for (let k = 0; k < RING_SIDES; k++) {
        const a = point(r0, k);
        const b2 = point(r0, k + 1);
        const c = point(r1, k + 1);
        const d = point(r1, k);
        positions.push(...a, ...b2, ...c, ...a, ...c, ...d);
        const c0 = [r * l0, g * l0, b * l0];
        const c1 = [r * l1, g * l1, b * l1];
        colors.push(...c0, ...c0, ...c1, ...c0, ...c1, ...c1);
      }
    };
    band(HALO_IN, RING_IN, 0, 0.55);
    band(RING_IN, RING_OUT, 1, 1);
    band(RING_OUT, HALO_OUT, 0.6, 0);
  }
  return { positions, colors };
}

/** Une colonne de lumière au pied (0, 0, 0), brillante en bas, éteinte en haut */
export function beamGeometry(medal: number): BufferGeometry {
  const [r, g, b] = rgb(medal);
  const positions: number[] = [];
  const colors: number[] = [];
  for (let k = 0; k < BEAM_SIDES; k++) {
    const a0 = (k / BEAM_SIDES) * Math.PI * 2;
    const a1 = ((k + 1) / BEAM_SIDES) * Math.PI * 2;
    const foot = (a: number) => [
      Math.cos(a) * BEAM_FOOT,
      Math.sin(a) * BEAM_FOOT,
      0,
    ];
    const top = (a: number) => [
      Math.cos(a) * BEAM_TOP,
      Math.sin(a) * BEAM_TOP,
      BEAM_HEIGHT,
    ];
    positions.push(
      ...foot(a0),
      ...foot(a1),
      ...top(a1),
      ...foot(a0),
      ...top(a1),
      ...top(a0)
    );
    colors.push(r, g, b, r, g, b, 0, 0, 0, r, g, b, 0, 0, 0, 0, 0, 0);
  }
  return geometryOf(positions, colors);
}

interface Beam {
  mark: ChallengeStartMark;
  near: Mesh;
  far: Mesh;
  placed: boolean;
}

export class HubChallengeStarts {
  private readonly ringMaterial = beamMaterial();
  private readonly beamMaterial = beamMaterial();
  private readonly rings: Mesh;
  private readonly farWitness: Mesh;
  private readonly lists = new Map<string, readonly ChallengeStartMark[]>();
  private marks: ChallengeStartMark[] = [];
  private beams: Beam[] = [];
  /** Les cercles faits : autour de ce point, de ces départs (leur clé) */
  private builtAt: { x: number; y: number } | null = null;
  private builtKey = "";
  private dirty = true;
  private frame = 0;
  private time = 0;

  constructor(
    private readonly nearScene: Scene,
    private readonly farScene: Scene | null,
    private readonly heightAt: HeightAt,
    private readonly loaded: Loaded
  ) {
    this.rings = new Mesh(witness(), this.ringMaterial);
    this.rings.renderOrder = 2;
    this.rings.frustumCulled = false;
    nearScene.add(this.rings);
    // (le pipeline de la scène lointaine : préparé au chargement, jamais dessiné)
    this.farWitness = new Mesh(witness(), this.beamMaterial);
    this.farWitness.visible = false;
    farScene?.add(this.farWitness);
  }

  /** Les départs d'une source (les zones, le prélude), remplacés */
  set(source: string, marks: readonly ChallengeStartMark[]) {
    this.lists.set(source, marks);
    this.marks = [...this.lists.values()].flat();
    this.dirty = true;
    this.makeBeams();
  }

  private makeBeams() {
    for (const beam of this.beams) {
      beam.near.removeFromParent();
      beam.far.removeFromParent();
      beam.near.geometry.dispose();
    }
    this.beams = this.marks
      .filter((mark) => mark.beacon)
      .map((mark) => {
        const geometry = beamGeometry(mark.medal);
        const near = new Mesh(geometry, this.beamMaterial);
        const far = new Mesh(geometry, this.beamMaterial);
        for (const mesh of [near, far]) {
          mesh.position.set(mark.x, -mark.y, this.heightAt(mark.x, mark.y));
          mesh.renderOrder = 5;
          mesh.frustumCulled = false;
          mesh.visible = false;
        }
        this.nearScene.add(near);
        this.farScene?.add(far);
        return { mark, near, far, placed: false };
      });
  }

  /**
   * Une image : les cercles près du kart (refaits au besoin, quelques fois par
   * seconde au plus), les colonnes dans la scène proche ou la lointaine ; `hidden` :
   * rien (un défi en cours, une course)
   */
  update(
    dt: number,
    kartX: number,
    kartY: number,
    cameraX: number,
    cameraY: number,
    nearRange: number,
    night: number,
    hidden: boolean
  ) {
    this.time += dt;
    const pulse = 0.88 + 0.12 * Math.sin(this.time * 2.2);
    this.beamMaterial.opacity = (0.42 + 0.4 * night) * pulse;
    this.ringMaterial.opacity = (0.75 + 0.2 * night) * pulse;
    this.rings.visible = !hidden;
    const check = this.frame++ % 20 === 0;
    for (const beam of this.beams) {
      const { x, y } = beam.mark;
      if (check && !beam.placed && this.loaded(x, y)) {
        beam.placed = true;
        const z = this.heightAt(x, y);
        beam.near.position.z = beam.far.position.z = z;
      }
      const distance = Math.hypot(x - cameraX, y - cameraY);
      const near = distance < nearRange;
      // (pas vue du dedans : sa couleur teindrait toute la vue)
      beam.near.visible = !hidden && near && distance > BEAM_FOOT * 3;
      beam.far.visible = !hidden && !near && this.farScene !== null;
    }
    if (hidden || !check) {
      return;
    }
    const at = this.builtAt;
    const moved =
      !at || Math.hypot(kartX - at.x, kartY - at.y) > RING_MOVE || this.dirty;
    // (les départs proches, chacun son sol chargé ou non : refait si ça change)
    const reach = RING_RANGE + (moved ? RING_MOVE : 0);
    const center = moved ? { x: kartX, y: kartY } : at!;
    const near: ChallengeStartMark[] = [];
    let key = "";
    for (const [k, mark] of this.marks.entries()) {
      if (Math.hypot(mark.x - center.x, mark.y - center.y) < reach) {
        const ready = this.loaded(mark.x, mark.y);
        near.push(mark);
        key += `${k}:${mark.medal}:${ready ? 1 : 0};`;
      }
    }
    if (!moved && key === this.builtKey) {
      return;
    }
    this.builtAt = center;
    this.dirty = false;
    if (key === this.builtKey) {
      return;
    }
    this.builtKey = key;
    const { positions, colors } = ringGeometry(near, this.heightAt);
    const geometry =
      positions.length > 0 ? geometryOf(positions, colors) : witness();
    this.rings.geometry.dispose();
    this.rings.geometry = geometry;
  }

  dispose() {
    for (const beam of this.beams) {
      beam.near.removeFromParent();
      beam.far.removeFromParent();
      beam.near.geometry.dispose();
    }
    this.beams = [];
    this.rings.removeFromParent();
    this.rings.geometry.dispose();
    this.farWitness.removeFromParent();
    this.farWitness.geometry.dispose();
    this.ringMaterial.dispose();
    this.beamMaterial.dispose();
  }
}
