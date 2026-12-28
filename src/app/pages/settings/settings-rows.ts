import { Settings } from "../../shared/services/settings.service";
import type { PadGlyph } from "../../shared/pad-key/pad-key.component";

/*
 * The settings' lines (sections, rows, keys): shared by the Paramètres page and the
 * island's pause menu (the same settings, the same storage).
 */

export type SectionId = "sound" | "display" | "controls" | "data";

interface Section {
  id: SectionId;
  name: string;
  icon: string;
  sub: string;
}

/** A setting's line: what it changes, how */
export interface SettingRow {
  /** A setting, the page's full screen, or the detailed settings' button (details) */
  key: keyof Settings | "fullscreen" | "details";
  kind: "volume" | "toggle" | "choice" | "level" | "expand";
  icon: string;
  name: string;
  sub?: string;
  /** Choices: their values and labels */
  options?: { value: string; label: string }[];
  /** The main one (the master volume): highlighted */
  main?: boolean;
  /** Group's title above it */
  group?: string;
  /** One of the detailed rendering settings: shown under « Personnaliser » */
  detail?: boolean;
}

export const SECTIONS: Section[] = [
  {
    id: "sound",
    name: "Son",
    icon: "volume-2",
    sub: "Volumes, musique, effets",
  },
  {
    id: "display",
    name: "Affichage",
    icon: "monitor",
    sub: "Image, confort",
  },
  {
    id: "controls",
    name: "Commandes",
    icon: "gamepad-2",
    sub: "Clavier, tactile, manette",
  },
  {
    id: "data",
    name: "Données",
    icon: "database",
    sub: "Progression, sauvegarde",
  },
];

/** The lines of each section (the data section has its own panel) */
export const ROWS: Record<SectionId, SettingRow[]> = {
  sound: [
    {
      key: "masterVolume",
      kind: "volume",
      icon: "volume-2",
      name: "Volume général",
      sub: "Tout le jeu",
      main: true,
    },
    {
      key: "musicVolume",
      kind: "volume",
      icon: "music",
      name: "Musique",
      sub: "Menus et circuits",
    },
    {
      key: "musicStyle",
      kind: "choice",
      icon: "music",
      name: "Style de la musique",
      sub: "Sur l'île",
      options: [
        { value: "jazz", label: "Jazz" },
        { value: "discrete", label: "Discrète" },
      ],
    },
    {
      key: "effectsVolume",
      kind: "volume",
      icon: "zap",
      name: "Effets sonores",
      sub: "Moteur, dérapages, objets",
    },
    {
      key: "ambienceVolume",
      kind: "volume",
      icon: "wind",
      name: "Ambiance",
      sub: "Nature, météo, animaux",
    },
    { key: "muted", kind: "toggle", icon: "volume-x", name: "Couper le son" },
  ],
  display: [
    {
      key: "language",
      kind: "choice",
      icon: "languages",
      name: "Langue · Language",
      sub: "Textes et menus du jeu",
      group: "Langue",
      options: [
        { value: "fr", label: "Français" },
        { value: "en", label: "English" },
      ],
    },
    {
      key: "renderProfile",
      kind: "choice",
      icon: "rocket",
      name: "Profil de performance",
      sub: "Règle d'un coup tous les réglages de l'image · Auto : selon l'appareil",
      group: "Image",
      options: [
        { value: "auto", label: "Auto" },
        { value: "eco", label: "Économie" },
        { value: "balanced", label: "Équilibré" },
        { value: "quality", label: "Qualité" },
        { value: "ultra", label: "Ultra" },
        { value: "custom", label: "Personnalisé" },
      ],
    },
    {
      key: "details",
      kind: "expand",
      icon: "settings",
      name: "Réglages détaillés",
      sub: "En changer un passe le profil en Personnalisé",
    },
    {
      key: "hubProfile",
      kind: "choice",
      icon: "smartphone",
      name: "Détails de l'île",
      sub: "Herbe, cultures, vagues, lumières, résolution de départ (l'île se recharge)",
      options: [
        { value: "auto", label: "Auto" },
        { value: "phone", label: "Mobile" },
        { value: "tablet", label: "Tablette" },
        { value: "desktop", label: "PC" },
        { value: "ultra", label: "Ultra" },
      ],
      detail: true,
    },
    {
      key: "viewDistance",
      kind: "choice",
      icon: "mountain",
      name: "Distance d'affichage",
      sub: "Jusqu'où l'île, ses décors et ses monuments sont dessinés (l'île se recharge)",
      options: [
        { value: "profile", label: "Profil" },
        { value: "short", label: "Courte" },
        { value: "medium", label: "Moyenne" },
        { value: "long", label: "Longue" },
        { value: "max", label: "Maximale" },
      ],
      detail: true,
    },
    {
      key: "farModels",
      kind: "choice",
      icon: "package",
      name: "Modèles simplifiés",
      sub: "À quelle distance les décors passent en version allégée ; tôt : pilotes simplifiés aussi (l'île se recharge)",
      options: [
        { value: "profile", label: "Profil" },
        { value: "near", label: "Tôt" },
        { value: "normal", label: "Normale" },
        { value: "far", label: "Loin" },
      ],
      detail: true,
    },
    {
      key: "quality",
      kind: "choice",
      icon: "gauge",
      name: "Qualité du rendu",
      sub: "Basse : plus fluide sur les téléphones et les vieux PC",
      options: [
        { value: "low", label: "Basse" },
        { value: "normal", label: "Normale" },
        { value: "high", label: "Haute" },
      ],
      detail: true,
    },
    {
      key: "antialias",
      kind: "toggle",
      icon: "sparkles",
      name: "Anticrénelage",
      sub: "Bords lissés (l'île se recharge au changement)",
      detail: true,
    },
    {
      key: "maxSharpness",
      kind: "choice",
      icon: "monitor",
      name: "Netteté maximale",
      sub: "Écran : plus net quand l'appareil a de la marge (saccade à chaque palier)",
      options: [
        { value: "profile", label: "Profil" },
        { value: "screen", label: "Écran" },
      ],
      detail: true,
    },
    {
      key: "adaptiveResolution",
      kind: "choice",
      icon: "gauge",
      name: "Résolution adaptative",
      sub: "Baisse la netteté quand le jeu ralentit · 45 ou 30 : seulement sous ces images par seconde",
      options: [
        { value: "on", label: "Oui" },
        { value: "45", label: "45 i/s" },
        { value: "30", label: "30 i/s" },
        { value: "off", label: "Non" },
      ],
      detail: true,
    },
    {
      key: "maxFps",
      kind: "choice",
      icon: "activity",
      name: "Images par seconde max",
      sub: "Auto : 60 sur téléphone et tablette, sans limite ailleurs (ni dans l'app Android)",
      options: [
        { value: "auto", label: "Auto" },
        { value: "30", label: "30" },
        { value: "60", label: "60" },
        { value: "120", label: "120" },
        { value: "max", label: "Illimité" },
      ],
      detail: true,
    },
    {
      key: "weather",
      kind: "choice",
      icon: "cloud-rain",
      name: "Météo",
      sub: "La pluie de Retro City coûte cher sur mobile",
      options: [
        { value: "normal", label: "Normale" },
        { value: "light", label: "Légère" },
        { value: "off", label: "Coupée" },
      ],
      detail: true,
    },
    {
      key: "rainImpacts",
      kind: "choice",
      icon: "droplets",
      name: "Impacts de pluie",
      sub: "Les gouttes qui éclaboussent le sol et l'eau sur l'île · Profil : coupés sur téléphone",
      options: [
        { value: "profile", label: "Profil" },
        { value: "on", label: "Oui" },
        { value: "off", label: "Non" },
      ],
      detail: true,
    },
    {
      key: "retroPixels",
      kind: "toggle",
      icon: "grid-2x2",
      name: "Pixels rétro",
      sub: "La 3D en basse résolution, agrandie, comme sur N64",
      detail: true,
    },
    {
      key: "speedEffect",
      kind: "toggle",
      icon: "wind",
      name: "Effet de vitesse",
      sub: "La vue s'élargit et recule pendant un turbo",
      detail: true,
    },
    {
      key: "speedLines",
      kind: "toggle",
      icon: "zap",
      name: "Traits de vitesse",
      sub: "Traits sur les bords de l'écran pendant un turbo",
      detail: true,
    },
    {
      key: "renderer",
      kind: "choice",
      icon: "cpu",
      name: "Moteur de rendu",
      sub: "Courses, garage et île (l'île se recharge au changement)",
      options: [
        { value: "auto", label: "Auto" },
        { value: "webgl2", label: "WebGL 2 (secours)" },
        { value: "webgpu", label: "WebGPU" },
      ],
    },
    {
      key: "fpsDisplay",
      kind: "choice",
      icon: "activity",
      name: "Affichage des FPS",
      sub: "Compteur en haut à droite",
      options: [
        { value: "none", label: "Aucun" },
        { value: "fps", label: "FPS" },
        { value: "quality", label: "+ Qualité" },
        { value: "perf", label: "+ Perf." },
      ],
    },
    {
      key: "fullscreen",
      kind: "toggle",
      icon: "maximize",
      name: "Plein écran",
      sub: "Le jeu occupe tout l'écran",
    },
    {
      key: "showMinimap",
      kind: "toggle",
      icon: "map",
      name: "Mini-map",
      sub: "Le tracé, ou toute l'arène, et les karts",
      group: "Confort",
    },
    {
      key: "minimapTurn",
      kind: "choice",
      icon: "compass",
      name: "Orientation de la mini-map",
      sub: "Sur l'île : le nord en haut, ou la carte qui tourne avec le kart",
      options: [
        { value: "north", label: "Nord en haut" },
        { value: "kart", label: "Tourne avec le kart" },
      ],
    },
    {
      key: "showSpeedometer",
      kind: "toggle",
      icon: "gauge",
      name: "Compteur de vitesse",
      sub: "En bas à droite, sur l'île et en course",
    },
    {
      key: "pilotLabels",
      kind: "choice",
      icon: "users",
      name: "Noms des pilotes",
      sub: "Avatar et nom au-dessus des karts, en course et en arène",
      options: [
        { value: "all", label: "Tous" },
        { value: "far", label: "Loin seulement" },
        { value: "none", label: "Aucun" },
      ],
    },
    {
      key: "routeArrows",
      kind: "toggle",
      icon: "navigation",
      name: "Flèches au sol",
      sub: "Le chemin peint sur la route pendant un défi d'itinéraire",
    },
    {
      key: "cameraShake",
      kind: "toggle",
      icon: "vibrate",
      name: "Tremblements de caméra",
      sub: "Volcan, météorites, explosions proches, turbos forts",
    },
    {
      key: "motionBlur",
      kind: "toggle",
      icon: "rocket",
      name: "Flou de vitesse",
      sub: "Les bords de l'écran floutés pendant un turbo (profil Ultra)",
    },
    {
      key: "heatHaze",
      kind: "toggle",
      icon: "flame",
      name: "Flou de chaleur",
      sub: "L'image ondule au-dessus de la lave (profils Qualité et Ultra)",
    },
    {
      key: "drawStyle",
      kind: "toggle",
      icon: "palette",
      name: "Style dessiné",
      sub: "Aplats, ombres colorées, contours · Coupé : le style classique",
    },
    {
      key: "drawOutlines",
      kind: "choice",
      icon: "brush",
      name: "Contours du style dessiné",
      sub: "Traits sombres autour des formes · Profil : coupés sur téléphone et tablette",
      options: [
        { value: "profile", label: "Profil" },
        { value: "on", label: "Oui" },
        { value: "off", label: "Non" },
      ],
    },
    {
      key: "groundShadows",
      kind: "choice",
      icon: "sun",
      name: "Ombres au sol",
      sub: "Arbres, rochers, bâtiments · Contact : une tache dessous · Soleil : allongées selon l'heure · Profil : coupées sur téléphone et tablette",
      options: [
        { value: "profile", label: "Profil" },
        { value: "off", label: "Non" },
        { value: "contact", label: "Contact" },
        { value: "sun", label: "Soleil" },
      ],
    },
    {
      key: "menuMotion",
      kind: "toggle",
      icon: "move",
      name: "Animations du menu",
      sub: "Onglets qui glissent, listes en cascade, stats qui bougent",
    },
  ],
  controls: [
    {
      key: "stickSide",
      kind: "choice",
      icon: "joystick",
      name: "Côté du stick",
      sub: "Pour les gauchers",
      options: [
        { value: "left", label: "À gauche" },
        { value: "right", label: "À droite" },
      ],
    },
    {
      key: "autoAccelerate",
      kind: "toggle",
      icon: "gauge",
      name: "Accélération automatique",
      sub: "Le kart avance tout seul ; sinon, en tenant le stick",
    },
    {
      key: "buttonSize",
      kind: "choice",
      icon: "circle-dot",
      name: "Boutons",
      sub: "Leur taille à l'écran",
      options: [
        { value: "small", label: "Petits" },
        { value: "medium", label: "Moyens" },
        { value: "large", label: "Grands" },
      ],
    },
    {
      key: "stickSensitivity",
      kind: "level",
      icon: "move",
      name: "Sensibilité",
      sub: "Du stick",
    },
    {
      key: "gamepadRumble",
      kind: "toggle",
      icon: "vibrate",
      name: "Vibrations de la manette",
      sub: "Chocs, objets, turbos (si le navigateur le permet)",
      group: "Manette",
    },
    {
      key: "gamepadSwapAB",
      kind: "toggle",
      icon: "shuffle",
      name: "Inverser A et B",
      sub: "Si valider et retour sont à l'envers sur ta manette",
    },
  ],
  data: [],
};

/** The keyboard's keys (the controls section) */
export const KEY_MAP: { action: string; keys: string[] }[] = [
  { action: "Avancer", keys: ["↑", "Z"] },
  { action: "Freiner, reculer", keys: ["↓", "S"] },
  { action: "Tourner", keys: ["←", "→", "Q", "D"] },
  { action: "Sauter, déraper", keys: ["Espace"] },
  { action: "Utiliser l'objet", keys: ["F"] },
  { action: "Poser derrière", keys: ["↓", "+", "F"] },
  { action: "Figure, en l'air", keys: ["X"] },
  { action: "Regarder derrière", keys: ["R"] },
  { action: "Rapetisser (une fois gagné)", keys: ["E"] },
  { action: "Sous l'eau : monter", keys: ["Espace"] },
  { action: "Sous l'eau : piquer vers le fond", keys: ["C"] },
  { action: "Pause (course)", keys: ["P"] },
  { action: "Pause, retour", keys: ["Échap"] },
];

/** A game pad's buttons (standard mapping: Xbox, MFi, Gamesir…) */
export const PAD_MAP: { action: string; buttons: PadGlyph[] }[] = [
  { action: "Accélérer", buttons: ["RT", "A"] },
  { action: "Freiner, reculer", buttons: ["LT", "B"] },
  { action: "Tourner", buttons: ["L", "cross"] },
  { action: "Sauter, déraper", buttons: ["RB"] },
  { action: "Utiliser l'objet", buttons: ["LB", "X"] },
  { action: "Figure, en l'air : un rond du stick", buttons: ["L"] },
  { action: "Regarder derrière", buttons: ["Y"] },
  { action: "Rapetisser (une fois gagné)", buttons: ["X"] },
  { action: "Sous l'eau : monter", buttons: ["RB"] },
  { action: "Sous l'eau : piquer vers le fond", buttons: ["LB"] },
  { action: "Sous l'eau : utiliser l'objet", buttons: ["X"] },
  { action: "Pause", buttons: ["Start"] },
  { action: "Carte de l'île", buttons: ["Select"] },
  { action: "Menus : choisir, valider, retour", buttons: ["cross", "A", "B"] },
];
