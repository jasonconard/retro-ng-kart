/**
 * Les ROUES D'OBSIDIENNE (la capacité « obsidienne », abilities.ts) : la lave porte le
 * kart quelques secondes, puis elle le lâche : il s'enfonce et on le repêche sur la
 * berge, comme toujours. Pur : ni three.js, ni service, rien d'alloué par pas.
 *
 * La jauge se vide sur la lave (en l'air au-dessus aussi : sauter n'y change rien) et se
 * remplit les roues au sol. Vidée, elle doit se refaire un peu avant de porter à nouveau.
 *
 * OÙ : en balade seulement. Jamais en course, en arène ni contre un boss, ni pendant un
 * défi (aucun raccourci, les temps restent comparables), et jamais dans le domaine des
 * courses au bord de la lave (OBSIDIAN_OFF : Lava Works, la Jungle volcanique), même en
 * balade : la lave y garde sa règle, celle qu'on y apprend pour la course.
 */

/** Sur la lave (pas de physique, 1/60 s) : 7 s ; la jauge refaite au sol : 3 s */
export const OBSIDIAN_TIME = 7 * 60;
export const OBSIDIAN_REST = 3 * 60;
/** Il reste moins que ça (pas) : elles vont lâcher, on le montre */
export const OBSIDIAN_SOON = 2 * 60;
/** Vidée, elle porte de nouveau à partir de là (part de la jauge) */
export const OBSIDIAN_READY = 0.5;
/** La lave sous les roues : un peu moins vite que sur la route */
export const LAVA_GROUND = 0.94;

/** Les domaines sans effet (x0, y0, x1, y1), ceux de races.json (obsidian.spec.ts compare) */
export const OBSIDIAN_OFF: readonly {
  race: string;
  box: readonly [number, number, number, number];
}[] = [
  { race: "lava-works", box: [22_147, 4265, 24_811, 6665] },
  { race: "volcano-jungle", box: [23_867, 8660, 25_483, 10_236] },
];

/** Dans le domaine d'une course de lave : les roues n'y font rien */
export function obsidianOff(x: number, y: number): boolean {
  return OBSIDIAN_OFF.some(
    ({ box }) => x >= box[0] && y >= box[1] && x <= box[2] && y <= box[3]
  );
}

export interface ObsidianInput {
  /** La capacité, et le droit de s'en servir ici */
  may: boolean;
  /** De la lave sous le kart (au sol, ou en l'air au-dessus) */
  lava: boolean;
  /** En l'air : rien ne se refait */
  airborne: boolean;
}

/** Ce qu'un pas a fait : `on` elles prennent feu ; `soon` bientôt ; `out` elles lâchent */
export type ObsidianEvent = "on" | "soon" | "out" | null;

/** Ce que la jauge montre */
export interface ObsidianHud {
  /** Ce qui reste (0..1, par vingtièmes) */
  gauge: number;
  /** Bientôt fini */
  soon: boolean;
  /** Sur la lave (sinon : elle se refait) */
  on: boolean;
}

export class Obsidian {
  private left = OBSIDIAN_TIME;
  private spent = false;
  private riding = false;

  /** La lave le porte à ce pas */
  get on(): boolean {
    return this.riding;
  }

  get full(): boolean {
    return this.left >= OBSIDIAN_TIME;
  }

  /** Elles porteraient si le kart allait sur la lave maintenant */
  get ready(): boolean {
    return !this.spent;
  }

  tick({ may, lava, airborne }: ObsidianInput): ObsidianEvent {
    if (lava && may && !this.spent) {
      const began = !this.riding;
      this.riding = true;
      this.left -= 1;
      if (this.left <= 0) {
        this.left = 0;
        this.riding = false;
        this.spent = true;
        return "out";
      }
      if (began) {
        return "on";
      }
      return this.left === OBSIDIAN_SOON ? "soon" : null;
    }
    this.riding = false;
    if (!lava && !airborne) {
      this.left = Math.min(
        OBSIDIAN_TIME,
        this.left + OBSIDIAN_TIME / OBSIDIAN_REST
      );
      if (this.left >= OBSIDIAN_READY * OBSIDIAN_TIME) {
        this.spent = false;
      }
    }
    return null;
  }

  reset() {
    this.left = OBSIDIAN_TIME;
    this.spent = false;
    this.riding = false;
  }

  hud(): ObsidianHud {
    return {
      gauge: Math.ceil((this.left / OBSIDIAN_TIME) * 20) / 20,
      soon: this.riding && this.left <= OBSIDIAN_SOON,
      on: this.riding,
    };
  }
}
