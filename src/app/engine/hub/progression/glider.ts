import type { Racer } from "../../models/racer";
import type { IslandSurface } from "../hub-platforms";

/**
 * LE PLANEUR (capacité « planeur », abilities.ts ; gagné contre le Dragon azur) : en
 * l'air après un grand saut (une falaise, un tremplin), la touche de saut GARDÉE ouvre
 * une voile. Descente douce, on dirige à gauche et à droite, le frein pique vers le sol ;
 * lâcher la touche referme la voile et le kart retombe comme d'habitude. Un COURANT D'AIR
 * fait remonter jusqu'à son sommet ; à son pied, garder la touche de saut suffit pour
 * s'envoler (on ressort donc toujours d'un trou où il y en a un).
 *
 * Jamais bloqué : la voile garde un peu d'allure au kart ; contre une paroi elle se
 * referme (il retombe au sol, il faut relâcher la touche pour la rouvrir) ; au large, le
 * vent le ramène vers l'île (amphibious.ts seaCurrent). Pur : aucun dessin
 * (draft-view.ts, aloft/aloft-view.ts), aucune touche lue ici.
 *
 * Distances en px de la carte, vitesses en px par tick, temps en ticks (60 par s).
 */

/** La voile s'ouvre au bout de ce temps en l'air (un petit saut n'en a pas besoin) */
export const GLIDE_OPEN_TICKS = 12;
/** Il faut ce vide sous le kart pour qu'elle s'ouvre */
export const GLIDE_CLEAR = 9;
/** … et qu'il ne monte plus plus vite que ça (l'élan du tremplin d'abord) */
export const GLIDE_OPEN_RISE = 0.12;
/** Sa descente : la voile ouverte, le frein tenu */
export const GLIDE_FALL = 0.2;
export const GLIDE_DIVE = 0.55;
/** La vitesse verticale rejoint celle voulue de cette part à chaque tick */
export const GLIDE_EASE = 0.07;
/** L'allure gardée au moins (part de la vitesse de pointe) */
export const GLIDE_PACE = 0.62;
/** Un courant d'air : sa montée, l'adoucissement de son sommet (px) */
export const LIFT_RISE = 0.62;
export const LIFT_SOFT = 45;
/** Au pied d'un courant, touche de saut gardée ce temps : il s'envole */
export const LIFT_HOLD = 14;
/** Le pied d'un courant : jusqu'à cette hauteur au-dessus de sa base */
export const LIFT_FOOT = 40;
/** La voile se déplie (se replie) en ce temps (ms) */
export const GLIDE_UNFOLD = 220;

/**
 * Un courant d'air : une colonne debout sur la carte. Il n'agit que sur un kart qui a la
 * voile ouverte (ou garde la touche de saut à son pied)
 */
export interface Updraft {
  id: string;
  x: number;
  y: number;
  radius: number;
  /** De cette hauteur (celle du sol à son pied) à celle-ci (px au-dessus de la mer) */
  base: number;
  top: number;
  /** Il ne souffle qu'une fois ce trésor du ciel trouvé (aloft/aloft.service.ts) */
  needs?: string;
  /**
   * Son panache se voit jusque-là, plus haut que là où il porte : ce qui l'entoure le
   * cacherait de loin (dessin seulement : draft-view.ts)
   */
  beacon?: number;
}

/** Le haut du panache d'un courant, au-dessus de là où il porte (px) */
const PLUME = 40;

export function draftTip(draft: Updraft): number {
  return Math.max(draft.top + PLUME, draft.beacon ?? 0);
}

/** Une petite île dans le ciel : son dessus rond et plat, où l'on se pose et roule */
export interface SkyIslet {
  id: string;
  x: number;
  y: number;
  radius: number;
  top: number;
  /** Son rocher descend jusque-là sous elle (px ; sans : 96 pour 72 px de rayon) */
  deep?: number;
  /** Une butte en son milieu : plate jusqu'à `flat`, en pente jusqu'à `foot` (px) */
  mound?: { flat: number; foot: number; rise: number };
}

/** Le dessus d'une île du ciel à `d` px de son milieu, au-dessus de `top` */
export function moundRise(islet: SkyIslet, d: number): number {
  const { mound } = islet;
  return mound
    ? mound.rise *
        Math.max(0, Math.min(1, (mound.foot - d) / (mound.foot - mound.flat)))
    : 0;
}

/**
 * Ce qui commande la voile à ce tick. `held` : la touche de saut ; `may` : la capacité
 * (gagnée, ou prêtée) ; `ground` : la hauteur du sol sous le kart
 */
export interface GlideInput {
  held: boolean;
  dive: boolean;
  may: boolean;
  ground: number;
}

/** Ce qu'un tick de la voile a fait (ses sons, ses effets) */
export type GlideEvent = "opened" | "closed" | "lifted" | null;

/** Le courant sous un point (null : aucun), le plus haut s'ils se touchent */
export function draftAt(
  drafts: readonly Updraft[],
  x: number,
  y: number,
  h: number
): Updraft | null {
  let found: Updraft | null = null;
  for (const draft of drafts) {
    if (
      h >= draft.base - LIFT_FOOT &&
      h < draft.top + LIFT_SOFT &&
      Math.hypot(x - draft.x, y - draft.y) <= draft.radius &&
      (!found || draft.top > found.top)
    ) {
      found = draft;
    }
  }
  return found;
}

/** La vitesse verticale qu'un courant donne à cette hauteur (0 à son sommet) */
export function liftOf(draft: Updraft, h: number): number {
  return LIFT_RISE * Math.max(-0.3, Math.min(1, (draft.top - h) / LIFT_SOFT));
}

/** La vitesse verticale au tick suivant, voile ouverte */
export function glideVz(
  vz: number,
  h: number,
  dive: boolean,
  draft: Updraft | null
): number {
  let want = dive ? -GLIDE_DIVE : -GLIDE_FALL;
  if (draft && !dive) {
    want = liftOf(draft, h);
  }
  return vz + (want - vz) * GLIDE_EASE;
}

/** La voile d'un kart : ouverte ou non, prête à s'ouvrir ou non */
export class Glider {
  /** La touche doit être relâchée avant de rouvrir (une paroi touchée) */
  private spent = false;
  private wallHits = 0;
  private held = 0;
  private lifted = false;
  /** Dépliée (0..1), pour le dessin */
  shown = 0;

  constructor(private readonly drafts: readonly Updraft[]) {}

  /**
   * Avant la hauteur du kart (RacerService.updateHeight) : ouvre ou ferme la voile et
   * pose `racer.glideVz`, la vitesse verticale que la voile lui donne (null : la chute
   * de toujours)
   */
  tick(racer: Racer, input: GlideInput): GlideEvent {
    const open = racer.glideVz !== null;
    if (!input.held) {
      this.spent = false;
    }
    this.held = input.held ? this.held + 1 : 0;
    const bumped = racer.wallHits > this.wallHits;
    this.wallHits = racer.wallHits;
    if (open && bumped) {
      this.spent = true;
    }
    const down = racer.fallStart >= 0 || Number.isNaN(racer.h);
    if (!input.may || !input.held || this.spent || down) {
      return this.close(racer);
    }
    const draft = draftAt(this.drafts, racer.x, racer.y, racer.h);
    if (!racer.airborne) {
      // (au pied d'un courant : la voile se gonfle et l'emporte)
      if (!draft || this.held < LIFT_HOLD || racer.h > draft.base + LIFT_FOOT) {
        return this.close(racer);
      }
      racer.airborne = true;
      racer.airTicks = 0;
      racer.vz = LIFT_RISE * 0.7;
      racer.h += racer.vz;
    } else if (
      !open &&
      (racer.airTicks < GLIDE_OPEN_TICKS ||
        racer.vz > GLIDE_OPEN_RISE ||
        (racer.h - input.ground < GLIDE_CLEAR && !draft))
    ) {
      return null;
    }
    racer.glideVz = glideVz(racer.vz, racer.h, input.dive, draft);
    const entered = draft !== null && !this.lifted;
    this.lifted = draft !== null;
    if (!open) {
      return "opened";
    }
    return entered ? "lifted" : null;
  }

  /** La voile à cette image : dépliée ou repliée d'un cran */
  show(racer: Racer, delta: number): number {
    const way = racer.glideVz === null ? -1 : 1;
    this.shown = Math.min(
      1,
      Math.max(0, this.shown + (way * delta) / GLIDE_UNFOLD)
    );
    return this.shown;
  }

  /** Repliée d'un coup (téléporté, une course qui part) */
  reset(racer: Racer) {
    racer.glideVz = null;
    this.spent = false;
    this.held = 0;
    this.shown = 0;
    this.wallHits = racer.wallHits;
  }

  private close(racer: Racer): GlideEvent {
    this.lifted = false;
    if (racer.glideVz === null) {
      return null;
    }
    racer.glideVz = null;
    return "closed";
  }
}

/** Le pas des grilles des îles du ciel (px) */
const ISLET_CELL = 8;

/** Le dessus des îles du ciel, en étages du terrain (hub-platforms.ts) */
export function skyIsletSurfaces(islets: readonly SkyIslet[]): IslandSurface[] {
  return islets.map((islet) => {
    const mid = Math.ceil(islet.radius / ISLET_CELL);
    const cols = 2 * mid + 1;
    return {
      x: islet.x - mid * ISLET_CELL,
      y: islet.y - mid * ISLET_CELL,
      cell: ISLET_CELL,
      cols,
      heights: Array.from({ length: cols * cols }, (_, k) => {
        const i = (k % cols) - mid;
        const j = Math.floor(k / cols) - mid;
        const d = Math.hypot(i, j) * ISLET_CELL;
        return d <= islet.radius ? islet.top + moundRise(islet, d) : null;
      }),
    };
  });
}
