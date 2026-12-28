import type { Racer } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import type { IslandSurface } from "../hub-platforms";

/**
 * LE PLANEUR (capacité « planeur », abilities.ts ; gagné contre le Dragon azur) : en
 * l'air après un grand saut (une falaise, un tremplin), la touche de saut GARDÉE ouvre
 * une voile. Descente douce, on dirige à gauche et à droite, le frein pique vers le sol ;
 * lâcher la touche referme la voile et le kart retombe comme d'habitude. Un COURANT D'AIR
 * monte vite jusqu'à son sommet, et y tient le kart immobile ; à son pied, garder la touche de saut suffit pour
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
/** L'allure gardée au moins (part de la vitesse de pointe en 100cc : glideLevel) */
export const GLIDE_PACE = 0.62;
/** Un courant d'air : sa montée, l'adoucissement de son sommet (px) */
export const LIFT_RISE = 0.62;
export const LIFT_SOFT = 45;
/** Au pied d'un courant, touche de saut gardée ce temps : il s'envole */
export const LIFT_HOLD = 14;
/** Le pied d'un courant : jusqu'à cette hauteur au-dessus de sa base */
export const LIFT_FOOT = 40;
/** … bien plus vite pour qui s'y laisse porter (hors course, hors Descente du Dragon) */
export const LIFT_FAST = 2.5;
const LIFT_FAST_EASE = 0.14;
/**
 * Un courant PREND le kart à son pied, ou en chemin s'il n'accélère pas : il le ramène
 * dans son axe, le monte tout droit, puis le tient immobile à son sommet. On tourne sur
 * place ; accélérer le fait repartir. Accélérateur gardé depuis la montée (l'écran
 * tactile accélère tout seul) : il repart au bout de HOVER_WAIT (ticks)
 */
export const HOVER_WAIT = 90;
/** Si près du sommet (px), il est arrivé ; pris seulement plus bas que CATCH_UNDER */
export const HOVER_NEAR = 8;
const CATCH_UNDER = 40;
/** Ramené dans l'axe : part de l'écart par tick, au plus (px), en douceur (ticks) */
const CENTRE_SHARE = 0.05;
const CENTRE_MOST = 1.1;
const CENTRE_EASE = 30;
/** Pris : son allure perdue à chaque tick ; reparti : rendue en ce temps (ticks) */
const STILL_DRAG = 0.1;
const LEAVE_EASE = 40;
/** Jamais tout à fait nulle : un kart à l'arrêt ne tourne pas (RacerService) */
const STILL_LEAST = 0.004;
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
  /** L'accélérateur : il fait repartir un kart immobile en haut d'un courant */
  gas: boolean;
  /** Une course, ou la Descente du Dragon : un courant porte, sans jamais arrêter */
  through?: boolean;
}

/** Au-dessus de sa pointe en 100cc, la voile le freine de cette part à chaque tick */
const GLIDE_DRAG = 0.03;

/** La pointe du kart sous sa voile (niveau du moteur) : en px par tick, celle du 100cc */
export function glideTop(max: number, difficulty: number): number {
  return (max * difficulty) / Difficulty.cc100;
}

/**
 * Le niveau du moteur au tick suivant, voile ouverte (`max` : sa pointe) : jamais moins
 * que l'allure de la voile, et ramené doucement à sa pointe en 100cc. Les îles et la
 * Descente sont placées pour elle, dans toutes les cylindrées (en 50cc on tombait avant
 * d'arriver, en 200cc on ne tenait ni dans la gorge ni dans la Descente)
 */
export function glideLevel(
  level: number,
  max: number,
  difficulty: number
): number {
  const top = glideTop(max, difficulty);
  return level > top
    ? Math.max(top, level * (1 - GLIDE_DRAG))
    : Math.max(level, top * GLIDE_PACE);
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
export function liftOf(draft: Updraft, h: number, rise = LIFT_RISE): number {
  const under = (draft.top - h) / LIFT_SOFT;
  return Math.max(-0.3 * LIFT_RISE, rise * Math.min(1, under));
}

/** La vitesse verticale au tick suivant, voile ouverte ; `fast` : un courant l'emporte */
export function glideVz(
  vz: number,
  h: number,
  dive: boolean,
  draft: Updraft | null,
  fast = false
): number {
  if (draft && !dive) {
    const want = liftOf(draft, h, fast ? LIFT_FAST : LIFT_RISE);
    return vz + (want - vz) * (fast ? LIFT_FAST_EASE : GLIDE_EASE);
  }
  return vz + ((dive ? -GLIDE_DIVE : -GLIDE_FALL) - vz) * GLIDE_EASE;
}

/**
 * Son inclinaison sous la voile (rad ; positive : son côté gauche monte) : penché vers
 * l'intérieur du virage (`lean` -1…1, + à gauche ; `shown` : la voile, 0…1)
 */
export function glideRoll(lean: number, shown: number): number {
  return -lean * 0.3 * shown;
}

/** La voile d'un kart : ouverte ou non, prête à s'ouvrir ou non */
export class Glider {
  /** La touche doit être relâchée avant de rouvrir (une paroi touchée) */
  private spent = false;
  private wallHits = 0;
  private held = 0;
  private lifted = false;
  /** Le courant qui le porte (null : aucun), depuis quand, et depuis quand au sommet */
  private caught: Updraft | null = null;
  private carried = 0;
  private waited = 0;
  /** L'accélérateur relâché une fois en haut */
  private eased = false;
  /** Celui qu'il vient de quitter : il ne le reprend pas ; depuis quand (allure rendue) */
  private left: Updraft | null = null;
  private away = LEAVE_EASE;
  /** Ce dont le courant ramène le kart dans son axe à ce tick (px de la carte) */
  readonly pull = { x: 0, y: 0 };
  /** Dépliée (0..1), pour le dessin */
  shown = 0;

  constructor(
    private readonly drafts: readonly Updraft[],
    /** Ceux qu'un lieu dessine lui-même (sanctuary/), toujours ouverts */
    private readonly own: readonly Updraft[] = []
  ) {}

  /**
   * Avant la hauteur du kart (RacerService.updateHeight) : ouvre ou ferme la voile et
   * pose `racer.glideVz`, la vitesse verticale que la voile lui donne (null : la chute
   * de toujours)
   */
  tick(racer: Racer, input: GlideInput): GlideEvent {
    const open = racer.glideVz !== null;
    this.pull.x = this.pull.y = 0;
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
    const draft =
      draftAt(this.drafts, racer.x, racer.y, racer.h) ??
      draftAt(this.own, racer.x, racer.y, racer.h);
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
    this.carry(racer, input, draft);
    const fast = !input.through;
    racer.glideVz = glideVz(racer.vz, racer.h, input.dive, draft, fast);
    const entered = draft !== null && !this.lifted;
    this.lifted = draft !== null;
    if (!open) {
      return "opened";
    }
    return entered ? "lifted" : null;
  }

  /** Immobile en haut d'un courant, il attend qu'on accélère */
  get hovering(): boolean {
    return this.caught !== null && this.waited > 0;
  }

  /** Le courant prend le kart, le tient dans son axe, le laisse repartir */
  private carry(racer: Racer, input: GlideInput, draft: Updraft | null) {
    this.away++;
    if (draft !== this.left) {
      this.left = null;
    }
    if (!draft || draft !== this.caught || input.dive || input.through) {
      this.caught = null;
    }
    if (!draft || input.dive || input.through || draft === this.left) {
      return;
    }
    if (!this.caught) {
      const foot = racer.h <= draft.base + LIFT_FOOT;
      if (racer.h > draft.top - CATCH_UNDER || (input.gas && !foot)) {
        return;
      }
      this.caught = draft;
      this.carried = this.waited = 0;
      this.eased = false;
    }
    this.carried++;
    if (this.waited > 0 || racer.h >= draft.top - HOVER_NEAR) {
      this.waited++;
      this.eased ||= !input.gas;
      if (input.gas && (this.eased || this.waited > HOVER_WAIT)) {
        this.left = draft;
        this.caught = null;
        this.away = 0;
        return;
      }
    }
    const dx = draft.x - racer.x;
    const dy = draft.y - racer.y;
    const gap = Math.hypot(dx, dy);
    if (gap > 0) {
      const step =
        Math.min(CENTRE_MOST, gap * CENTRE_SHARE) *
        Math.min(1, this.carried / CENTRE_EASE);
      this.pull.x = (dx / gap) * step;
      this.pull.y = (dy / gap) * step;
    }
  }

  /**
   * Le niveau du moteur au tick suivant : celui de la voile (glideLevel) ; porté par un
   * courant, il s'arrête ; reparti, il reprend son allure peu à peu
   */
  level(level: number, max: number, difficulty: number): number {
    const top = glideTop(max, difficulty);
    if (this.caught) {
      return Math.max(top * STILL_LEAST, level * (1 - STILL_DRAG));
    }
    const want = glideLevel(level, max, difficulty);
    return this.away < LEAVE_EASE
      ? Math.max(level, (want * this.away) / LEAVE_EASE)
      : want;
  }

  /** La voile à cette image : dépliée ou repliée d'un cran */
  show(racer: Racer, delta: number, open = racer.glideVz !== null): number {
    const way = open ? 1 : -1;
    this.shown = Math.min(
      1,
      Math.max(0, this.shown + (way * delta) / GLIDE_UNFOLD)
    );
    return this.shown;
  }

  /** La touche tenue a déjà servi (un saut de la paroi) : à relâcher avant de l'ouvrir */
  spend() {
    this.spent = true;
  }

  /** Repliée d'un coup (téléporté, une course qui part) */
  reset(racer: Racer) {
    racer.glideVz = null;
    this.pull.x = this.pull.y = 0;
    this.caught = this.left = null;
    this.away = LEAVE_EASE;
    this.spent = false;
    this.lifted = false;
    this.held = 0;
    this.shown = 0;
    this.wallHits = racer.wallHits;
  }

  private close(racer: Racer): GlideEvent {
    this.lifted = false;
    this.caught = this.left = null;
    this.away = LEAVE_EASE;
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
