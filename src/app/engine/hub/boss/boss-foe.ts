import { Point } from "../../models/point";
import type { PowerId } from "../../models/power";
import type { RideInput } from "./cloud-rails";

/**
 * What every boss of the island is to its fight (hub-boss.ts) and to the objects
 * (world/powers.ts PowersFoe, through HubBossFight.powersFoe): its health and its
 * phases, its steps and the blows they deal, where the objects can touch it, when it
 * can be hurt (its weakness windows: the « Touchable » sight), its marks on the
 * arena's radar, its help bubble. Pure: the bosses' moves (sand-serpent.ts,
 * wukong.ts), their drawings elsewhere (serpent-view.ts, wukong-view.ts).
 *
 * Distances in map px, times in ms, heights in px over the ground.
 */

/** The kart as a boss sees it */
export interface BossPrey {
  x: number;
  y: number;
  /** Its move over the last tick (px) */
  vx: number;
  vy: number;
  /** In the air (a jump, carried back): nothing on the ground reaches it */
  airborne: boolean;
  /**
   * Its height over the ground (under the sea, over its bed: the Kraken's end; the
   * Mushroom King's: BossFoe.needsHeight), else none
   */
  z?: number;
  /** Hopping (its jump button: low, over a wave on the ground) */
  hopping?: boolean;
  /**
   * Where it faces (rad: it heads to (sin, cos)), the chase camera's way, and its
   * turn over the last tick (rad); unknown: its move's way, no turn
   */
  heading?: number;
  turn?: number;
  /** Its height on the map (px: up a marked wall, on the eagle's nest) */
  h?: number;
  /** Une touche vient d'être enfoncée (pris dans une bulle de la Carpe : BossFoe.holds) */
  pressed?: boolean;
  /** Son objet en main, ses usages ; tiré de sa boîte, prêt (`armed`) */
  power?: PowerId | null;
  uses?: number;
  armed?: boolean;
  /** Son bouclier levé ; son objet tenu derrière lui */
  shielded?: boolean;
  holding?: boolean;
}

/** The blows of a boss's step on the kart (each boss adds its own events) */
export interface BossEvents {
  /** A heavy hit (a somersault: the serpent's body) */
  heavy: boolean;
  /** A normal hit (a rock, a bolt, the staff) */
  rock: boolean;
  /** D'où vient le coup : un objet tenu derrière le kart l'arrête (world/powers.ts) */
  from?: Point | null;
  /** Killed this step */
  died: boolean;
  /** The kart thrown back by the blow (px), if any (the staff's) */
  knock?: Point | null;
  /** A burn (Wukong's embers): a heart lost, no spin, no shield */
  burn?: boolean;
  /** The kart moved this step (px: sucked in, pushed off its body), no hit */
  push?: Point | null;
  /** The kart on its slime, its ice: hardly any grip (`grip`: what is left, 0..1) */
  slip?: boolean;
  grip?: number;
  /** A wave about to reach the kart: « SAUTE ! » (ground-wave.ts) */
  jump?: boolean;
  /** A heart given back (the Azure Dragon's phase passed) */
  heal?: boolean;
  /** Le kart lancé en l'air (px par tick vers le haut : un chapeau à rebonds) ; 0 : non */
  launch?: number;
  /** Le kart tourné ce pas (rad : vers la couronne visée) */
  turn?: number;
  /** Une touche au corps du boss sans objet (la couronne du Roi champignon), comptée */
  scored?: boolean;
}

/** Where an object aimed at a boss goes: its middle, its height (px), its size */
export type BossTarget = Point & {
  z: number;
  radius: number;
  /** The ground `z` counts from (px on the map); none: the island's under it */
  floor?: number;
};

/**
 * A boss's marks on the arena's radar: its body (null: out of sight), its warning, its
 * others (Wukong's clones: marked the same, never told apart)
 */
export interface BossRadarMarks {
  body: Point | null;
  warning: Point | null;
  others?: Point[];
}

/** A tag over a point of the arena (`z` over its ground): Wukong's « CLONE · disparaît 10 s » */
export type BossTag = Point & { z: number; text: string };

/** Where an object aimed at the boss comes from (a missile: its place, its move) */
export interface BossAimer {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
}

/**
 * A fight on rails (the Azure Dragon's, in the sky): the boss itself carries the kart,
 * nothing of the island's driving (its ground, its dome, its boxes) counts
 */
export interface BossRide {
  /** The player's keys this tick */
  drive(input: RideInput): void;
  /** Its own pilot's keys (the console's autopilot) */
  autopilot(now: number): RideInput;
  /** Where the kart is now (`z` over the arena's ground), its hop's height in it */
  pose(now: number): Point & { z: number; hop: number };
  /** Its lean into a change of rail (-1 left … 1 right) */
  leaning(now: number): number;
  safeUntil(now: number): number;
  /** The game paused: the key held given up (what it charged kept, to press again) */
  letGo(): void;
  /** The player beaten: no more blows, nothing in flight, the kart rolls on */
  calm(): void;
  /** Its objects: its rockets, its gong in hand, how far charged (0..1) */
  ammo(): { rockets: number; gong: boolean; charge: number };
}

export interface BossFoe {
  /** The fight is on rails (boss/azure-dragon.ts); none: the kart drives in the arena */
  readonly ride?: BossRide;
  /** Il lui faut la hauteur du kart au-dessus du sol (BossPrey.z) : le Roi champignon */
  readonly needsHeight?: boolean;
  /** Il rapetisse le kart tant que c'est vrai (progression/shrink.ts, prêté) */
  readonly lendsShrink?: boolean;
  /** Il prête des pneus à crampons tant que c'est vrai (progression/studs.ts) */
  readonly lendsStuds?: boolean;
  /** Le kart est pris (une bulle prison) : sa conduite attend, ses appuis comptent */
  readonly holds?: boolean;
  readonly hp: number;
  readonly maxHp: number;
  /** Its phase now (0 first), their count */
  readonly phase: number;
  readonly phases: number;
  /** The phases' notches on its gauge (shares of its health, the second phase's first) */
  readonly notches: readonly number[];
  /** A step: its moves, what they do to the kart */
  tick(now: number, prey: BossPrey): BossEvents;
  /** The pause over: its clocks moved on */
  shift(waited: number): void;
  /** Hit by an object (a missile, a rock's blast). True: its health taken */
  struckBy(kind: "missile" | "rock", now: number): boolean;
  /**
   * Where a missile goes (`from`: the missile, the boss of several bodies picks the
   * one it heads to), null: out of reach now (nothing to home in on)
   */
  target(from?: BossAimer): BossTarget | null;
  /** Where its « Touchable » sights go (several bodies: each one that can be hurt) */
  weakTargets?(now: number): BossTarget[];
  /** A tag over the arena now (Wukong's vanished clone), null: none */
  tag?(now: number): BossTag | null;
  /** (x, y) is in a wall of its own (Wukong's rock spikes); a kart at `from` drives out */
  solid?(x: number, y: number, from?: Point): boolean;
  /** A blast at (x, y) of `radius` reaches it */
  reached(x: number, y: number, radius: number): boolean;
  /** Something at (x, y), `z` over the ground, of `radius` touches its body (in 3D) */
  struck(x: number, y: number, z: number, radius: number): boolean;
  /** It can be hurt now: the HUD's « Touchable » sight over its target */
  weak(now: number): boolean;
  /** Where its help bubble shows (over its head), null: none */
  anchor(): (Point & { z: number; floor?: number }) | null;
  /** Its help bubble's text now (« Bâton levé : il va frapper en arc ! »), null: none */
  bubble(now: number): string | null;
  /**
   * Où regarder quand le joueur le cible (boss-lock.ts) : plusieurs corps, leur milieu
   * (jamais lequel est le vrai) ; undefined : hors de vue, la caméra ne bouge pas ;
   * null : la vue normale (il poursuit le kart). Sans elle : son corps sur le radar
   */
  gaze?(now: number): Point | null | undefined;
  /** Rien à cibler de tout le combat : pas de bouton « Cibler » */
  readonly lockless?: boolean;
  /** Its marks on the radar now */
  radarMarks(now: number): BossRadarMarks;
  /**
   * What its boxes give now, each with its weight (the prelude's range: missiles,
   * then shields); none or null: its BossInfo's
   */
  powers?(): readonly { power: PowerId; weight: number }[] | null;
  /**
   * Its blow (`rock`) did not hurt the kart (a shield took it: the prelude's range
   * counts it). True: counted
   */
  parried?(now: number): boolean;
  /** Personne n'y perd de cœur (la Loterie des objets) */
  readonly gentle?: boolean;
  /** Le temps qu'il reste (s), s'il est compté */
  left?(): number;
  /** Fini sans qu'il soit battu : le temps écoulé ; null : pas encore */
  ended?(now: number): "won" | "lost" | null;
}

/** Le milieu de plusieurs corps ; undefined : aucun */
export function middleOf(bodies: readonly Point[]): Point | undefined {
  if (bodies.length === 0) {
    return undefined;
  }
  let [x, y] = [0, 0];
  for (const body of bodies) {
    x += body.x / bodies.length;
    y += body.y / bodies.length;
  }
  return { x, y };
}

/** The phase (0..) of a boss's health share, its notches (the second phase's first) */
export function phaseOfShare(
  share: number,
  notches: readonly number[]
): number {
  let phase = 0;
  for (const [i, notch] of notches.entries()) {
    if (share <= notch + 1e-9) {
      phase = i + 1;
    }
  }
  return phase;
}
