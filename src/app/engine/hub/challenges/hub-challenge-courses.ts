import {
  AdditiveBlending,
  Color,
  DoubleSide,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Scene,
} from "three";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { litByHub } from "../hub-light";
import type { IslandStrip } from "../hub-platforms";
import type { FixedCaster } from "../hub-shadows";
import {
  DRAWN_COURSES,
  CourseGate,
  DriftCourse,
  JumpCourse,
  RAMP,
  TARGET_RINGS,
  TrialCourse,
  forwardOf,
  gatePosts,
} from "./challenge-courses";
import type { ChallengeMarks } from "./challenge.service";
import { CHALLENGES } from "./challenge-catalog";
import { courseIdOf } from "./rematch";
import { drawSign } from "./challenge-sign";
import { CHALLENGE_SIGNS } from "./challenge-signs.data";
import { RING_RAMP, allThemes } from "./theme-courses";
import { HubThemeCourses, drawTheme, themePoints } from "./hub-theme-courses";
import { ROUTE_COURSES } from "./route-courses";
import { COURSE_TREATS, duringRun } from "./course-treats";
import { drawTreatHop } from "../race/race-treats-view";
import { drawTreats } from "./course-treats-view";
import { CLIMB_RUNS } from "../progression/climb-run";
import { HubFogLights } from "./hub-fog-lights";
import { HubRouteArrows } from "./hub-route-arrows";
import { HubSchool, drawSchool, schoolPoints } from "../school/hub-school";
import { CupStand } from "../cup/cup-stand";
import { HubPassers } from "../village/hub-passers";
import { HubQuests, QuestMarks } from "../quests/hub-quests";
import type { KartFrame } from "../quests/quest-ride";
import { HubVillage } from "../village/hub-village";
import { GUARDIAN_HOPS, HOP_LAUNCH } from "../prelude/prelude-ramps";

/**
 * Les parcours des défis dessinés sur l'île (challenge-courses.ts). Les portes, l'arrivée,
 * les cibles et les anneaux : pendant leur défi seulement (demande du joueur, 2026-12-30 :
 * partout sur l'île, elles faisaient brouillon). Les tremplins, où l'on roule, et le
 * panneau du départ : toujours là.
 *
 * - drift : chaque porte, deux cônes rayés orange et blanc et un trait au sol ;
 * - saut : le tremplin de planches (bande jaune et noire au bord) et ses trois cibles
 *   au sol, anneaux rouge, blanc, rouge, le centre doré ;
 * - contre-la-montre : chaque porte, deux mâts et une traverse cyan, l'arrivée en
 *   damier.
 *
 * - au départ de chacun, son panneau (challenge-sign.ts), dans le même maillage ;
 * - itinéraire : les portes d'un contre-la-montre et ses flèches au sol
 *   (hub-route-arrows.ts).
 *
 * Pendant un défi : une flèche dorée qui flotte au-dessus de la porte à passer, et le
 * fantôme du meilleur temps (un kart de lumière cyan, translucide).
 *
 * Aucun matériau nouveau : les parcours et la flèche prennent celui des arches des
 * entrées (couleurs par sommet, la lumière de l'île : hub-markers.ts), le fantôme
 * celui des colonnes de lumière (additif) ; leurs pipelines sont faits au chargement
 * avec ceux-là. Un maillage par parcours (un appel de dessin, caché au-delà de
 * SEEN), refait une fois que le sol sous lui est chargé (posé sur le relief : les
 * cibles épousent le terrain).
 */

/** Caché au-delà de (px du kart) */
const SEEN = 3200;
const CONE = { height: 16, radius: 4.5 };
/** Le fanion planté dans chaque cône d'un drift : on voit les portes de loin */
const FLAG = { height: 56, long: 13, drop: 26 };
const MAST = { height: 34, radius: 1.6 };
const ORANGE = "#ff7a1f";
const WHITE = "#f4f1e8";
const CYAN = "#2fd3ff";
const NAVY = "#1d2a44";
const PLANK = "#9a6a3c";
const PLANK_DARK = "#6e4a2a";
const YELLOW = "#ffd23a";
const BLACK = "#1a1a1a";
const RED = "#e8402a";
const GOLD = "#ffcf3a";
const GHOST = "#5fe6ff";
const AFTER_SIZE = 0.6;

type HeightAt = (x: number, y: number) => number;

/**
 * Les rampes des sauts et des défis d'anneaux, pour le sol du kart (hub-platforms.ts :
 * `launch` à leur bord)
 */
export function challengeRamps(): IslandStrip[] {
  const ramps: IslandStrip[] = [];
  for (const theme of allThemes()) {
    for (const ramp of theme.ramps ?? []) {
      ramps.push({
        a: [...ramp.a],
        b: [...ramp.b],
        half: ramp.half,
        launch: RING_RAMP.launch,
      });
    }
  }
  for (const courses of Object.values(DRAWN_COURSES)) {
    const ramp = courses?.jump?.ramp;
    if (ramp) {
      ramps.push({
        a: [...ramp.a],
        b: [...ramp.b],
        half: ramp.half,
        launch: RAMP.launch,
      });
    }
  }
  // (les petits tremplins de l'arène du Gardien : un petit saut)
  for (const ramp of GUARDIAN_HOPS) {
    ramps.push({
      a: [...ramp.a],
      b: [...ramp.b],
      half: ramp.half,
      launch: HOP_LAUNCH,
    });
  }
  return ramps;
}

/** Les portes d'un défi, et ses mini-tremplins quand ils ne sortent qu'avec elles */
function runMarks(b: LowPolyBuilder, id: string, gates: () => void) {
  gates();
  if (duringRun(id)) {
    for (const hop of COURSE_TREATS[id]?.hops ?? []) {
      drawTreatHop(b, hop);
    }
  }
}

interface CourseMesh {
  id: string;
  x: number;
  y: number;
  /** Un point du parcours : son sol chargé, le maillage refait (une fois) */
  probe: [number, number];
  draped: boolean;
  /** Montré pendant son défi seulement (ses portes, ses cibles) ; sinon, toujours là */
  running: boolean;
  build: (heightAt: HeightAt) => LowPolyBuilder;
  mesh: Mesh | null;
}

export class HubChallengeCourses {
  readonly root = new Object3D();
  private readonly material: MeshBasicMaterial;
  private readonly ghostMaterial: MeshBasicMaterial;
  private readonly courses: CourseMesh[] = [];
  private readonly arrow: Mesh | null;
  /** La même, plus petite, sur la porte d'après */
  private readonly after: Mesh | null;
  private readonly ghost: Mesh | null;
  /** Les flèches au sol des itinéraires */
  private readonly routeArrows: HubRouteArrows;
  /** Les lueurs qui percent la brume */
  private readonly fogLights: HubFogLights;
  /** Les donneurs, les relais, le rival, le front, les objets (étape 2) */
  readonly themes: HubThemeCourses;
  /** L'école des armes : sa guérite, et pendant un examen ses cibles et ses tirs */
  readonly school: HubSchool;
  /** Les habitants du village de départ (village-folk.ts) */
  readonly village: HubVillage;
  /** Le tableau de l'organisateur des coupes (cup-stand.ts) */
  readonly cupStand: CupStand;
  /** Les passants de la ville */
  readonly passers: HubPassers;
  /** Les petites quêtes (quests/) : leurs objets, le « ! » des habitants */
  private readonly quests: HubQuests;
  /** Les relais ouverts (leurs zones : progression.ts) */
  openRelays: ReadonlySet<string> = new Set();
  /** La pose du kart telle qu'elle est dessinée (hub-kart3d.ts) ; non : pas de modèle */
  set kartFrame(frame: KartFrame) {
    this.quests.kartFrame = frame;
  }
  /** Ce qui pèse à l'arrière du kart (quests/quest-burden.ts) */
  get burden() {
    return this.quests.burden;
  }
  private frame = 0;

  constructor(
    scene: Scene,
    private readonly heightAt: HeightAt,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    this.material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    const color = new Color();
    color.setStyle(GHOST, LinearSRGBColorSpace);
    // (les réglages des colonnes de lumière : hub-markers.ts beamMaterial)
    this.ghostMaterial = new MeshBasicMaterial({
      color,
      vertexColors: true,
      transparent: true,
      opacity: 0.5,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      fog: false,
    });
    for (const [region, courses] of Object.entries(DRAWN_COURSES)) {
      if (courses?.drift) {
        this.marks(`drift-${region}`, courses.drift.gates, (b, h) =>
          driftGates(b, courses.drift!, h)
        );
      }
      if (courses?.jump) {
        const jump = courses.jump;
        // (un saut sans cible : au plus loin)
        const spots = [...feet([jump.ramp]), ...jump.targets];
        this.marks(`jump-${region}`, spots, (b, h) =>
          drawTargets(b, jump.targets, h)
        );
        this.add(`rampe-jump-${region}`, feet([jump.ramp]), (b, h) =>
          drawRamp(b, jump.ramp, h)
        );
      }
      if (courses?.trial) {
        const trial = courses.trial;
        this.marks(`trial-${region}`, [...trial.gates, trial.finish], (b, h) =>
          runMarks(b, `trial-${region}`, () => trialGates(b, trial, h))
        );
      }
    }
    // Les petits tremplins de l'arène du Gardien (prelude-ramps.ts) : un maillage
    this.add("guardian-hops", feet(GUARDIAN_HOPS), (b, h) => {
      for (const ramp of GUARDIAN_HOPS) {
        drawRamp(b, ramp, h);
      }
    });
    // Les défis thématiques : leurs portes, lanternes, tremplins, anneaux, cibles
    for (const theme of allThemes()) {
      this.marks(theme.id, themePoints(theme), (b, h) =>
        runMarks(b, theme.id, () => drawTheme(b, theme, h))
      );
      const ramps = theme.ramps ?? [];
      if (ramps.length > 0) {
        this.add(`rampe-${theme.id}`, feet(ramps), (b, h) => {
          for (const ramp of ramps) {
            drawRamp(b, ramp, h);
          }
        });
      }
    }
    for (const route of ROUTE_COURSES) {
      this.marks(route.id, [...route.gates, route.finish], (b, h) =>
        trialGates(b, route, h)
      );
    }
    // (leurs bosses et leurs grands tremplins, toujours là aussi : on roule dessus)
    for (const [id, treats] of Object.entries(COURSE_TREATS)) {
      if (duringRun(id)) {
        continue;
      }
      const strips = [...(treats.bumps ?? []), ...(treats.vaults ?? [])];
      if (strips.length > 0) {
        this.add(
          `plaisirs-${id}`,
          strips.map(({ b }) => ({ x: b[0], y: b[1] })),
          (b, h) => drawTreats(b, treats, h)
        );
      }
    }
    // (une ascension : ses portes sur les replats de la montagne, à leurs hauteurs)
    for (const run of CLIMB_RUNS) {
      this.marks(run.id, [...run.gates, run.finish], (b) =>
        trialGates(b, run, () => Number.NaN)
      );
    }
    this.routeArrows = new HubRouteArrows(this.root, heightAt, loaded);
    this.fogLights = new HubFogLights(this.root, heightAt);
    this.themes = new HubThemeCourses(
      this.root,
      this.material,
      heightAt,
      loaded
    );
    // L'école des armes : le décor du stand (clôture, plots, panneaux), la guérite
    this.add("school", schoolPoints(), (b, h) => drawSchool(b, h));
    this.school = new HubSchool(this.root, this.material, heightAt, loaded);
    // Les habitants du village de départ (le crieur, la garagiste, les promeneurs…)
    this.village = new HubVillage(this.root, this.material, heightAt, loaded);
    this.cupStand = new CupStand(this.root, this.material, heightAt, loaded);
    this.passers = new HubPassers(this.root, this.material, heightAt, loaded);
    // Les petites quêtes : leurs objets, le « ! » des habitants
    this.quests = new HubQuests(this.root, this.material, heightAt, loaded);
    this.arrow = this.single((b) => arrow(b), this.material);
    this.after = this.single((b) => arrow(b), this.material);
    this.after?.scale.setScalar(AFTER_SIZE);
    this.ghost = this.single((b) => ghostKart(b), this.ghostMaterial);
    for (const course of this.courses) {
      this.refresh(course, false);
    }
    scene.add(this.root);
  }

  /**
   * Les objets fixes posés hors des décors (donneurs, relais, guérite et instructrice
   * de l'école, habitants fixes du village) : leurs ombres au sol (hub-shadows.ts)
   */
  shadowCasters(): FixedCaster[] {
    return [
      ...this.themes.shadowCasters(),
      ...this.school.shadowCasters(),
      ...this.village.shadowCasters(),
      this.cupStand.shadowCaster(),
    ];
  }

  /** Les objets à préparer avec les autres (tous, l'un de chaque sorte au moins) */
  get objects(): Object3D[] {
    return [this.root];
  }

  /** Ce qui ne se voit que pendant le défi `id` ; son panneau, lui, toujours là */
  private marks(
    id: string,
    points: readonly { x: number; y: number }[],
    draw: (b: LowPolyBuilder, h: HeightAt) => void
  ) {
    this.add(id, points, draw, true);
    const sign = CHALLENGE_SIGNS[id];
    if (sign) {
      this.add(`panneau-${id}`, [{ x: sign[0], y: sign[1] }], (b, h) =>
        signOf(b, id, h)
      );
    }
  }

  private add(
    id: string,
    points: readonly { x: number; y: number }[],
    draw: (b: LowPolyBuilder, h: HeightAt) => void,
    running = false
  ) {
    const x = points.reduce((a, p) => a + p.x, 0) / points.length;
    const y = points.reduce((a, p) => a + p.y, 0) / points.length;
    this.courses.push({
      id,
      x,
      y,
      probe: [points[0].x, points[0].y],
      draped: false,
      running,
      mesh: null,
      build: (heightAt) => {
        // (en coordonnées locales autour du milieu : x, -y ; z absolu)
        const b = new LowPolyBuilder(() => 0, Math.round(x + y));
        b.albedo = true;
        draw(b, heightAt);
        return b;
      },
    });
  }

  private single(
    draw: (b: LowPolyBuilder) => void,
    material: MeshBasicMaterial
  ): Mesh | null {
    const b = new LowPolyBuilder(() => 0, 7);
    b.albedo = true;
    draw(b);
    const mesh = b.mesh();
    if (!mesh) {
      return null;
    }
    (mesh.material as MeshBasicMaterial).dispose();
    mesh.material = material;
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  /** Le maillage d'un parcours (re)fait : sur le relief chargé, ou sur ses hauteurs */
  private refresh(course: CourseMesh, draped: boolean) {
    const local: HeightAt = (x, y) =>
      draped ? this.heightAt(x, y) : Number.NaN;
    const builder = course.build(local);
    const mesh = builder.mesh();
    if (!mesh) {
      return;
    }
    (mesh.material as MeshBasicMaterial).dispose();
    mesh.material = this.material;
    // (ses sommets autour de son milieu : x, -y)
    const position = mesh.geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      position.setX(i, position.getX(i) - course.x);
      position.setY(i, position.getY(i) + course.y);
    }
    mesh.geometry.computeBoundingSphere();
    mesh.position.set(course.x, -course.y, 0);
    if (course.mesh) {
      mesh.visible = course.mesh.visible;
      course.mesh.geometry.dispose();
      course.mesh.removeFromParent();
    }
    course.mesh = mesh;
    course.draped = draped;
    this.root.add(mesh);
  }

  /**
   * Une image : les parcours près du kart montrés (posés sur le relief une fois son
   * sol chargé), la flèche sur la porte à passer, le fantôme
   */
  update(
    now: number,
    kartX: number,
    kartY: number,
    marks: ChallengeMarks | null,
    quests: QuestMarks | null = null
  ) {
    const check = this.frame++ % 30 === 0;
    for (const course of this.courses) {
      const played = !!marks && courseIdOf(marks.challenge) === course.id;
      const near =
        played || Math.hypot(course.x - kartX, course.y - kartY) < SEEN;
      // (posé sur le relief dès qu'on passe près, même caché : prêt au départ du défi)
      if (near && !course.draped && check && this.loaded(...course.probe)) {
        this.refresh(course, true);
      }
      if (course.mesh) {
        course.mesh.visible = course.running ? played : near;
      }
    }
    this.routeArrows.update(kartX, kartY, marks);
    this.fogLights.update(now, kartX, kartY, marks);
    this.themes.update(now, kartX, kartY, marks, this.openRelays);
    this.school.update(now, kartX, kartY, marks?.theme?.exam ?? null);
    this.village.update(now, kartX, kartY);
    this.cupStand.update(kartX, kartY);
    this.passers.update(now, kartX, kartY);
    this.quests.update(now, kartX, kartY, quests);
    const arrow = this.arrow;
    if (arrow) {
      // (un défi thématique : là où aller, au-dessus du sol ou de l'anneau)
      const aim = marks?.theme?.aim ?? null;
      const gate = marks
        ? aim
          ? { ...aim, z: aim.z ?? this.heightAt(aim.x, aim.y) }
          : nextGate(marks)
        : null;
      arrow.visible = !!gate;
      if (gate) {
        const lift =
          marks!.challenge.trial ||
          marks!.challenge.kind === "duel" ||
          marks!.challenge.kind === "night"
            ? MAST.height + 14
            : marks!.challenge.kind === "rings"
              ? 44
              : marks!.challenge.drift
                ? 30
                : 22;
        arrow.position.set(
          gate.x,
          -gate.y,
          gate.z + lift + Math.sin(now / 220) * 2
        );
        arrow.rotation.z = now / 600;
      }
    }
    const after = this.after;
    if (after) {
      const gate = marks ? gateAfter(marks) : null;
      after.visible = !!gate;
      if (gate) {
        const lift = marks!.challenge.drift ? 34 : MAST.height + 14;
        after.position.set(gate.x, -gate.y, gate.z + lift);
        after.rotation.z = now / 600;
      }
    }
    const ghost = this.ghost;
    if (ghost) {
      const at = marks?.ghost ?? null;
      ghost.visible = !!at;
      if (at) {
        ghost.position.set(at.x, -at.y, at.h + 0.4);
        ghost.rotation.z = (at.rotation * Math.PI) / 180 + Math.PI;
      }
    }
  }

  dispose() {
    this.routeArrows.dispose();
    this.fogLights.dispose();
    this.themes.dispose();
    this.school.dispose();
    this.village.dispose();
    this.cupStand.dispose();
    this.passers.dispose();
    this.quests.dispose();
    this.root.removeFromParent();
    for (const course of this.courses) {
      course.mesh?.geometry.dispose();
    }
    this.arrow?.geometry.dispose();
    this.after?.geometry.dispose();
    this.ghost?.geometry.dispose();
    this.material.dispose();
    this.ghostMaterial.dispose();
  }
}

/** Le panneau d'un défi, s'il en a un */
function signOf(b: LowPolyBuilder, id: string, h: HeightAt) {
  const sign = CHALLENGE_SIGNS[id];
  const challenge = sign && CHALLENGES.find((c) => c.id === id);
  if (challenge) {
    drawSign(b, challenge, sign, h);
  }
}

/** La porte à passer d'un défi en cours (null : aucune) */
function nextGate(marks: ChallengeMarks): CourseGate | null {
  const challenge = marks.challenge;
  if (marks.next < 0) {
    // (un contre-la-montre, ses portes passées : l'arrivée)
    return challenge.trial?.finish ?? null;
  }
  return (
    challenge.drift?.gates[marks.next] ??
    challenge.trial?.gates[marks.next] ??
    null
  );
}

/** La porte d'après la suivante (null : aucune) */
function gateAfter({ challenge, next }: ChallengeMarks): CourseGate | null {
  const course = challenge.drift ?? challenge.trial;
  return next < 0 || !course || challenge.kind === "climb"
    ? null
    : (course.gates[next + 1] ?? challenge.trial?.finish ?? null);
}

/** Une hauteur : le relief s'il est chargé, sinon celle gardée */
export const z = (heightAt: HeightAt, x: number, y: number, kept: number) => {
  const h = heightAt(x, y);
  return Number.isNaN(h) ? kept : h;
};

/** Un point de la carte pour le constructeur (y vers le haut) */
export const v = (x: number, y: number, h: number): Vec => [x, -y, h];

function driftGates(b: LowPolyBuilder, course: DriftCourse, h: HeightAt) {
  for (const gate of course.gates) {
    const posts = gatePosts(gate);
    for (const [x, y] of posts) {
      const ground = z(h, x, y, gate.z) - 0.5;
      // (un cône en trois bandes : orange, blanc, orange)
      const bands = [ORANGE, WHITE, ORANGE];
      bands.forEach((color, i) => {
        const t0 = i / bands.length;
        const t1 = (i + 1) / bands.length;
        b.prism(
          v(x, y, ground + CONE.height * t0),
          v(x, y, ground + CONE.height * t1),
          CONE.radius * (1 - t0 * 0.8),
          CONE.radius * (1 - t1 * 0.8),
          6,
          color
        );
      });
      // (son fanion, tourné vers qui arrive)
      const [fx, fy] = forwardOf(gate.rotation);
      const out = x * -fy + y * fx > gate.x * -fy + gate.y * fx ? 1 : -1;
      const tip = ground + FLAG.height;
      const flag = (across: number, down: number) =>
        v(x - fy * across * out, y + fx * across * out, tip - down);
      b.prism(v(x, y, ground + 12), v(x, y, tip + 1), 0.8, 0.6, 5, WHITE);
      for (const [k, color] of [ORANGE, WHITE, ORANGE].entries()) {
        const [d0, d1] = [(FLAG.drop * k) / 3, (FLAG.drop * (k + 1)) / 3];
        const [w0, w1] = [d0, d1].map(
          (d) => FLAG.long * (1 - (d / FLAG.drop) * 0.6)
        );
        b.tri(flag(0, d0), flag(w0, d0), flag(w1, d1), color, true);
        b.tri(flag(0, d0), flag(w1, d1), flag(0, d1), color, true);
      }
      // (son pied carré)
      b.box(
        v(x, y, ground),
        CONE.radius * 2.6,
        CONE.radius * 2.6,
        1,
        0,
        ORANGE
      );
    }
    groundLine(b, gate, h, WHITE, 1.4);
  }
}

/** Un trait au sol entre les poteaux d'une porte */
export function groundLine(
  b: LowPolyBuilder,
  gate: CourseGate,
  h: HeightAt,
  color: string,
  width: number
) {
  const [[ax, ay], [bx, by]] = gatePosts(gate);
  const [fx, fy] = forwardOf(gate.rotation);
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const p0x = ax + (bx - ax) * t0;
    const p0y = ay + (by - ay) * t0;
    const p1x = ax + (bx - ax) * t1;
    const p1y = ay + (by - ay) * t1;
    const z0 = z(h, p0x, p0y, gate.z) + 0.5;
    const z1 = z(h, p1x, p1y, gate.z) + 0.5;
    const w = width / 2;
    b.tri(
      v(p0x - fx * w, p0y - fy * w, z0),
      v(p1x - fx * w, p1y - fy * w, z1),
      v(p1x + fx * w, p1y + fy * w, z1),
      color,
      true
    );
    b.tri(
      v(p0x - fx * w, p0y - fy * w, z0),
      v(p1x + fx * w, p1y + fy * w, z1),
      v(p0x + fx * w, p0y + fy * w, z0),
      color,
      true
    );
  }
}

function trialGates(b: LowPolyBuilder, course: TrialCourse, h: HeightAt) {
  for (const gate of course.gates) {
    gateFrame(b, gate, h, NAVY, CYAN, [CYAN]);
    groundLine(b, gate, h, CYAN, 2);
  }
  gateFrame(b, course.finish, h, WHITE, GOLD, CHECKER);
  groundLine(b, course.finish, h, WHITE, 2);
}

/** L'arrivée en damier : les couleurs de sa traverse, d'un poteau à l'autre */
const CHECKER = Array.from({ length: 8 }, (_, k) => (k % 2 ? BLACK : WHITE));

/**
 * Une porte : deux mâts (`post`), une bande lumineuse en haut de chacun (`band`), la
 * traverse en `top.length` morceaux. En pente, le mât du bas monte jusqu'à la
 * traverse : elle les relie toujours, à niveau
 */
export function gateFrame(
  b: LowPolyBuilder,
  gate: CourseGate,
  h: HeightAt,
  post: string,
  band: string,
  top: readonly string[]
) {
  const feet = gatePosts(gate).map(([x, y]) => v(x, y, z(h, x, y, gate.z) - 1));
  const high = Math.max(...feet.map((foot) => foot[2])) + MAST.height;
  for (const [x, y, ground] of feet) {
    b.prism([x, y, ground], [x, y, high], MAST.radius, MAST.radius, 6, post);
    b.prism(
      [x, y, high - MAST.height * 0.3],
      [x, y, high - MAST.height * 0.15],
      MAST.radius + 0.3,
      MAST.radius + 0.3,
      6,
      band
    );
  }
  const [a, c] = feet;
  const at = (t: number): Vec => [
    a[0] + (c[0] - a[0]) * t,
    a[1] + (c[1] - a[1]) * t,
    high,
  ];
  top.forEach((color, k) => {
    bar(b, at(k / top.length), at((k + 1) / top.length), 4, color);
  });
}

/** Une traverse plate et haute de `height` px entre deux points (déjà en Vec) */
export function bar(
  b: LowPolyBuilder,
  p: Vec,
  q: Vec,
  height: number,
  color: string
) {
  const lo = (r: Vec): Vec => [r[0], r[1], r[2] - height];
  b.tri(lo(p), lo(q), q, color, true, color === CYAN || color === GOLD);
  b.tri(lo(p), q, p, color, true, color === CYAN || color === GOLD);
}

/** Les deux bouts de chaque tremplin (son milieu, le sol à sonder) */
const feet = (
  ramps: readonly { a: readonly number[]; b: readonly number[] }[]
) => ramps.flatMap(({ a, b }) => [a, b].map(([x, y]) => ({ x, y })));

/** Un tremplin de planches, son bord rayé jaune et noir */
export function drawRamp(
  b: LowPolyBuilder,
  ramp: JumpCourse["ramp"],
  h: HeightAt
) {
  const { a, b: lip, half } = ramp;
  const dx = lip[0] - a[0];
  const dy = lip[1] - a[1];
  const length = Math.hypot(dx, dy) || 1;
  // (à droite du sens : (-dy, dx) / longueur, sur la carte)
  const rx = -dy / length;
  const ry = dx / length;
  const corner = (p: number[], side: number, top: number): Vec =>
    v(p[0] + rx * half * side, p[1] + ry * half * side, top);
  const base = z(h, a[0], a[1], a[2] + 1) - 1;
  const lipGround = z(h, lip[0], lip[1], a[2]) - 1;
  // Le dessus, en planches (bandes sombres et claires)
  const planks = 8;
  for (let k = 0; k < planks; k++) {
    const t0 = k / planks;
    const t1 = (k + 1) / planks;
    const p0 = [a[0] + dx * t0, a[1] + dy * t0];
    const p1 = [a[0] + dx * t1, a[1] + dy * t1];
    const z0 = base + (lip[2] - base) * t0;
    const z1 = base + (lip[2] - base) * t1;
    const last = k === planks - 1;
    const color = last ? YELLOW : k % 2 ? PLANK : PLANK_DARK;
    b.tri(
      corner(p0, -1, z0),
      corner(p1, -1, z1),
      corner(p1, 1, z1),
      color,
      true
    );
    b.tri(
      corner(p0, -1, z0),
      corner(p1, 1, z1),
      corner(p0, 1, z0),
      color,
      true
    );
  }
  // Les flancs (triangles) et le devant vertical au bord, rayé jaune et noir
  for (const side of [-1, 1]) {
    b.tri(
      corner(a, side, base),
      corner(lip, side, lip[2]),
      corner(lip, side, lipGround),
      PLANK_DARK,
      true
    );
  }
  const stripes = 6;
  for (let k = 0; k < stripes; k++) {
    const s0 = -1 + (2 * k) / stripes;
    const s1 = -1 + (2 * (k + 1)) / stripes;
    const color = k % 2 ? BLACK : YELLOW;
    b.tri(
      corner(lip, s0, lipGround),
      corner(lip, s1, lipGround),
      corner(lip, s1, lip[2]),
      color,
      true
    );
    b.tri(
      corner(lip, s0, lipGround),
      corner(lip, s1, lip[2]),
      corner(lip, s0, lip[2]),
      color,
      true
    );
  }
}

/**
 * Des cibles au sol, posées sur le relief : rouge, blanc, rouge, le centre doré (ou
 * les couleurs données : bord, milieu)
 */
export function drawTargets(
  b: LowPolyBuilder,
  targets: readonly { x: number; y: number; z: number; r: number }[],
  h: HeightAt,
  outer = RED,
  middle = WHITE
) {
  for (const target of targets) {
    const rings: [number, number, string][] = [
      [TARGET_RINGS[1], 1, outer],
      [TARGET_RINGS[0], TARGET_RINGS[1], middle],
      [TARGET_RINGS[0] * 0.45, TARGET_RINGS[0], outer],
      [0, TARGET_RINGS[0] * 0.45, GOLD],
    ];
    const sides = 20;
    for (const [inner, outer, color] of rings) {
      for (let k = 0; k < sides; k++) {
        const t0 = (k / sides) * Math.PI * 2;
        const t1 = ((k + 1) / sides) * Math.PI * 2;
        const at = (r: number, t: number): Vec => {
          const x = target.x + Math.cos(t) * r * target.r;
          const y = target.y + Math.sin(t) * r * target.r;
          return v(x, y, z(h, x, y, target.z) + 0.7);
        };
        b.tri(
          at(inner, t0),
          at(outer, t0),
          at(outer, t1),
          color,
          true,
          color === GOLD
        );
        if (inner > 0) {
          b.tri(
            at(inner, t0),
            at(outer, t1),
            at(inner, t1),
            color,
            true,
            color === GOLD
          );
        }
      }
    }
  }
}

/** La flèche au-dessus de la porte à passer : une pointe dorée vers le bas */
function arrow(b: LowPolyBuilder) {
  const tip: Vec = [0, 0, 0];
  const r = 5;
  const top = 9;
  const ring: Vec[] = [0, 1, 2, 3].map((k) => {
    const t = (k / 4) * Math.PI * 2;
    return [Math.cos(t) * r, Math.sin(t) * r, top];
  });
  for (let k = 0; k < 4; k++) {
    const a = ring[k];
    const c = ring[(k + 1) % 4];
    b.tri(tip, a, c, GOLD, true, true);
    b.tri([0, 0, top + 3], c, a, YELLOW, true, true);
  }
}

/**
 * Le fantôme : un kart simple (caisse, quatre roues, le pilote), tourné vers +y
 * local ; ~8 px de long comme le kart
 */
function ghostKart(b: LowPolyBuilder) {
  b.box([0, 0, 1.2], 4.6, 7.6, 1.6, 0, WHITE);
  b.box([0, -0.6, 2.8], 3, 3, 1.6, 0, WHITE);
  b.blob([0, -0.4, 5.1], 1.4, 1.4, WHITE, 0.05);
  for (const [x, y] of [
    [-2.6, 2.4],
    [2.6, 2.4],
    [-2.6, -2.4],
    [2.6, -2.4],
  ]) {
    b.box([x, y, 0], 1.2, 2.2, 2.2, 0, WHITE);
  }
}
