import startGaugeFile from "../../../data/jauge-depart.json";
import placesFile from "../../../data/lieux.json";
import driversFile from "../../../data/pilotes.json";

/**
 * The hand-editable settings of src/data/ (see its README.md): plain JSON files bundled
 * at build time (no request at start). Each value is checked when read: a missing or
 * invalid one falls back to the code's default with a console warning.
 */

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** A number of `obj[key]` within [min, max], else `def` (warned) */
export function dataNumber(
  file: string,
  obj: unknown,
  key: string,
  def: number,
  min = -Infinity,
  max = Infinity
): number {
  const v = isObject(obj) ? obj[key] : undefined;
  if (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max) {
    return v;
  }
  console.warn(
    `src/data/${file}: « ${key} » ${v === undefined ? "manquant" : `invalide (${JSON.stringify(v)})`}, valeur par défaut ${def}`
  );
  return def;
}

/** A non-empty string of `obj[key]`, else `def` (warned) */
export function dataString(
  file: string,
  obj: unknown,
  key: string,
  def: string
): string {
  const v = isObject(obj) ? obj[key] : undefined;
  if (typeof v === "string" && v.trim() !== "") {
    return v;
  }
  console.warn(
    `src/data/${file}: « ${key} » ${v === undefined ? "manquant" : "invalide"}, valeur par défaut « ${def} »`
  );
  return def;
}

export interface StartGaugeData {
  goodFrom: number;
  turboFrom: number;
  stallFrom: number;
  riseTime: number;
  fallTime: number;
  greenSlow: number;
  paceFrom: number;
  paceTo: number;
  paceTime: number;
  stallTime: number;
}

/** jauge-depart.json read (the defaults: the game's tuning); its bounds kept in order */
export function readStartGauge(raw: unknown): StartGaugeData {
  const f = "jauge-depart.json";
  const good = dataNumber(f, raw, "bonDepartDes", 0.6, 0, 1);
  const turbo = dataNumber(f, raw, "turboDes", 0.7, 0, 1);
  const stall = dataNumber(f, raw, "caleDes", 0.75, 0, 1);
  const ordered = good <= turbo && turbo <= stall;
  if (!ordered) {
    console.warn(
      `src/data/${f}: bonDepartDes ≤ turboDes ≤ caleDes attendu, crans par défaut`
    );
  }
  return {
    goodFrom: ordered ? good : 0.6,
    turboFrom: ordered ? turbo : 0.7,
    stallFrom: ordered ? stall : 0.75,
    riseTime: dataNumber(f, raw, "monteeMs", 1200, 50, 60_000),
    fallTime: dataNumber(f, raw, "descenteMs", 1200, 50, 60_000),
    greenSlow: dataNumber(f, raw, "ralentiDansLeVert", 0.6, 0.05, 1),
    paceFrom: dataNumber(f, raw, "allureAppui", 0.3, 0.05, 1),
    paceTo: dataNumber(f, raw, "allureMax", 1.6, 1, 5),
    paceTime: dataNumber(f, raw, "allureMaxMs", 1200, 50, 10_000),
    stallTime: dataNumber(f, raw, "caleMs", 1000, 0, 10_000),
  };
}

export const START_GAUGE_DATA = readStartGauge(startGaugeFile);

/** lieux.json read: place id → its name (invalid entries dropped, warned) */
export function readPlaceNames(raw: unknown): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  if (!isObject(raw)) {
    console.warn("src/data/lieux.json: objet attendu, noms générés gardés");
    return names;
  }
  for (const id of Object.keys(raw)) {
    const name = dataString("lieux.json", raw, id, "");
    if (name) {
      names.set(id, name);
    }
  }
  return names;
}

export const PLACE_NAMES = readPlaceNames(placesFile);

/** The stats a driver has, as pilotes.json gives them */
export const DRIVER_STAT_KEYS = [
  "speed",
  "acceleration",
  "weight",
  "handling",
  "traction",
  "luck",
  "width",
] as const;

export interface DriverData {
  name?: string;
  stats: Partial<Record<(typeof DRIVER_STAT_KEYS)[number], number>>;
}

/**
 * pilotes.json read against the drivers' defaults (gamedata.json's): its name and
 * stats per driver id; a driver absent keeps its own, a bad value its default
 */
export function readDriverData(
  raw: unknown,
  defaults: readonly {
    id: string;
    name: string;
    stats: DriverData["stats"];
  }[]
): Map<string, DriverData> {
  const out = new Map<string, DriverData>();
  const f = "pilotes.json";
  if (!isObject(raw)) {
    console.warn(`src/data/${f}: objet attendu, pilotes par défaut`);
    return out;
  }
  for (const d of defaults) {
    const entry = raw[d.id];
    if (entry === undefined) {
      continue;
    }
    const stats: DriverData["stats"] = {};
    for (const k of DRIVER_STAT_KEYS) {
      stats[k] = dataNumber(`${f} (${d.id})`, entry, k, d.stats[k] ?? 0, 0, 20);
    }
    out.set(d.id, {
      name: dataString(`${f} (${d.id})`, entry, "nom", d.name),
      stats,
    });
  }
  return out;
}

export const DRIVERS_FILE: unknown = driversFile;
