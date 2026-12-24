import { HUB_WEATHERS } from "./hub-weather-catalog";
import { WEATHER_SLOT, fitsHour } from "./hub-weather";

/**
 * La météo annoncée par Vieux Brumaire (hub-talk.ts) : il l'annonce, elle arrive. Elle
 * prend toute l'île au prochain changement de météo (hub-weather.ts : un créneau de 3 h,
 * 3 min pour le joueur), avec le même fondu que les autres, puis l'île reprend son cycle.
 *
 * Seulement en balade et en solo : le service de l'île la suspend pendant une course,
 * un combat de boss ou une partie en ligne (la météo de chacun viendrait à différer).
 * Gardée dans le navigateur : annoncée, elle arrive même si on recharge la page.
 */

/** Celui qui annonce la météo (island.json `npcs`) */
export const FORECASTER = "brumaire";
const STORAGE_KEY = "retro-ng-kart.hub-forecast.v1";
/** Annoncée au plus tard si longtemps avant le changement (h) : le fondu entier */
const NOTICE = 0.6;
/** La nuit : son premier créneau (21 h), où il annonce pour toute la soirée */
const NIGHT_SLOT = 7;
const SLOTS_A_DAY = 24 / WEATHER_SLOT;

/** Une annonce : sa météo, son premier créneau, celui où l'île reprend son cycle */
export interface Forecast {
  weather: string;
  from: number;
  to: number;
}

/** Les météos qu'il sait annoncer (belles ou utiles partout), et comment il le dit */
const SAYS: Readonly<Record<string, string>> = {
  fog: "du brouillard à couper au râteau",
  "morning-mist": "une petite brume du matin",
  rainy: "de la bonne grosse pluie",
  drizzle: "une bruine toute fine",
  "petal-whirl": "un grand vent plein de pétales",
  sunny: "un soleil à frire un œuf sur le capot",
  "starry-night": "un ciel plein d'étoiles",
  fireflies: "des lucioles partout",
};

const wrap = (n: number, size: number) => ((n % size) + size) % size;

/**
 * Ce qu'il annonce à cette heure (les heures écoulées de l'île) : le prochain créneau
 * qui laisse le temps du fondu ; le soir, deux créneaux de suite. Les mêmes heures
 * donnent la même annonce, jamais `now`, la météo qu'il fait déjà
 */
export function forecastFor(hours: number, now?: string): Forecast {
  let from = Math.floor(hours / WEATHER_SLOT) + 1;
  if (from * WEATHER_SLOT - hours < NOTICE) {
    from++;
  }
  const night = wrap(from, SLOTS_A_DAY) === NIGHT_SLOT;
  const to = from + (night ? 2 : 1);
  const fits = Object.keys(SAYS).filter(
    (id) =>
      id !== now &&
      Array.from({ length: to - from }, (_, k) => k).every((k) =>
        fitsHour(HUB_WEATHERS[id], (from + k + 0.5) * WEATHER_SLOT)
      )
  );
  // (un tirage de ses créneaux : 7, premier avec le nombre de météos possibles ou non,
  // les parcourt sans suite évidente)
  const pick = wrap(from * 7 + Math.floor(from / SLOTS_A_DAY), fits.length);
  return { weather: fits[pick], from, to };
}

/** Quand elle arrive, comme il le dit */
function when(forecast: Forecast, hours: number): string {
  if (wrap(forecast.from, SLOTS_A_DAY) === NIGHT_SLOT) {
    return "cette nuit";
  }
  const left = forecast.from * WEATHER_SLOT - hours;
  return left < 1.5 ? "d'ici une petite heure" : "d'ici deux ou trois heures";
}

/** Sa réplique : l'annonce avant, sa fierté pendant */
export function forecastLine(forecast: Forecast, hours: number): string {
  const what = SAYS[forecast.weather];
  if (hours >= forecast.from * WEATHER_SLOT) {
    return `Tu vois ? J'avais dit ${what}. Mes genoux ne se trompent jamais.`;
  }
  // (le renard blanc : la nuit, dans la brume, hub-rare-fox.ts)
  const fox =
    forecast.weather === "fog" &&
    wrap(forecast.from, SLOTS_A_DAY) === NIGHT_SLOT
      ? " Un temps à renard blanc, du côté du sanctuaire."
      : "";
  return `Mes genoux craquent… Je sens ${what}, ${when(forecast, hours)}.${fox}`;
}

/** À plusieurs : rien à annoncer, la météo est celle de tout le monde */
export const FORECAST_ONLINE =
  "Avec tout ce monde, mes genoux ne savent plus où donner de la rotule. Reviens en solo !";

function valid(data: unknown): data is Forecast {
  const one = data as Forecast | null;
  return (
    !!one &&
    typeof one.weather === "string" &&
    Object.hasOwn(SAYS, one.weather) &&
    Number.isInteger(one.from) &&
    Number.isInteger(one.to) &&
    one.to > one.from &&
    one.to <= one.from + 2
  );
}

/** L'annonce en cours (une à la fois), gardée d'une visite à l'autre */
export class ForecastKeeper {
  private made: Forecast | null = ForecastKeeper.load();
  /** Celle dite dans la bulle, pas encore promise (la bulle peut rester cachée) */
  private pending: Forecast | null = null;

  /** L'annonce encore à venir ou en cours à cette heure, null : aucune */
  current(hours: number): Forecast | null {
    const slot = Math.floor(hours / WEATHER_SLOT);
    const made = this.made;
    // (finie, ou d'une horloge remise à zéro : oubliée)
    return made && slot < made.to && made.from <= slot + 2 ? made : null;
  }

  /** Sa réplique à cette heure ; l'annonce n'est faite qu'une fois dite (`told`) */
  line(hours: number, now?: string): string {
    const current = this.current(hours);
    this.pending = current ? null : forecastFor(hours, now);
    return forecastLine(current ?? this.pending!, hours);
  }

  /** La bulle est affichée : l'annonce est faite */
  told() {
    if (this.pending) {
      this.made = this.pending;
      this.pending = null;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.made));
      } catch {
        // (navigation privée : gardée le temps de la page)
      }
    }
  }

  private static load(): Forecast | null {
    try {
      const data = JSON.parse(
        localStorage.getItem(STORAGE_KEY) ?? "null"
      ) as unknown;
      return valid(data) ? data : null;
    } catch {
      return null;
    }
  }
}
