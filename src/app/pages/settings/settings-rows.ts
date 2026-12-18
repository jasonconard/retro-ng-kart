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
  key: keyof Settings | "fullscreen";
  kind: "volume" | "toggle" | "choice" | "level";
  icon: string;
  name: string;
  sub?: string;
  /** Choices: their values and labels */
  options?: { value: string; label: string }[];
  /** The main one (the master volume): highlighted */
  main?: boolean;
  /** Group's title above it */
  group?: string;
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
      key: "effectsVolume",
      kind: "volume",
      icon: "zap",
      name: "Effets sonores",
      sub: "Moteur, dérapages, objets",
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
      group: "Image",
    },
    {
      key: "fullscreen",
      kind: "toggle",
      icon: "maximize",
      name: "Plein écran",
      sub: "Le jeu occupe tout l'écran",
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
      key: "antialias",
      kind: "toggle",
      icon: "sparkles",
      name: "Anticrénelage",
      sub: "Bords lissés (l'île se recharge au changement)",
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
    },
    {
      key: "maxFps",
      kind: "choice",
      icon: "activity",
      name: "Images par seconde max",
      sub: "Auto : 60 sur téléphone et tablette, sans limite ailleurs",
      options: [
        { value: "auto", label: "Auto" },
        { value: "30", label: "30" },
        { value: "60", label: "60" },
        { value: "120", label: "120" },
        { value: "max", label: "Illimité" },
      ],
    },
    {
      key: "hubProfile",
      kind: "choice",
      icon: "mountain",
      name: "Profil de l'île",
      sub: "Distance de vue, détails, résolution du mode Île",
      options: [
        { value: "auto", label: "Auto" },
        { value: "phone", label: "Mobile" },
        { value: "tablet", label: "Tablette" },
        { value: "desktop", label: "PC" },
        { value: "ultra", label: "Ultra" },
      ],
    },
    {
      key: "retroPixels",
      kind: "toggle",
      icon: "grid-2x2",
      name: "Pixels rétro",
      sub: "La 3D en basse résolution, agrandie, comme sur N64",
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
      key: "cameraShake",
      kind: "toggle",
      icon: "vibrate",
      name: "Tremblements de caméra",
      sub: "Volcan, météorites, explosions proches, turbos forts",
    },
    {
      key: "speedEffect",
      kind: "toggle",
      icon: "wind",
      name: "Effet de vitesse",
      sub: "La vue s'élargit et recule pendant un turbo",
    },
    {
      key: "speedLines",
      kind: "toggle",
      icon: "zap",
      name: "Traits de vitesse",
      sub: "Traits sur les bords de l'écran pendant un turbo",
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
  { action: "Regarder derrière", keys: ["R"] },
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
  { action: "Regarder derrière", buttons: ["Y"] },
  { action: "Pause", buttons: ["Start"] },
  { action: "Carte de l'île", buttons: ["Select"] },
  { action: "Menus : choisir, valider, retour", buttons: ["cross", "A", "B"] },
];
