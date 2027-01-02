import type { Language } from "../services/settings.service";
import { EN_HELP_ITEMS } from "./help-items-en";
import {
  CHANCE_KARTS,
  POWERS,
  PowerId,
  PowerInfo,
  PowerKind,
  chanceTable,
} from "../../engine/models/power";

/*
 * The help screen's object cards (Options → Aide → Objets). What the game knows of
 * an object (name, icon, kind, uses, aim, held, breakable, chances) comes from
 * POWERS (engine/models/power.ts); only the written texts live here (HELP_TEXTS).
 * A new object: add it to POWERS, then its texts below (a test checks they exist).
 */

/** A kind of object as the help shows it: its name and colour */
export interface HelpGenre {
  kind: PowerKind;
  name: string;
  /** CSS colour of its dot and label */
  color: string;
}

/** The kinds in the order of the list (the objects sorted by them) */
export const HELP_GENRES: HelpGenre[] = [
  { kind: "boost", name: "Vitesse", color: "#4be38b" },
  { kind: "attack", name: "Attaque", color: "#ff4f5e" },
  { kind: "trap", name: "Piège", color: "#ff9f1c" },
  { kind: "defense", name: "Défense", color: "#35d6ff" },
  { kind: "area", name: "Zone", color: "#b98cff" },
];

/** The texts written for an object's card */
export interface HelpTexts {
  /** « Ce qu'il fait » */
  effect: string;
  /** « Astuces » (2 lines) */
  tips: string[];
  /** The notes under the boxes' values, when the default does not say it well */
  targetNote?: string;
  heldNote?: string;
  breakableNote?: string;
}

/**
 * The written texts of each object, in the list's order within its kind (the list
 * is sorted by kind, HELP_GENRES, then by this order).
 */
export const HELP_TEXTS: Record<PowerId, HelpTexts> = {
  carrot: {
    effect: "Un coup de vitesse tout de suite : le kart bondit en avant.",
    tips: [
      "Garde-la pour une ligne droite ou la sortie d'un virage.",
      "Utilise-la dans l'herbe : elle t'en sort sans perdre de vitesse.",
    ],
  },
  burger: {
    effect: "Un coup de vitesse, comme la carotte : croque-le et file.",
    tips: [
      "Enchaîne-le avec un mini-turbo pour aller encore plus vite.",
      "Sur un raccourci hors piste, il t'évite de ralentir.",
    ],
  },
  rainbow: {
    effect:
      "Un long coup de vitesse : le kart brille aux couleurs de l'arc-en-ciel pendant tout le boost.",
    tips: [
      "Il dure longtemps : garde-le pour une longue ligne droite.",
      "Il arrive surtout aux derniers : de quoi remonter le peloton.",
    ],
  },
  elekBall: {
    effect:
      "Un bouclier doré incassable : le kart file seul sur la piste pendant 5 s et écarte les karts qu'il croise.",
    tips: [
      "Il conduit pour toi : profites-en pour souffler dans les virages.",
      "Rien ne l'arrête : même un missile rebondit dessus.",
    ],
    targetNote: "Le kart suit seul la piste",
  },
  comet: {
    effect:
      "Tu deviens une boule de feu géante pendant 2 s : très vite, et les karts touchés font un salto.",
    tips: [
      "Fonce dans un groupe de karts : chacun fait un salto.",
      "Garde-la pour une ligne droite : 2 s passent vite.",
    ],
  },
  magicHat: {
    effect:
      "Lancé devant, il échange ta place avec celle du kart qu'il touche.",
    tips: [
      "Vise un kart loin devant : tu prends sa place d'un coup.",
      "Tenu derrière toi, il arrête un objet qui arrive.",
    ],
  },
  shuriken: {
    effect:
      "Trois lancers tout droit : chaque shuriken fait tourner le kart qu'il touche.",
    tips: [
      "Lance-les un par un : un raté n'en gâche qu'un sur trois.",
      "Vise derrière toi pour gêner celui qui te colle.",
    ],
  },
  lightning: {
    effect:
      "Un rond suit le kart visé, même très loin devant, puis un éclair y tombe : tête-à-queue.",
    tips: [
      "Le rond est sous toi ? Quand il cesse de te suivre, freine ou accélère pour en sortir. Un bouclier marche aussi.",
      "Garde-le pour la fin : le kart touché perd de précieuses places.",
    ],
    targetNote: "Le kart visé, même loin",
    breakableNote: "Un turbo, un coup de frein ou un bouclier y échappe",
  },
  rock: {
    effect:
      "Lance-le en cloche : il explose en touchant le sol et fait faire un salto à tous les karts tout près. Même à toi, si tu es dedans !",
    tips: [
      "Vise un groupe de karts : un seul rocher peut en renverser plusieurs.",
      "Tenu derrière toi, il arrête un objet… mais il explose sur toi : lâche-le à temps.",
    ],
  },
  snatch: {
    effect: "Vole l'objet du kart juste devant toi : il passe dans ta case.",
    tips: [
      "Attends qu'un kart proche devant toi ait un objet.",
      "Sans kart assez près, il ne prend rien : approche d'abord.",
    ],
    targetNote: "Le kart proche devant toi",
  },
  missile: {
    effect:
      "Il se verrouille tout seul sur le kart le plus proche devant toi, jamais derrière, et le suit jusqu'à lui. En explosant, il fait faire un tête-à-queue aux karts tout proches.",
    tips: [
      "Ne reste pas collé à ta cible : l'explosion peut te toucher aussi.",
      "Un missile arrive ? Tiens un objet derrière toi, ou sors bouclier, boule elek ou comète.",
    ],
    targetNote: "Le kart le plus proche devant toi",
    breakableNote: "Un objet tenu derrière l'arrête",
  },
  tripleMissile: {
    effect:
      "Trois missiles à tête chercheuse : chacun suit le kart devant toi jusqu'à lui.",
    tips: [
      "Lance-les l'un après l'autre pour remonter kart par kart.",
      "Le premier vise le kart devant : attends d'en avoir un en vue.",
    ],
    targetNote: "Le kart devant toi",
    breakableNote: "Un objet tenu derrière l'arrête",
  },
  ufo: {
    effect:
      "Une soucoupe file vers le premier et le foudroie d'un rayon : il fait un salto.",
    tips: [
      "Il arrive surtout aux derniers : il calme celui qui mène.",
      "Premier ? Écoute le « bip-bip » : il s'accélère quand il approche.",
    ],
    targetNote: "Le premier de la course",
  },
  oil: {
    effect:
      "Une flaque d'huile tombe derrière toi pendant 20 s : les karts qui roulent dessus glissent.",
    tips: [
      "Pose-la juste avant un virage : la glissade y coûte plus cher.",
      "Attention en revenant au même endroit : ta flaque te fait glisser aussi.",
    ],
    targetNote: "Derrière toi",
    heldNote: "Elle tombe dès l'appui",
  },
  potion: {
    effect:
      "Lancée en cloche, elle se casse en flaque verte : vue troublée et vitesse réduite pour qui passe dedans.",
    tips: [
      "Lance-la sur la trajectoire d'un virage serré.",
      "Tenue derrière toi, elle arrête un objet… mais elle se casse sur toi.",
    ],
    targetNote: "Devant ou derrière",
    breakableNote: "Un objet la casse",
  },
  shield: {
    effect:
      "Un bouclier électrique t'entoure pendant 10 s : il bloque une attaque ou un contact.",
    tips: [
      "Sors-le quand une alarme de missile sonne.",
      "Il ne bloque qu'un coup : ne le gaspille pas trop tôt.",
    ],
    targetNote: "Autour de toi",
    breakableNote: "Un coup le casse",
  },
  shootingStar: {
    effect:
      "Une étoile file tout droit et rebondit sur les murs : le kart touché fait un tête-à-queue.",
    tips: [
      "Dans un couloir étroit, ses rebonds la rendent dure à éviter.",
      "Tenue derrière toi, elle arrête un objet qui arrive.",
    ],
    breakableNote: "Un objet la casse",
  },
  tripleStar: {
    effect:
      "Trois étoiles tournent autour de toi : elles te protègent et touchent les karts au contact. Chaque appui en lance une.",
    tips: [
      "Garde-les autour de toi pour te protéger, lance la dernière.",
      "Colle un kart : les étoiles qui tournent le touchent.",
    ],
    heldNote: "Elles tournent autour de toi",
    breakableNote: "Un objet en casse une",
  },
  shockwave: {
    effect:
      "Une onde part de ton kart et repousse tous les karts proches, devant comme derrière.",
    tips: [
      "Attends d'être entouré : elle touche tout le monde autour.",
      "Près d'un bord de piste, elle pousse les autres dans le décor.",
    ],
    targetNote: "Tous les karts autour",
  },
};

/** A box of the card: its label, its value, the note under it */
export interface HelpFact {
  value: string;
  note: string;
  /** "yes": in green; "no": dimmed */
  tone: "plain" | "yes" | "no";
}

/** A line of « Viser / Lancer »: the device and what to do on it */
export interface HelpControl {
  device: "touch" | "pad" | "keys";
  label: string;
  icon: string;
  text: string;
}

/** A bar of « Reçu surtout »: a place, its chance as a share of the best place */
export interface HelpBar {
  place: number;
  /** Height in px (2: next to nothing) */
  height: number;
  /** "main": the places it comes at most; "some": also given; "rare": hardly */
  level: "main" | "some" | "rare";
}

/** An object's card, all it shows */
export interface HelpItem {
  id: PowerId;
  name: string;
  icon: string;
  genre: HelpGenre;
  uses: number;
  /** « 1 utilisation », « 3 utilisations » */
  usesLabel: string;
  /** The list's label under the name: « Attaque », « Attaque · ×3 » */
  genreLabel: string;
  effect: string;
  tips: string[];
  target: HelpFact;
  held: HelpFact;
  breakable: HelpFact;
  /** « Surtout 1er et 2e », « Du 3e au 6e » */
  received: string;
  bars: HelpBar[];
  /** « Lancer », « Viser et lancer », « Utiliser » */
  controlsTitle: string;
  controls: HelpControl[];
}

/** Height of the tallest bar of « Reçu surtout », px */
const BAR_MAX = 18;

/** The controls of an object: the box's title and a line per device */
export interface HelpControlTexts {
  title: string;
  /** Touch, pad, keys */
  lines: [string, string, string];
}

/**
 * The written words of the cards in one language: the French below (HELP_FR), the
 * English in help-items-en.ts (a test checks every object has its English).
 */
export interface HelpItemsLocale {
  /** The kinds' names */
  genres: Record<PowerKind, string>;
  /** The objects' names (none: POWERS' French names) */
  names?: Record<PowerId, string>;
  texts: Record<PowerId, HelpTexts>;
  targets: Record<PowerInfo["aim"], string>;
  /** « 1 utilisation », « 3 utilisations » */
  uses: (uses: number) => string;
  /** « Surtout 1er et 2e », « Du 3e au 6e » from the main places */
  received: (places: number[]) => string;
  controls: (power: PowerInfo) => HelpControlTexts;
  devices: Record<HelpControl["device"], string>;
  yes: string;
  no: string;
  /** The facts' default notes */
  notes: {
    front: string;
    frontBack: string;
    none: string;
    holdYes: string;
    holdNo: string;
    breakYes: string;
    breakNo: string;
  };
}

const placeName = (place: number) => `${place}${place === 1 ? "er" : "e"}`;

/** The French words of the cards (the reference) */
export const HELP_FR: HelpItemsLocale = {
  genres: Object.fromEntries(
    HELP_GENRES.map((genre) => [genre.kind, genre.name])
  ) as Record<PowerKind, string>,
  texts: HELP_TEXTS,
  targets: {
    none: "Sans visée",
    line: "Tout droit",
    lob: "En cloche",
    lock: "Verrouillage auto",
  },
  uses: (uses) => `${uses} utilisation${uses > 1 ? "s" : ""}`,
  received: (places) => {
    const names = places.map(placeName);
    const contiguous = places.every(
      (p, i) => i === 0 || p === places[i - 1] + 1
    );
    if (places.length >= 3 && contiguous) {
      return `Du ${names[0]} au ${names.at(-1)}`;
    }
    if (names.length === 1) {
      return `Surtout ${names[0]}`;
    }
    return `Surtout ${names.slice(0, -1).join(", ")} et ${names.at(-1)}`;
  },
  controls: (power) => {
    switch (power.aim) {
      case "lob":
        return {
          title: "Viser et lancer",
          lines: [
            "Glisse le doigt sur le bouton objet : la longueur règle la portée.",
            "Maintiens LB et vise au stick droit, puis relâche.",
            "Maintiens F : plus tu tiens, plus il va loin.",
          ],
        };
      case "line":
        return {
          title: "Viser et lancer",
          lines: [
            power.back
              ? "Glisse le doigt sur le bouton objet (bas : derrière), puis relâche."
              : "Glisse le doigt sur le bouton objet vers où viser, puis relâche.",
            "Maintiens LB et vise au stick droit, puis relâche.",
            power.back
              ? "Appuie sur F (avec ↓ : derrière toi)."
              : "Appuie sur F : il part droit devant.",
          ],
        };
      case "lock":
        return {
          title: "Lancer",
          lines: [
            "Touche le bouton objet : la cible s'affiche, il part tout seul.",
            "Appuie sur LB.",
            "Appuie sur F.",
          ],
        };
      default:
        return {
          title: "Utiliser",
          lines: [
            "Touche le bouton objet : il agit tout de suite.",
            "Appuie sur LB.",
            "Appuie sur F.",
          ],
        };
    }
  },
  devices: { touch: "Tactile", pad: "Manette", keys: "Clavier" },
  yes: "Oui",
  no: "Non",
  notes: {
    front: "Devant ou de côté",
    frontBack: "Devant ou derrière",
    none: "Il agit dès l'appui",
    holdYes: "Bloque ce qui vient derrière",
    holdNo: "Il part dès l'appui",
    breakYes: "Un objet le fait exploser",
    breakNo: "Rien ne l'arrête",
  },
};

/**
 * « Reçu surtout »: its chance at each place of a race of 8 karts, from the real
 * table of the item boxes (chanceTable), as bars scaled on its best place; the
 * places at 75 % of the best or more are the main ones (a lone one takes the next
 * at 50 % or more with it).
 */
export function receivedChart(
  id: PowerId,
  locale: HelpItemsLocale = HELP_FR
): { label: string; bars: HelpBar[] } {
  const chances = chanceTable(CHANCE_KARTS).map((row) => row[id]);
  const best = Math.max(...chances);
  const ratios = chances.map((chance) => (best > 0 ? chance / best : 0));
  const main = ratios.flatMap((ratio, i) => (ratio >= 0.75 ? [i + 1] : []));
  if (main.length === 1) {
    const next = ratios
      .map((ratio, i) => ({ ratio, place: i + 1 }))
      .filter((p) => p.place !== main[0] && p.ratio >= 0.5)
      .sort((a, b) => b.ratio - a.ratio)[0];
    if (next) {
      main.push(next.place);
      main.sort((a, b) => a - b);
    }
  }
  const bars = ratios.map((ratio, i): HelpBar => {
    const place = i + 1;
    if (main.includes(place) && ratio >= 0.75) {
      return { place, height: Math.round(BAR_MAX * ratio), level: "main" };
    }
    return ratio >= 0.25
      ? { place, height: Math.round(BAR_MAX * ratio), level: "some" }
      : { place, height: 2, level: "rare" };
  });
  return { label: locale.received(main), bars };
}

const DEVICES: Omit<HelpControl, "text" | "label">[] = [
  { device: "touch", icon: "smartphone" },
  { device: "pad", icon: "gamepad-2" },
  { device: "keys", icon: "keyboard" },
];

function itemOf(id: PowerId, locale: HelpItemsLocale): HelpItem {
  const power = POWERS[id];
  const texts = locale.texts[id];
  const notes = locale.notes;
  const kind = HELP_GENRES.find((g) => g.kind === power.kind)!;
  const genre = { ...kind, name: locale.genres[kind.kind] };
  const chart = receivedChart(id, locale);
  const controls = locale.controls(power);
  const sides = power.back ? notes.frontBack : notes.front;
  return {
    id,
    name: locale.names?.[id] ?? power.name,
    icon: power.icon,
    genre,
    uses: power.uses,
    usesLabel: locale.uses(power.uses),
    genreLabel: power.uses > 1 ? `${genre.name} · ×${power.uses}` : genre.name,
    effect: texts.effect,
    tips: texts.tips,
    target: {
      value: locale.targets[power.aim],
      note: texts.targetNote ?? (power.aim === "none" ? notes.none : sides),
      tone: "plain",
    },
    held: power.hold
      ? {
          value: locale.yes,
          note: texts.heldNote ?? notes.holdYes,
          tone: "yes",
        }
      : {
          value: locale.no,
          note: texts.heldNote ?? notes.holdNo,
          tone: "no",
        },
    breakable: power.breakable
      ? {
          value: locale.yes,
          note: texts.breakableNote ?? notes.breakYes,
          tone: "yes",
        }
      : {
          value: locale.no,
          note: texts.breakableNote ?? notes.breakNo,
          tone: "no",
        },
    received: chart.label,
    bars: chart.bars,
    controlsTitle: controls.title,
    controls: DEVICES.map((line, i) => ({
      ...line,
      label: locale.devices[line.device],
      text: controls.lines[i],
    })),
  };
}

const KIND_ORDER = HELP_GENRES.map((g) => g.kind);
const TEXT_ORDER = Object.keys(HELP_TEXTS) as PowerId[];

/** The objects' cards in a language, sorted by kind (HELP_GENRES), then as in HELP_TEXTS */
function itemsOf(locale: HelpItemsLocale): HelpItem[] {
  return TEXT_ORDER.filter((id) => id in POWERS)
    .sort(
      (a, b) =>
        KIND_ORDER.indexOf(POWERS[a].kind) -
          KIND_ORDER.indexOf(POWERS[b].kind) ||
        TEXT_ORDER.indexOf(a) - TEXT_ORDER.indexOf(b)
    )
    .map((id) => itemOf(id, locale));
}

/** The objects' cards, in French */
export const HELP_ITEMS: HelpItem[] = itemsOf(HELP_FR);
/** The objects' cards, in English */
export const HELP_ITEMS_EN: HelpItem[] = itemsOf(EN_HELP_ITEMS);

/** The objects' cards in the game's language */
export function helpItems(language: Language): HelpItem[] {
  return language === "en" ? HELP_ITEMS_EN : HELP_ITEMS;
}

/** The kinds in a language (their names) */
export function helpGenres(language: Language): HelpGenre[] {
  return language === "en"
    ? HELP_GENRES.map((g) => ({ ...g, name: EN_HELP_ITEMS.genres[g.kind] }))
    : HELP_GENRES;
}
