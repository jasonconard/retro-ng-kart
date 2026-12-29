import { SectionId, SettingRow } from "./settings-rows";

/*
 * The settings' lines in English (names, subtitles, choices, groups, sections): read by
 * the Paramètres page and the island's pause when the game is in English.
 */

/** The settings' lines in English: their name */
export const EN_ROWS: Partial<Record<SettingRow["key"], string>> = {
  language: "Language",
  details: "Detailed settings",
  fullscreen: "Full screen",
  masterVolume: "Master volume",
  musicVolume: "Music",
  musicStyle: "Music style",
  effectsVolume: "Sound effects",
  ambienceVolume: "Ambience",
  muted: "Mute",
  quality: "Render quality",
  renderer: "Renderer",
  antialias: "Antialiasing",
  maxSharpness: "Max sharpness",
  adaptiveResolution: "Adaptive resolution",
  maxFps: "Max frame rate",
  renderProfile: "Performance profile",
  hubProfile: "Island details",
  viewDistance: "View distance",
  farModels: "Simplified models",
  retroPixels: "Retro pixels",
  fpsDisplay: "FPS display",
  showMinimap: "Minimap",
  minimapTurn: "Minimap orientation",
  showSpeedometer: "Speedometer",
  pilotLabels: "Pilot names",
  routeArrows: "Ground arrows",
  cameraShake: "Camera shake",
  motionBlur: "Motion blur",
  heatHaze: "Heat haze",
  drawStyle: "Drawn style",
  drawOutlines: "Drawn style outlines",
  groundShadows: "Ground shadows",
  menuMotion: "Menu animations",
  speedEffect: "Speed effect",
  speedLines: "Speed lines",
  weather: "Weather",
  rainImpacts: "Rain impacts",
  stickSide: "Stick side",
  autoAccelerate: "Auto accelerate",
  buttonSize: "Buttons",
  stickSensitivity: "Sensitivity",
  gamepadRumble: "Gamepad rumble",
  gamepadSwapAB: "Swap A and B",
};
/** Their choices in English (by their French label) */
export const EN_CHOICES: Record<string, string> = {
  Discrète: "Quiet",
  Tous: "All",
  "Loin seulement": "Far only",
  Basse: "Low",
  Normale: "Normal",
  Haute: "High",
  Aucun: "None",
  "+ Qualité": "+ Quality",
  "WebGL 2 (secours)": "WebGL 2 (fallback)",
  Mobile: "Phone",
  Tablette: "Tablet",
  Légère: "Light",
  Coupée: "Off",
  Économie: "Saver",
  Équilibré: "Balanced",
  Qualité: "Quality",
  Personnalisé: "Custom",
  Profil: "Profile",
  Courte: "Short",
  Moyenne: "Medium",
  Longue: "Long",
  Maximale: "Max",
  Tôt: "Early",
  Loin: "Far",
  "À gauche": "Left",
  "À droite": "Right",
  Petits: "Small",
  Moyens: "Medium",
  Grands: "Large",
  "Nord en haut": "North up",
  "Tourne avec le kart": "Turns with the kart",
  Contact: "Contact",
  Soleil: "Sun",
  Oui: "On",
  Non: "Off",
  Illimité: "Unlimited",
  Écran: "Screen",
  "45 i/s": "45 fps",
  "30 i/s": "30 fps",
  "+ Perf.": "+ Perf.",
};

/** Their subtitles in English */
export const EN_SUBS: Partial<Record<SettingRow["key"], string>> = {
  masterVolume: "The whole game",
  musicVolume: "Menus and tracks",
  musicStyle: "On the island",
  effectsVolume: "Engine, drifts, items",
  ambienceVolume: "Nature, weather, animals",
  language: "The game's texts and menus",
  renderProfile:
    "Sets all the picture settings at once · Auto: depending on the device",
  details: "Changing one switches the profile to Custom",
  hubProfile:
    "Grass, crops, waves, lights, starting resolution (the island reloads)",
  viewDistance:
    "How far the island, its scenery and its landmarks are drawn (the island reloads)",
  farModels:
    "At what distance the scenery switches to its lighter version; early: simpler drivers too (the island reloads)",
  quality: "Low: smoother on phones and old computers",
  antialias: "Smoothed edges (the island reloads when changed)",
  maxSharpness:
    "Screen: sharper when the device has headroom (a stutter at each step)",
  adaptiveResolution:
    "Lowers the sharpness when the game slows down · 45 or 30: only below that frame rate",
  maxFps:
    "Auto: 60 on phones and tablets, no limit elsewhere (nor in the Android app)",
  weather: "Retro City's rain is costly on mobile",
  rainImpacts:
    "Drops splashing on the ground and the water on the island · Profile: off on phones",
  retroPixels: "The 3D in low resolution, scaled up, like on the N64",
  speedEffect: "The view widens and pulls back during a boost",
  speedLines: "Lines on the screen's edges during a boost",
  renderer: "Races, garage and island (the island reloads when changed)",
  fpsDisplay: "Counter at the top right",
  fullscreen: "The game fills the whole screen",
  showMinimap: "The track, or the whole arena, and the karts",
  minimapTurn: "On the island: north up, or the map turning with the kart",
  showSpeedometer: "Bottom right, on the island and in races",
  pilotLabels: "Avatar and name above the karts, in races and arenas",
  routeArrows: "The way painted on the ground during a challenge with a course",
  cameraShake: "Volcano, meteorites, nearby explosions, strong boosts",
  motionBlur: "The screen's edges blurred during a boost (Ultra profile)",
  heatHaze: "The picture ripples above the lava (Quality and Ultra profiles)",
  drawStyle:
    "Flat colours, coloured shadows, outlines · Off: the classic style",
  drawOutlines:
    "Dark lines around the shapes · Profile: off on phones and tablets",
  groundShadows:
    "Trees, rocks, buildings · Contact: a patch underneath · Sun: stretched with the time of day · Profile: off on phones and tablets",
  menuMotion: "Sliding tabs, cascading lists, moving stats",
  stickSide: "For left-handers",
  autoAccelerate:
    "The kart drives on by itself; otherwise, while holding the stick",
  buttonSize: "Their size on screen",
  stickSensitivity: "Of the stick",
  gamepadRumble: "Hits, items, boosts (if the browser allows it)",
  gamepadSwapAB: "If confirm and back are the wrong way round on your gamepad",
};

/** The groups' titles in English */
export const EN_GROUPS: Record<string, string> = {
  Langue: "Language",
  Image: "Picture",
  Confort: "Comfort",
  Manette: "Gamepad",
};

/** The sections in English: their name, their subtitle */
export const EN_SECTIONS: Record<SectionId, { name: string; sub: string }> = {
  sound: { name: "Sound", sub: "Volumes, music, effects" },
  display: { name: "Display", sub: "Picture, comfort" },
  controls: { name: "Controls", sub: "Keyboard, touch, gamepad" },
  data: { name: "Data", sub: "Progress, save" },
};

/** The keyboard's and the pad's actions in English (by their French name), the keys too */
export const EN_KEY_ACTIONS: Record<string, string> = {
  Avancer: "Drive",
  Accélérer: "Accelerate",
  "Freiner, reculer": "Brake, reverse",
  Tourner: "Steer",
  "Sauter, déraper": "Hop, drift",
  "Utiliser l'objet": "Use the item",
  "Poser derrière": "Drop behind",
  "Figure, en l'air": "Trick, in the air",
  "Figure, en l'air : un rond du stick": "Trick, in the air: circle the stick",
  "Regarder derrière": "Look behind",
  "Rapetisser (une fois gagné)": "Shrink (once won)",
  "Sous l'eau : monter": "Underwater: rise",
  "Sous l'eau : piquer vers le fond": "Underwater: dive to the bottom",
  "Sous l'eau : utiliser l'objet": "Underwater: use the item",
  "Pause (course)": "Pause (race)",
  "Pause, retour": "Pause, back",
  Pause: "Pause",
  "Carte de l'île": "Island map",
  "Menus : choisir, valider, retour": "Menus: choose, confirm, back",
  Espace: "Space",
  Échap: "Esc",
};
