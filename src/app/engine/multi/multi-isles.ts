import type { IsleMessage } from "./multi-protocol";

/**
 * Les îles de l'hôte (hub/archipel) chez ses invités : chacune est un texte
 * (archipel-save.ts writePlot), envoyé en morceaux, peu à la fois pour ne pas retarder
 * les karts. L'hôte sait ce que chaque invité a déjà (IsleOutbox) ; l'invité remet les
 * morceaux ensemble (IsleInbox). Sans réseau ni île : MultiService les branche.
 */

/** Les îles d'un archipel, au plus (hub/archipel/plot.ts PLOTS) */
export const ISLES_MAX = 5;
/** Un morceau : tant de signes (doublés par leurs guillemets, il tient dans un message) */
export const ISLE_CHUNK = 3800;
/** Une île : tant de morceaux au plus ; au-delà, elle ne part pas */
export const ISLE_CHUNKS_MAX = 64;
/** Autant de morceaux pour un invité à chaque battement de la partie (250 ms) */
const PACE = 6;

/** Une île en route vers un invité */
interface Sending {
  at: number;
  text: string;
  /** Son envoi, et le prochain morceau */
  v: number;
  next: number;
}

/** Ce qu'un invité a reçu en entier (null : rien encore), ce qui part */
interface Bag {
  has: (string | null)[];
  sending: Sending | null;
}

const chunksOf = (text: string) =>
  Math.max(1, Math.ceil(text.length / ISLE_CHUNK));

export class IsleOutbox {
  private texts: readonly string[] = [];
  private readonly bags = new Map<string, Bag>();
  private version = 0;

  /** Les îles telles qu'elles sont maintenant, dans l'ordre des emplacements */
  lay(texts: readonly string[]) {
    // (une île trop grande : ni elle ni les suivantes, elles se suivent)
    const huge = texts.findIndex((text) => chunksOf(text) > ISLE_CHUNKS_MAX);
    this.texts = texts.slice(0, huge < 0 ? ISLES_MAX : huge);
  }

  /** Un invité arrive, ou revient après une coupure : tout lui repart */
  welcome(id: string) {
    this.bags.set(id, { has: [], sending: null });
  }

  /** Les invités encore là : les autres sont oubliés */
  keep(ids: readonly string[]) {
    for (const id of this.bags.keys()) {
      if (!ids.includes(id)) {
        this.bags.delete(id);
      }
    }
  }

  knows(id: string): boolean {
    return this.bags.has(id);
  }

  /** Les prochains morceaux pour cet invité ; vide : il a tout */
  take(id: string, count = PACE): IsleMessage[] {
    const bag = this.bags.get(id);
    const messages: IsleMessage[] = [];
    while (bag && messages.length < count) {
      const { sending } = bag;
      // (l'île a changé en route : elle repart du début, telle qu'elle est)
      if (!sending || this.texts[sending.at] !== sending.text) {
        const at = this.texts.findIndex((text, k) => bag.has[k] !== text);
        if (at < 0) {
          bag.sending = null;
          break;
        }
        bag.sending = { at, text: this.texts[at], v: ++this.version, next: 0 };
        continue;
      }
      const { at, text, v, next } = sending;
      const n = chunksOf(text);
      messages.push({
        t: "isle",
        at,
        of: this.texts.length,
        v,
        i: next,
        n,
        c: text.slice(next * ISLE_CHUNK, (next + 1) * ISLE_CHUNK),
      });
      sending.next++;
      if (sending.next === n) {
        bag.has[at] = text;
        bag.sending = null;
      }
    }
    return messages;
  }

  /** Tout ce qui lui manque, d'un coup (une course commence) */
  flush(id: string): IsleMessage[] {
    return this.take(id, Infinity);
  }
}

/** Une île reçue en entier : son rang, le nombre d'îles de l'hôte, son texte */
export interface IsleText {
  at: number;
  of: number;
  text: string;
}

export class IsleInbox {
  private v = -1;
  private parts: string[] = [];

  /** Un morceau de plus ; l'île, quand c'était le dernier. Un morceau perdu : rien */
  take({ at, of, v, i, n, c }: IsleMessage): IsleText | null {
    if (i === 0) {
      this.v = v;
      this.parts = [];
    }
    if (v !== this.v || i !== this.parts.length) {
      this.v = -1;
      return null;
    }
    this.parts.push(c);
    if (this.parts.length < n) {
      return null;
    }
    const text = this.parts.join("");
    this.v = -1;
    this.parts = [];
    return { at, of, text };
  }
}
