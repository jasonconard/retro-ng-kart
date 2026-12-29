import type { Language } from "../services/settings.service";
import { EN_HELP_TIPS } from "./help-tips-en";

/*
 * The help screen's game tips (Options → Aide → Astuces de jeu). A new tip: add an
 * entry to HELP_TIPS (its place in the list is its place on screen); `isNew` puts
 * the « NOUVEAU » badge on it until the next update removes it.
 */

export type HelpTipLevel = "beginner" | "advanced";

export const HELP_TIP_LEVELS: Record<HelpTipLevel, string> = {
  beginner: "Débutant",
  advanced: "Avancé",
};

/** A colour of a legend: « Vert · Turbo ! » */
export interface HelpLegendEntry {
  name: string;
  text: string;
  /** CSS colour of its swatch */
  color: string;
}

export interface HelpTip {
  id: string;
  title: string;
  /** The list's line under the title */
  summary: string;
  /** Lucide icon of its badge */
  icon: string;
  level: HelpTipLevel;
  /** « NOUVEAU » badge */
  isNew?: boolean;
  /** « Comment faire », in order (the last one: the goal, in gold) */
  steps: string[];
  /** A legend box (the start gauge's 4 zones) */
  legend?: { title: string; icon: string; entries: HelpLegendEntry[] };
  /** « Astuce(s) » */
  tips: string[];
  /** The picture on the left: an image under assets/, and what to see in it */
  illustration?: {
    image: string;
    caption: string;
    /** A live overlay drawn on it: the start gauge at the countdown's « 2 » */
    overlay?: "start-gauge";
  };
}

export const HELP_TIPS: HelpTip[] = [
  {
    id: "drift",
    title: "Dérapage et mini-turbo",
    summary:
      "Tiens le saut dans un virage : les flammes passent du bleu à l'orange. Lâche pour le turbo.",
    icon: "flame",
    level: "beginner",
    steps: [
      "Dans un virage, tourne et maintiens le saut : le kart dérape.",
      "Garde le dérapage : les flammes des roues passent du bleu à l'orange.",
      "Lâche le saut à la sortie du virage : mini-turbo !",
    ],
    tips: [
      "Les flammes orange donnent un turbo plus long que les bleues.",
      "Contre-braque un peu pendant le dérapage pour serrer la corde.",
    ],
  },
  {
    id: "start-boost",
    title: "Départ turbo",
    summary: "Pendant le décompte, garde le curseur de la jauge dans le vert.",
    icon: "gauge",
    level: "beginner",
    isNew: true,
    steps: [
      "Pendant le décompte, maintiens l'accélération : le curseur avance, de plus en plus vite.",
      "Lâche pour le faire reculer, réappuie pour le relancer.",
      "Au « GO », s'il est dans le vert : départ turbo !",
    ],
    legend: {
      title: "Les 4 zones",
      icon: "gauge",
      entries: [
        { name: "Gris", text: "Départ normal", color: "#5f7f9c" },
        { name: "Jaune", text: "Petit boost", color: "#ffc83d" },
        { name: "Vert", text: "Turbo !", color: "#4be38b" },
        { name: "Rouge", text: "Calage 1 s", color: "#ff4f5e" },
      ],
    },
    tips: [
      "De petits appuis font avancer le curseur doucement : parfait pour viser le vert.",
      "Trop tard dans le rouge ? Lâche vite, il redescend tout seul.",
    ],
    illustration: {
      image: "assets/img/help/start-boost.jpg",
      caption: "Ici, le curseur est dans le jaune : petit boost",
      overlay: "start-gauge",
    },
  },
  {
    id: "fire-hopping",
    title: "Fire-hopping",
    summary:
      "Fais de petits sauts pendant un mini-turbo : il dure plus longtemps.",
    icon: "zap",
    level: "advanced",
    steps: [
      "Lance un mini-turbo à la sortie d'un dérapage.",
      "Pendant le turbo, tape le saut en petits coups réguliers.",
      "Chaque petit saut garde les flammes : le turbo dure plus longtemps.",
    ],
    tips: [
      "Des sauts courts : un saut tenu relance un dérapage.",
      "Utile surtout dans les longues lignes droites.",
    ],
  },
  {
    id: "slipstream",
    title: "Aspiration",
    summary:
      "Roule juste derrière un kart : tu vas un peu plus vite, et quand la jauge est pleine, tu prends un boost.",
    icon: "wind",
    level: "advanced",
    steps: [
      "Place-toi juste derrière un kart, dans sa trajectoire.",
      "Reste collé : des traits d'air apparaissent, la jauge se remplit et tu accélères.",
      "Jauge pleine : tu prends un boost, déboîte pour le doubler.",
    ],
    tips: [
      "Déboîte au dernier moment, sinon tu reprends son air dans le nez.",
      "Attention aux objets qu'il lâche derrière lui.",
    ],
  },
  {
    id: "dive",
    title: "Monter et piquer sous l'eau",
    summary:
      "Sous l'eau, tiens le saut pour monter, et la touche de plongée (C, LB ou PIQUER) pour filer vers le fond.",
    icon: "waves",
    level: "beginner",
    isNew: true,
    steps: [
      "Tiens le saut : le kart monte vers la surface.",
      "Tiens C au clavier, LB à la manette ou le bouton PIQUER : il plonge, le nez en bas.",
      "Lâche tout : il se redresse et redescend doucement.",
    ],
    tips: [
      "Les deux touches ensemble : tu gardes ta hauteur.",
      "La jauge montre ta profondeur ; en course, le trait doré est la hauteur de la route.",
    ],
  },
];

/** The tips' levels in English */
export const HELP_TIP_LEVELS_EN: Record<HelpTipLevel, string> = {
  beginner: "Beginner",
  advanced: "Advanced",
};

/** The tips in English: each French tip with its English texts (help-tips-en.ts) */
export const HELP_TIPS_EN: HelpTip[] = HELP_TIPS.map((tip) => {
  const en = EN_HELP_TIPS[tip.id];
  return {
    ...tip,
    title: en?.title ?? tip.title,
    summary: en?.summary ?? tip.summary,
    steps: en?.steps ?? tip.steps,
    tips: en?.tips ?? tip.tips,
    legend:
      tip.legend && en?.legend
        ? {
            ...tip.legend,
            title: en.legend.title,
            entries: tip.legend.entries.map((entry, i) => ({
              ...entry,
              ...en.legend!.entries[i],
            })),
          }
        : tip.legend,
    illustration:
      tip.illustration && en?.caption
        ? { ...tip.illustration, caption: en.caption }
        : tip.illustration,
  };
});

/** The tips in the game's language */
export function helpTips(language: Language): HelpTip[] {
  return language === "en" ? HELP_TIPS_EN : HELP_TIPS;
}

/** The tips' levels in the game's language */
export function helpTipLevels(
  language: Language
): Record<HelpTipLevel, string> {
  return language === "en" ? HELP_TIP_LEVELS_EN : HELP_TIP_LEVELS;
}
