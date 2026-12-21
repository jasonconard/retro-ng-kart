import {
  HubProfileId,
  hubProfile,
  withDistances,
} from "../../engine/hub/hub-profile";
import { outlinesSetting } from "../../engine/render/outline";
import type { Settings } from "../../shared/services/settings.service";

/*
 * Les options d'affichage de /debug/models : elles partent des réglages actifs du
 * joueur (style dessiné, ses contours, le profil de l'île) et se basculent sur la page
 * sans être enregistrées (un bouton les écrit dans les réglages, au besoin) ; plus ce
 * qui sert à juger un modèle (heure, biome, modèle lointain, variante, fil de fer).
 */

export type GroundChoice = "neutral" | "biome" | "none";

export interface DisplayOptions {
  /** Le style dessiné (réglage drawStyle) */
  drawStyle: boolean;
  /** Ses contours (réglage drawOutlines) */
  drawOutlines: Settings["drawOutlines"];
  /** Le profil de l'île : ses contours par défaut, ses modèles lointains plus légers */
  profile: HubProfileId;
  /** L'heure de l'île (0..24) */
  hour: number;
  /** Le biome de la palette (identifiant ; null : celui du modèle) */
  biome: string | null;
  /** Le modèle lointain (s'il en a un) */
  far: boolean;
  /** La variante montrée (une valeur de ModelEntry.variants) */
  variant: number;
  /** Toutes les variantes côte à côte */
  allVariants: boolean;
  /** Tous les modèles du groupe côte à côte */
  grid: boolean;
  wireframe: boolean;
  ground: GroundChoice;
  /** Les animations (vent, faune, machines) */
  animate: boolean;
}

/** Les heures proposées d'un clic */
export const HOURS: readonly { hour: number; name: string }[] = [
  { hour: 7, name: "Aube" },
  { hour: 12, name: "Jour" },
  { hour: 19, name: "Crépuscule" },
  { hour: 23, name: "Nuit" },
];

export const PROFILE_NAMES: Record<HubProfileId, string> = {
  phone: "Téléphone",
  tablet: "Tablette",
  desktop: "Ordinateur",
  ultra: "Ultra",
};

/** Les options du début : les réglages actifs du joueur, un modèle de jour */
export function optionsFromSettings(
  settings: Settings,
  profile: HubProfileId = hubProfile(settings.hubProfile).id
): DisplayOptions {
  return {
    drawStyle: settings.drawStyle,
    drawOutlines: settings.drawOutlines,
    profile,
    hour: 12,
    biome: null,
    far: false,
    variant: 0,
    allVariants: false,
    grid: false,
    wireframe: false,
    ground: "neutral",
    animate: true,
  };
}

/** Les contours tracés avec ces options (le réglage « Profil » : ceux du profil) */
export function outlinesOn(
  options: DisplayOptions,
  settings: Settings
): boolean {
  return outlinesSetting(
    options.drawStyle,
    options.drawOutlines,
    profileOf(options, settings).outlinesOn
  );
}

/** Le profil de l'île des options, avec les distances des réglages */
export function profileOf(options: DisplayOptions, settings: Settings) {
  return withDistances(
    hubProfile(options.profile),
    settings.viewDistance,
    settings.farModels
  );
}

/** Ce que « appliquer à mes réglages » écrit (le profil : seulement s'il a changé) */
export function settingsChange(
  options: DisplayOptions,
  settings: Settings
): Partial<Settings> {
  const change: Partial<Settings> = {
    drawStyle: options.drawStyle,
    drawOutlines: options.drawOutlines,
  };
  if (options.profile !== hubProfile(settings.hubProfile).id) {
    change.hubProfile = options.profile;
  }
  return change;
}
