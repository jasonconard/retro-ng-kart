/**
 * How each driver's 3D vehicle looks: its size (gabarit) and its livery's colours
 * (base, wide stripe, thin stripe), from the configurator (design/vehicles/models.js).
 */

export type Gabarit = "leger" | "moyen" | "lourd";

export const GABARIT_SCALE: Record<Gabarit, number> = {
  leger: 0.88,
  moyen: 1,
  lourd: 1.14,
};

export const GABARIT_LABEL: Record<Gabarit, string> = {
  leger: "Léger",
  moyen: "Moyen",
  lourd: "Lourd",
};

export interface PilotLook {
  gabarit: Gabarit;
  /** The pilot's own colour (accents, accessories) */
  color: string;
  /** The vehicle's livery: base, wide stripe, thin stripe */
  livery: [string, string, string];
}

/** La livrée légendaire (tous les animaux rares rencontrés) : nuit, azur, or */
export const LEGEND_LIVERY: [string, string, string] = [
  "#16264a",
  "#7fe3ff",
  "#ffd34d",
];

export const PILOT_LOOKS: Record<string, PilotLook> = {
  tooney: {
    gabarit: "leger",
    color: "#F07AA8",
    livery: ["#f5862a", "#fff6e6", "#3faa3a"],
  },
  "nonna-nitro": {
    gabarit: "leger",
    color: "#8040C0",
    livery: ["#7a3cb0", "#f2c8e0", "#f6f0e4"],
  },
  "ninja-drift": {
    gabarit: "leger",
    color: "#303050",
    livery: ["#1e2236", "#d42a2a", "#c9d1da"],
  },
  "turbo-tina": {
    gabarit: "leger",
    color: "#E02020",
    livery: ["#d42424", "#fff6ec", "#1f2a44"],
  },
  "dark-bald": {
    gabarit: "moyen",
    color: "#6A0A1E",
    livery: ["#1a1a20", "#8a0f22", "#ff3030"],
  },
  "hat-trick": {
    gabarit: "moyen",
    color: "#C8A020",
    livery: ["#3a2050", "#d8b030", "#f0e6d0"],
  },
  "luna-star": {
    gabarit: "moyen",
    color: "#20C0C0",
    livery: ["#f4f4f0", "#f08a24", "#20b0b0"],
  },
  "punk-fox": {
    gabarit: "moyen",
    color: "#FF8000",
    livery: ["#1e1c24", "#ff8000", "#b04cff"],
  },
  loki: {
    gabarit: "lourd",
    color: "#8A5A2B",
    livery: ["#6e4420", "#efe6cf", "#c8302a"],
  },
  "captain-bolt": {
    gabarit: "lourd",
    color: "#2080E0",
    livery: ["#2070d0", "#f6c62a", "#c9d1da"],
  },
  "rex-rumble": {
    gabarit: "lourd",
    color: "#40B020",
    livery: ["#f07a1a", "#4aa830", "#fff6ec"],
  },
  "chef-pepper": {
    gabarit: "lourd",
    color: "#E06020",
    livery: ["#f2f0ea", "#e06020", "#1e1c24"],
  },
  // (à gagner : race/pilot-locks.ts)
  "capitaine-fantome": {
    gabarit: "lourd",
    color: "#1F8A74",
    livery: ["#1f5468", "#f2e6c8", "#a3283a"],
  },
  "dj-neon": {
    gabarit: "moyen",
    color: "#5B3FB8",
    livery: ["#2c2a52", "#ff5fb4", "#4be9ff"],
  },
};

/** The look of a driver (a medium grey kart for an unknown one) */
export function pilotLook(id: string): PilotLook {
  return (
    PILOT_LOOKS[id] ?? {
      gabarit: "moyen",
      color: "#d04050",
      livery: ["#d04050", "#fff6e6", "#1f2a44"],
    }
  );
}

/** The portrait of a driver: a bust of its 3D model (256 px, tenues/vues.py --bustes) */
export function portraitUrl(id: string): string {
  return `assets/img/portraits/${id}.webp`;
}

/**
 * Les pilotes qui ont aussi un modèle économique (assets/models/<id>-eco.glb, et <id>-tenue-eco.glb ; moitié moins
 * de triangles : design/vehicles/blender/build_pilots.py), pour les petits appareils
 */
export const LIGHT_PILOTS: ReadonlySet<string> = new Set([
  "capitaine-fantome",
  "captain-bolt",
  "chef-pepper",
  "dark-bald",
  "dj-neon",
  "hat-trick",
  "loki",
  "luna-star",
  "ninja-drift",
  "nonna-nitro",
  "punk-fox",
  "rex-rumble",
  "tooney",
  "turbo-tina",
]);

/**
 * Les véhicules et les roues qui ont leurs modèles légers (<id>-eco.glb, <id>-mini.glb :
 * design/vehicles/blender/build_light_vehicles.py)
 */
export const LIGHT_PARTS: ReadonlySet<string> = new Set([
  "carotte",
  "carpe",
  "drakkar",
  "fusee",
  "kaminari",
  "kart",
  "monoplace",
  "moto-neon",
  "nuage",
  "rover",
  "tracteur",
  "traineau",
  "tsubame",
  "wheel-classique",
  "wheel-flancs-blancs",
  "wheel-pleine",
  "wheel-rayons",
  "wheel-slick",
  "wheel-tout-terrain",
]);
