import type { RenderProfile } from "../../shared/services/settings.service";
import type { HubProfileId } from "../hub/hub-profile";

/**
 * Le profil conseillé d'après le test (device-bench.ts) : l'appareil (téléphone,
 * tablette, ordinateur) et la durée de l'image type. Un téléphone chauffe et tient sur
 * batterie : on lui demande plus de marge qu'à un ordinateur.
 */
export type Advised = Exclude<RenderProfile, "custom">;
export type DeviceKind = Exclude<HubProfileId, "ultra">;

/**
 * L'image type (ms) sous laquelle chaque profil est tenu, du plus beau au plus léger ;
 * « Auto » : le profil habituel de l'appareil. Au-delà : « Économie ».
 */
const LIMITS: Record<DeviceKind, readonly (readonly [Advised, number])[]> = {
  desktop: [
    ["ultra", 2.5],
    ["quality", 5],
    ["auto", 10],
    ["balanced", 20],
  ],
  tablet: [
    ["quality", 3.5],
    ["auto", 20],
  ],
  phone: [
    ["balanced", 7],
    ["auto", 24],
  ],
};

/** `frame` null (rien mesuré) : le profil habituel de l'appareil */
export function adviseProfile(
  device: DeviceKind,
  frame: number | null
): Advised {
  if (frame === null) {
    return "auto";
  }
  return LIMITS[device].find(([, most]) => frame <= most)?.[0] ?? "eco";
}
