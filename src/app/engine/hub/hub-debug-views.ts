import type { JazzSnapshot } from "../music/jazz/conductor";
import type { MusicSnapshot } from "../music/music-director";
import { HUB_RENDERER_KEY } from "./hub-node-materials";
import type { CompileStats } from "./hub-compile-watch";
import { HUB_PERF_KEY, HubPerfResult } from "./hub-perf";
import type { SweepOptions } from "./hub-perf-sweep";
import { HUB_TIME, HUB_WIND } from "./hub-wind";
import type { PowerId } from "../models/power";

/*
 * The island's image comparison mode (the WebGPU migration: the same frames before
 * and after a shader's translation). A named view point puts the kart at a place,
 * facing a way, at a forced hour and weather, the chase camera behind it, the hub
 * paused (no physics, no clock, no weather, no sea going on), and holds the wind and
 * HUB_TIME at fixed values each frame: two runs give the same frame (but the weather's
 * particles and the lightning: the views use calm weathers).
 *
 * Use it:
 * - by the URL: `/#/hub?hubView=village` (the island loaded, the view shown);
 * - from the console: `hubDebug.hour(7)` (the time goes on;
 *   `hubDebug.hour(7, true)`: held), `hubDebug.weather("fog")` (where one stands; no
 *   argument: back to normal), `hubDebug.list()`, `hubDebug.go("mine-night")` (another weather:
 *   `hubDebug.go("village", "rainy")`; another hour too: `hubDebug.go("village",
 *   "sunny", 22)`), `hubDebug.release()`
 *   (back to the game: the hour, the weather, the pause released).
 * Then capture the canvas (a screenshot, the same window size) before and after.
 * The island's renderer forced, whatever the setting (hub-node-materials.ts):
 * `?hubRenderer=nodes` (WebGPURenderer on its WebGL 2 backend) or `nodes-webgpu`
 * (on WebGPU), or `hubDebug.nodes()` (`"webgpu"`: kept for the tab's session, the
 * page reloaded; `hubDebug.nodes(false)`: the setting's again).
 * A talking character: `hubDebug.npc("brumaire")` (the kart before it, turned to it).
 * A rare animal: `hubDebug.rare("renard-blanc")` (the night and the fog forced, the
 * kart put in front of it).
 * The heat haze: `hubDebug.haze(1)` (forced, 0..1; no argument: the lava's).
 * Lava Works' rising lava: `hubDebug.lava("warn")` ("low", "warn", "high"; no
 * argument: its cycle's again).
 * The hint steles: `hubDebug.stele()` (the kart on the road in front of the first one,
 * facing it: its card opens).
 * The measures: `await hubDebug.perfSweep()` (the cost layer by layer, a text to
 * copy: hub-perf-sweep.ts), `await hubDebug.perf()` (CPU and GPU ms per frame over 300 frames,
 * the island's load), `hubDebug.perfGpu()` first for WebGPU's timestamp queries.
 * The names: village, mine-night, maize, sunflowers, beach, snow, tharsis (and
 * the others below); the creatures': fauna-pigeons, -salamanders, -snails, -treant, -yaks,
 * -wolves, -macaques, -mars, -ducks, -bats.
 */

export interface HubDebugView {
  name: string;
  label: string;
  /** Where the kart stands (map px) */
  x: number;
  y: number;
  /** Where it looks (map px): its rotation worked out from it */
  lookX: number;
  lookY: number;
  /** The island's hour (0..24) */
  hour: number;
  /** The weather forced everywhere (HUB_WEATHERS' id) */
  weather: string;
  /** La caméra levée et reculée de tant de px (une vue d'en haut ; 0 : la normale) */
  lift?: number;
  /**
   * Le kart à cette hauteur (px), sur le sol le plus haut sous elle (un tablier, une
   * plate-forme : le vaisseau mère du Vaisseau alien, en l'air) ; aucune : le sol
   */
  h?: number;
  /**
   * La caméra posée ici (px de la carte, hauteur) et ce qu'elle regarde, au lieu de
   * derrière le kart (les photos du carnet des lieux en l'air)
   */
  eye?: readonly [number, number, number];
  aim?: readonly [number, number, number];
}

export const HUB_DEBUG_VIEWS: readonly HubDebugView[] = [
  // Les passages du kart rapetissé (progression/nooks.ts) : les photos du carnet
  {
    name: "terriers",
    label: "Le terrier du blaireau, de près",
    x: 10_522,
    y: 8144,
    lookX: 10_422,
    lookY: 8102,
    hour: 10,
    weather: "sunny",
    eye: [10_468.8, 8080.2, 82.4],
    aim: [10_460, 8083.8, 81.9],
  },
  {
    name: "tuyaux",
    label: "Le tuyau de Retro City, de près",
    x: 3538,
    y: 12_034,
    lookX: 3580,
    lookY: 11_934,
    hour: 10,
    weather: "sunny",
    eye: [3601.5, 11_979.5, 16],
    aim: [3597.8, 11_972.5, 15.5],
  },
  // L'éclairage des routes (tools/hub/road_lights.py), un milieu chacune, à 22 h
  {
    name: "nuit-foret",
    label: "La route de la forêt la nuit : lanternes, champignons luisants",
    x: 10_279,
    y: 8028,
    lookX: 10_271,
    lookY: 7959,
    hour: 22,
    weather: "sunny",
  },
  {
    name: "nuit-desert",
    label: "La route du désert la nuit : torches en quinconce",
    x: 15_896,
    y: 14_496,
    lookX: 15_928,
    lookY: 14_559,
    hour: 22,
    weather: "sunny",
  },
  {
    name: "nuit-neige",
    label: "La route du col la nuit : balises à neige",
    x: 18_975,
    y: 6001,
    lookX: 18_981,
    lookY: 5931,
    hour: 22,
    weather: "sunny",
  },
  {
    name: "nuit-marais",
    label: "La route du marais la nuit : champignons et lanternes",
    x: 10_193,
    y: 16_320,
    lookX: 10_245,
    lookY: 16_367,
    hour: 22,
    weather: "sunny",
  },
  {
    name: "nuit-village",
    label: "L'entrée du village du hub la nuit : ses lanternes",
    x: 10_640,
    y: 11_488,
    lookX: 10_770,
    lookY: 11_479,
    hour: 22,
    weather: "sunny",
  },
  {
    name: "nuit-banlieue",
    label: "L'asphalte des abords la nuit : ses réverbères",
    x: 8620,
    y: 15_247,
    lookX: 8696,
    lookY: 15_295,
    hour: 22,
    weather: "sunny",
  },
  {
    name: "nuit-neon-harbour",
    label: "Neon Harbour la nuit : ses bords de néon, ses flèches",
    x: 2649,
    y: 8726,
    lookX: 2640,
    lookY: 8600,
    hour: 22,
    weather: "sunny",
  },
  {
    name: "nuit-frost-peak",
    label: "Frost Peak la nuit : ses piquets orange",
    x: 16_636,
    y: 5554,
    lookX: 16_730,
    lookY: 5590,
    hour: 22,
    weather: "sunny",
  },
  {
    name: "nuit-phare",
    label: "Un phare la nuit : ses faisceaux",
    x: 4200,
    y: 2515,
    lookX: 4200,
    lookY: 2440,
    hour: 22,
    weather: "sunny",
  },
  // La circulation (tools/hub/city_traffic.py, traffic/) : elle roule pendant ces vues ;
  // un carrefour à feux de la grille, le jour et la nuit
  {
    name: "trafic",
    label: "Un carrefour à feux de la ville et ses voitures, à hauteur de kart",
    x: 4470,
    y: 12_034,
    lookX: 4502,
    lookY: 11_998,
    hour: 11,
    weather: "sunny",
  },
  {
    name: "trafic-nuit",
    label: "Le même carrefour la nuit : les phares, les feux arrière",
    x: 4650,
    y: 12_002,
    lookX: 4560,
    lookY: 11_995,
    hour: 22,
    weather: "sunny",
  },
  // Le Vaisseau alien (tools/hub/alien_mothership.py) : le vaisseau mère vu du désert,
  // le jour et la nuit, son rayon tracteur, son hangar et le téléporteur éteint, le
  // circuit dedans
  {
    name: "vaisseau-desert",
    label: "Le vaisseau mère au-dessus du site du crash, vu du désert",
    x: 18_960,
    y: 16_700,
    lookX: 19_055,
    lookY: 14_345,
    hour: 11,
    weather: "sunny",
  },
  {
    name: "vaisseau-nuit",
    label: "Le vaisseau mère la nuit, ses feux et son rayon, vu du désert",
    x: 18_960,
    y: 16_700,
    lookX: 19_055,
    lookY: 14_345,
    hour: 22,
    weather: "sunny",
  },
  {
    name: "vaisseau-rayon",
    label: "Le cercle du rayon tracteur au fond du cratère du crash",
    x: 18_960,
    y: 14_980,
    lookX: 18_960,
    lookY: 14_760,
    hour: 18,
    weather: "sunny",
    lift: 60,
  },
  {
    name: "vaisseau-hangar",
    label: "Le hangar du vaisseau mère, l'iris et le téléporteur éteint",
    x: 19_060,
    y: 14_700,
    lookX: 18_900,
    lookY: 14_590,
    hour: 11,
    weather: "sunny",
    h: 1500,
  },
  {
    name: "vaisseau-depart",
    label: "La ligne de départ dans le hangar du vaisseau mère",
    x: 18_990,
    y: 14_675,
    lookX: 19_300,
    lookY: 14_675,
    hour: 11,
    weather: "sunny",
    h: 1500,
  },
  {
    name: "vaisseau-circuit",
    label:
      "Le circuit dans le vaisseau : les tabliers, le générateur, les hublots",
    x: 18_590,
    y: 14_520,
    lookX: 18_700,
    lookY: 13_900,
    hour: 11,
    weather: "sunny",
    h: 1500,
    lift: 30,
  },
  {
    name: "vaisseau-baie",
    label: "La grande baie du cockpit, l'île en contrebas",
    x: 18_900,
    y: 14_150,
    lookX: 18_300,
    lookY: 14_000,
    hour: 11,
    weather: "sunny",
    h: 1552,
  },
  {
    name: "hameau-corniche",
    label:
      "Le Bout-du-Tunnel, le hameau au pied de la corniche (route, panneau, puits)",
    x: 11_905,
    y: 18_440,
    lookX: 12_045,
    lookY: 18_385,
    hour: 11,
    weather: "sunny",
  },
  {
    name: "village",
    label: "Village du hub, le matin",
    x: 10_895,
    y: 11_469,
    lookX: 10_600,
    lookY: 11_500,
    hour: 10,
    weather: "sunny",
  },
  {
    name: "mine-night",
    label: "Entrée de la mine de la Veine rousse, la nuit (lanternes, phares)",
    x: 19_560,
    y: 17_242,
    lookX: 19_800,
    lookY: 17_242,
    hour: 23,
    weather: "sunny",
  },
  {
    name: "maize",
    label: "Champ de maïs, l'après-midi (cultures, vent)",
    x: 9440,
    y: 11_947,
    lookX: 9000,
    lookY: 12_000,
    hour: 16,
    weather: "sunny",
  },
  {
    name: "sunflowers",
    label: "Champ de tournesols, à midi (têtes tournées vers le soleil)",
    x: 10_050,
    y: 11_350,
    lookX: 10_050,
    lookY: 11_200,
    hour: 13,
    weather: "sunny",
  },
  {
    name: "beach",
    label: "Plage du sud face à la mer, le soir",
    x: 16_448,
    y: 18_780,
    lookX: 16_448,
    lookY: 19_400,
    hour: 18.5,
    weather: "sunny",
  },
  {
    name: "snow",
    label: "Refuge du Grand Névé, neige du nord",
    x: 16_080,
    y: 2976,
    lookX: 16_400,
    lookY: 2800,
    hour: 12,
    weather: "sunny",
  },
  {
    name: "tharsis",
    label: "Base Tharsis, Mars (vue depuis l'aire d'atterrissage)",
    x: 5700,
    y: 17_200,
    lookX: 5250,
    lookY: 16_820,
    hour: 14,
    weather: "sunny",
  },
  {
    name: "sea",
    label: "Au bord de la mer, plage du sud, à midi (vagues, écume)",
    x: 16_448,
    y: 18_850,
    lookX: 16_448,
    lookY: 19_700,
    hour: 12,
    weather: "sunny",
  },
  {
    name: "river",
    label: "Gué de la grande rivière, l'aval (eau peu profonde, sillage)",
    x: 10_900,
    y: 9730,
    lookX: 10_610,
    lookY: 10_130,
    hour: 10,
    weather: "sunny",
  },
  {
    name: "crater-lake",
    label: "Lac du cratère du Valhalla (eau teintée, lueur la nuit)",
    x: 10_624,
    y: 5350,
    lookX: 10_624,
    lookY: 4800,
    hour: 17,
    weather: "sunny",
  },
  {
    name: "gorge-mist",
    label: "Gorge rouage au petit matin (brume, torrent)",
    x: 19_400,
    y: 18_432,
    lookX: 19_400,
    lookY: 17_600,
    hour: 7,
    weather: "sunny",
  },
  {
    name: "devils",
    label: "Tourbillons de poussière de Tharsis, vers le nord",
    x: 3541,
    y: 17_130,
    lookX: 3541,
    lookY: 16_700,
    hour: 15,
    weather: "sunny",
  },
  {
    name: "gorge",
    label: "Gorge rouage (machines, rouages, vapeur, horloge)",
    x: 19_400,
    y: 18_432,
    lookX: 19_400,
    lookY: 18_100,
    hour: 11,
    weather: "sunny",
  },
  {
    name: "mill",
    label: "Moulin à toile (ailes et roue qui tournent)",
    x: 21_360,
    y: 17_650,
    lookX: 21_360,
    lookY: 17_470,
    hour: 10,
    weather: "sunny",
  },
  {
    name: "harbour",
    label: "Neon Harbour (conteneurs, grues, panneaux)",
    x: 2649,
    y: 9342,
    lookX: 2649,
    lookY: 9142,
    hour: 12,
    weather: "sunny",
  },
  // (the creatures, step 7b: the kart a little off them, looking at them)
  {
    name: "fauna-pigeons",
    label: "Pigeons devant un banc de Retro City",
    x: 3827,
    y: 8098,
    lookX: 3827,
    lookY: 8078,
    hour: 10,
    weather: "sunny",
  },
  {
    name: "fauna-salamanders",
    label: "Salamandres sur les cendres de la vallée des forges",
    x: 25_041,
    y: 7212,
    lookX: 25_041,
    lookY: 7190,
    hour: 12,
    weather: "sunny",
  },
  {
    name: "fauna-treant",
    label: "Tréant de la forêt de champignons",
    x: 13_003,
    y: 7300,
    lookX: 13_003,
    lookY: 7241,
    hour: 10,
    weather: "sunny",
  },
  {
    name: "fauna-snails",
    label: "Escargots géants de la forêt de champignons",
    x: 13_860,
    y: 6915,
    lookX: 13_860,
    lookY: 6893,
    hour: 10,
    weather: "sunny",
  },
  {
    name: "fauna-yaks",
    label: "Yacks du haut pâturage, au nord",
    x: 18_250,
    y: 2348,
    lookX: 18_250,
    lookY: 2326,
    hour: 12,
    weather: "sunny",
  },
  {
    name: "fauna-wolves",
    label: "Loups sur la neige du nord",
    x: 13_808,
    y: 3547,
    lookX: 13_808,
    lookY: 3525,
    hour: 12,
    weather: "sunny",
  },
  {
    name: "fauna-macaques",
    label: "Macaques des sources chaudes",
    x: 12_520,
    y: 2843,
    lookX: 12_520,
    lookY: 2865,
    hour: 10,
    weather: "sunny",
  },
  {
    name: "fauna-mars",
    label: "Robot martien de Tharsis",
    x: 5176,
    y: 16_978,
    lookX: 5176,
    lookY: 16_956,
    hour: 14,
    weather: "sunny",
  },
  {
    name: "fauna-ducks",
    label: "Canards du lac de la guinguette",
    x: 8126,
    y: 13_338,
    lookX: 8126,
    lookY: 13_316,
    hour: 10,
    weather: "sunny",
  },
  {
    name: "fauna-bats",
    label: "Chauves-souris de la forêt de champignons, la nuit",
    x: 12_289,
    y: 6751,
    lookX: 12_289,
    lookY: 6711,
    hour: 23,
    weather: "sunny",
  },
  {
    name: "lava-floor",
    label:
      "Fond du cratère de Lava Works, à midi (ciel enfumé, lave par en dessous)",
    x: 23_460,
    y: 6150,
    lookX: 23_547,
    lookY: 5417,
    hour: 12,
    weather: "rainy",
  },
  // L'horizon (hub-horizon.ts) : la forêt, la campagne et les champignons géants vus du
  // rebord, le jour, la nuit ; `hubDebug.horizon(false)` pour comparer
  {
    name: "horizon",
    label: "Le panorama de la forêt et de la campagne, depuis le rebord",
    x: 17_344,
    y: 10_160,
    lookX: 14_455,
    lookY: 9350,
    hour: 17,
    weather: "sunny",
    lift: 60,
  },
  {
    name: "horizon-nuit",
    label: "Le même panorama la nuit : maisons allumées, champignons luisants",
    x: 17_344,
    y: 10_160,
    lookX: 14_455,
    lookY: 9350,
    hour: 23,
    weather: "sunny",
    lift: 60,
  },
  {
    name: "lava-belvedere",
    label: "Belvédère de l'observatoire, au bord du cratère de Lava Works",
    x: 24_405,
    y: 4192,
    lookX: 23_547,
    lookY: 5417,
    hour: 17,
    weather: "sunny",
  },
  // L'usine de robots (tools/hub/robot_factory.py) : sa halle de dehors, sa ligne de
  // départ entre les tribunes, sa boucle sur pilotis vue d'en haut, ses pièges, la nuit
  {
    name: "usine",
    label: "L'usine de robots de dehors, sa grande porte",
    x: 5900,
    y: 15_790,
    lookX: 6600,
    lookY: 15_560,
    hour: 11,
    weather: "sunny",
    lift: 60,
  },
  {
    name: "usine-depart",
    label: "Usine de robots : la ligne de départ entre les deux tribunes",
    x: 6600,
    y: 15_722,
    lookX: 6900,
    lookY: 15_710,
    hour: 11,
    weather: "sunny",
  },
  {
    name: "usine-boucle",
    label:
      "Usine de robots : le tablier sur pilotis et le croisement, d'en haut",
    x: 6650,
    y: 15_610,
    lookX: 7150,
    lookY: 15_360,
    hour: 11,
    weather: "sunny",
    lift: 90,
  },
  {
    name: "usine-pieges",
    label: "Usine de robots : les bras robotisés et la soudure",
    x: 6930,
    y: 15_685,
    lookX: 7160,
    lookY: 15_450,
    hour: 11,
    weather: "sunny",
  },
  {
    name: "usine-nuit",
    label: "Usine de robots, la nuit (ses fenêtres et ses lampes)",
    x: 5900,
    y: 15_790,
    lookX: 6600,
    lookY: 15_560,
    hour: 22,
    weather: "sunny",
    lift: 60,
  },
  // La Soirée de Gala (tools/hub/gala_palace.py) : le palais de dehors, le départ sur
  // le tapis rouge, la salle de bal, la salle de banquet, le jardin, la nuit
  {
    name: "gala",
    label: "Le palais de la Soirée de Gala de dehors, sa cour d'honneur",
    x: 9330,
    y: 15_620,
    lookX: 9500,
    lookY: 15_150,
    hour: 11,
    weather: "sunny",
    lift: 70,
  },
  {
    name: "gala-depart",
    label: "Soirée de Gala : le départ sur le tapis rouge entre les tribunes",
    x: 9400,
    y: 15_160,
    lookX: 9700,
    lookY: 15_160,
    hour: 11,
    weather: "sunny",
  },
  {
    name: "gala-bal",
    label: "Soirée de Gala : la salle de bal (son damier, ses lustres)",
    x: 8950,
    y: 15_230,
    lookX: 9250,
    lookY: 15_000,
    hour: 11,
    weather: "sunny",
    lift: 14,
  },
  {
    name: "gala-banquet",
    label: "Soirée de Gala : la salle de banquet",
    x: 9640,
    y: 15_160,
    lookX: 9990,
    lookY: 15_200,
    hour: 11,
    weather: "sunny",
    lift: 10,
  },
  {
    name: "gala-jardin",
    label: "Soirée de Gala : le jardin à la française, de la terrasse",
    x: 9500,
    y: 14_900,
    lookX: 9500,
    lookY: 14_250,
    hour: 16,
    weather: "sunny",
    lift: 90,
  },
  {
    name: "gala-nuit",
    label:
      "Soirée de Gala, la nuit (ses fenêtres, ses lustres, ses guirlandes)",
    x: 9500,
    y: 14_900,
    lookX: 9500,
    lookY: 14_250,
    hour: 22,
    weather: "sunny",
    lift: 90,
  },
  // La Forêt des Champignons (tools/hub/mushroom_forest.py) : le domaine de haut, le
  // départ sous l'arche de branches, un tronc creux, les rebonds, le toboggan, la nuit
  {
    name: "champignons",
    label: "La Forêt des Champignons de haut, son circuit",
    x: 15_200,
    y: 8980,
    lookX: 15_200,
    lookY: 8140,
    hour: 11,
    weather: "sunny",
    lift: 260,
  },
  {
    name: "champignons-depart",
    label: "Forêt des Champignons : le départ sous l'arche de branches",
    x: 14_960,
    y: 8580,
    lookX: 15_200,
    lookY: 8580,
    hour: 11,
    weather: "sunny",
    lift: 8,
  },
  {
    name: "champignons-troncs",
    label: "Forêt des Champignons : le premier tronc creux",
    x: 15_200,
    y: 8580,
    lookX: 15_420,
    lookY: 8580,
    hour: 11,
    weather: "sunny",
    lift: 6,
  },
  {
    name: "champignons-rebonds",
    label: "Forêt des Champignons : le tremplin et les grands chapeaux",
    x: 15_540,
    y: 8480,
    lookX: 15_630,
    lookY: 8050,
    hour: 11,
    weather: "sunny",
    lift: 40,
  },
  {
    name: "champignons-toboggan",
    label: "Forêt des Champignons : le toboggan lumineux et la cascade",
    x: 15_500,
    y: 7620,
    lookX: 15_000,
    lookY: 7720,
    hour: 18,
    weather: "sunny",
    lift: 50,
  },
  {
    name: "champignons-nuit",
    label:
      "Forêt des Champignons, la nuit (l'eau, les lanternes, les lucioles)",
    x: 15_200,
    y: 8900,
    lookX: 15_200,
    lookY: 8100,
    hour: 23,
    weather: "sunny",
    lift: 160,
  }, // La Mine de cristaux (tools/hub/crystal_mine.py, dans le désert de cristaux) : la butte, l'entrée, la caverne
  // (sous son plafond : la caméra pas plus haut que lui), le départ, le tablier sur
  // tréteaux, le virage relevé, la rivière, le saut, la spirale, les cristaux
  {
    name: "mine-butte",
    label: "La montagne de la Mine de cristaux dans le désert",
    x: 26_604,
    y: 16_044,
    lookX: 26_604,
    lookY: 14_394,
    hour: 11,
    weather: "sunny",
    lift: 300,
  },
  {
    name: "mine-montagne",
    label: "La montagne de la Mine de cristaux vue du nord-ouest",
    x: 25_300,
    y: 13_500,
    lookX: 26_604,
    lookY: 14_394,
    hour: 16,
    weather: "sunny",
    lift: 60,
  },
  {
    name: "mine-bouche",
    label: "Mine de cristaux : la bouche de la caverne sous la falaise",
    x: 26_204,
    y: 15_190,
    lookX: 26_204,
    lookY: 14_894,
    hour: 11,
    weather: "sunny",
  },
  {
    name: "mine-descente",
    label: "Mine de cristaux : au bas de la descente, l'arche du départ devant",
    x: 26_290,
    y: 15_034,
    lookX: 26_504,
    lookY: 14_854,
    hour: 11,
    weather: "sunny",
  },
  {
    name: "mine-entree",
    label: "Mine de cristaux : le portique de l'entrée et sa descente",
    x: 26_204,
    y: 15_664,
    lookX: 26_204,
    lookY: 15_144,
    hour: 11,
    weather: "sunny",
    lift: 30,
  },
  {
    name: "mine-caverne",
    label: "Mine de cristaux : la caverne, ses tabliers et ses cristaux",
    // (le kart assez loin de la paroi sud pour que la caméra, derrière lui, reste
    // sous le plafond : à 14 810 et levée de 40 px, elle était dans les dalles)
    x: 26_564,
    y: 14_834,
    lookX: 26_704,
    lookY: 14_294,
    hour: 11,
    weather: "sunny",
    lift: 12,
  },
  {
    name: "mine-depart",
    label: "Mine de cristaux : la ligne de départ en bois et sa tribune",
    x: 26_384,
    y: 14_854,
    lookX: 26_704,
    lookY: 14_854,
    hour: 11,
    weather: "sunny",
    lift: 8,
  },
  {
    name: "mine-treteaux",
    label: "Mine de cristaux : le grand tablier sur tréteaux",
    x: 26_934,
    y: 14_694,
    lookX: 27_084,
    lookY: 14_414,
    hour: 11,
    weather: "sunny",
    lift: 20,
  },
  {
    name: "mine-virage",
    label: "Mine de cristaux : le virage relevé au-dessus de la rivière",
    x: 26_904,
    y: 14_944,
    lookX: 27_084,
    lookY: 14_794,
    hour: 11,
    weather: "sunny",
    lift: 40,
  },
  {
    name: "mine-riviere",
    label: "Mine de cristaux : la rivière souterraine turquoise",
    x: 26_704,
    y: 14_694,
    lookX: 27_004,
    lookY: 14_434,
    hour: 11,
    weather: "sunny",
    lift: 50,
  },
  {
    name: "mine-saut",
    label: "Mine de cristaux : la rampe de saut au bout de la mesa",
    x: 26_824,
    y: 14_024,
    lookX: 26_404,
    lookY: 14_024,
    hour: 11,
    weather: "sunny",
    lift: 12,
  },
  {
    name: "mine-spirale",
    label: "Mine de cristaux : la spirale de bois",
    x: 26_504,
    y: 14_354,
    lookX: 26_304,
    lookY: 14_174,
    hour: 11,
    weather: "sunny",
    lift: 60,
  },
  {
    name: "mine-cristaux",
    label: "Mine de cristaux : les cristaux géants rouges, verts et bleus",
    x: 26_304,
    y: 14_494,
    lookX: 26_064,
    lookY: 14_394,
    hour: 11,
    weather: "sunny",
    lift: 15,
  },
  // Le Labo Toxique (tools/hub/toxic_lab.py) : le bunker et son entrée de dehors, la
  // ligne de départ, la spirale autour de la cage d'ascenseur, les passerelles sur le
  // poison, la paroi anti-gravité, les cuves
  {
    name: "labo",
    label: "Le bunker du Labo Toxique de dehors, son entrée",
    x: 11_900,
    y: 17_880,
    lookX: 11_560,
    lookY: 18_020,
    hour: 11,
    weather: "sunny",
    lift: 60,
  },
  {
    name: "labo-depart",
    label:
      "Labo Toxique : la ligne de départ entre les tribunes, sous le plafond",
    x: 11_200,
    y: 17_980,
    lookX: 10_800,
    lookY: 17_980,
    hour: 11,
    weather: "sunny",
    lift: 6,
  },
  {
    name: "labo-spirale",
    label: "Labo Toxique : la spirale autour de la cage d'ascenseur",
    x: 10_500,
    y: 18_000,
    lookX: 10_196,
    lookY: 18_080,
    hour: 11,
    weather: "sunny",
    lift: 4,
  },
  {
    name: "labo-pilier",
    label:
      "Labo Toxique : la passerelle d'accès, son pilier et ses suspentes, du fond",
    x: 10_250,
    y: 18_240,
    lookX: 10_330,
    lookY: 17_980,
    hour: 11,
    weather: "sunny",
    lift: 40,
  },
  {
    name: "labo-passerelles",
    label: "Labo Toxique : les passerelles sur le poison, le portique laser",
    x: 10_300,
    y: 18_180,
    lookX: 10_900,
    lookY: 18_370,
    hour: 11,
    weather: "sunny",
    lift: 30,
  },
  {
    name: "labo-paroi",
    label: "Labo Toxique : la paroi anti-gravité du puits",
    x: 11_266,
    y: 18_300,
    lookX: 11_266,
    lookY: 18_000,
    hour: 11,
    weather: "sunny",
    lift: 10,
  },
  {
    name: "labo-cuves",
    label: "Labo Toxique : les cuves des expériences au fond du puits",
    x: 10_700,
    y: 18_470,
    lookX: 10_200,
    lookY: 18_474,
    hour: 11,
    weather: "sunny",
    lift: 6,
  },
  // Retro City et la Visite Urbaine (tools/hub/retro_city.py, visite_urbaine.py) : de
  // haut, au départ, la nuit, le parc, la galerie, le restaurant, de loin
  {
    name: "ville",
    label: "Retro City de haut : les avenues, les tours, le parc et son lac",
    x: 3950,
    y: 12_200,
    lookX: 3150,
    lookY: 12_850,
    hour: 11,
    weather: "sunny",
    lift: 140,
  },
  {
    name: "ville-depart",
    label: "Retro City : la ligne de départ dans la rue du nord, vers le parc",
    x: 3420,
    y: 12_440,
    lookX: 3000,
    lookY: 12_440,
    hour: 11,
    weather: "sunny",
    lift: 6,
  },
  {
    name: "ville-nuit",
    label: "Retro City, la nuit (ses fenêtres, ses néons, ses lampadaires)",
    x: 3700,
    y: 12_300,
    lookX: 3050,
    lookY: 12_750,
    hour: 22,
    weather: "sunny",
    lift: 80,
  },
  {
    name: "ville-parc",
    label: "Retro City : le parc, son lac, le kiosque à musique",
    x: 3000,
    y: 13_060,
    lookX: 3220,
    lookY: 12_730,
    hour: 16,
    weather: "sunny",
    lift: 30,
  },
  {
    name: "ville-deviation",
    label: "Retro City : la déviation des travaux dans le parc",
    x: 2700,
    y: 12_600,
    lookX: 3000,
    lookY: 12_930,
    hour: 11,
    weather: "sunny",
    lift: 25,
  },
  {
    name: "ville-loin",
    label: "Retro City de loin : ses gratte-ciel au-dessus de la ville",
    x: 4700,
    y: 11_500,
    lookX: 3150,
    lookY: 12_850,
    hour: 11,
    weather: "sunny",
    lift: 320,
  },
  {
    name: "visite",
    label:
      "La Visite Urbaine de haut : les boulevards, les toits de zinc, la verrière",
    x: 4750,
    y: 13_850,
    lookX: 4000,
    lookY: 14_450,
    hour: 11,
    weather: "sunny",
    lift: 140,
  },
  {
    name: "visite-depart",
    label: "Visite Urbaine : le départ sur le boulevard du nord, ses platanes",
    x: 4350,
    y: 14_010,
    lookX: 3900,
    lookY: 14_010,
    hour: 11,
    weather: "sunny",
    lift: 6,
  },
  {
    name: "visite-galerie",
    label: "Visite Urbaine : la galerie marchande sous sa verrière",
    x: 3960,
    y: 14_850,
    lookX: 3960,
    lookY: 14_450,
    hour: 11,
    weather: "sunny",
    lift: 5,
  },
  {
    name: "visite-restaurant",
    label: "Visite Urbaine : la salle du restaurant, entre les tables",
    x: 4150,
    y: 14_390,
    lookX: 4320,
    lookY: 14_390,
    hour: 20,
    weather: "sunny",
    lift: 5,
  },
  {
    name: "visite-cuisine",
    label:
      "Visite Urbaine : la cuisine du restaurant, ses fourneaux et le chef",
    x: 4320,
    y: 14_390,
    lookX: 4450,
    lookY: 14_390,
    hour: 20,
    weather: "sunny",
    lift: 5,
  },
  {
    name: "visite-nuit",
    label: "Visite Urbaine, la nuit (ses fenêtres, ses lampadaires, ses cafés)",
    x: 4750,
    y: 13_850,
    lookX: 4000,
    lookY: 14_450,
    hour: 22,
    weather: "sunny",
    lift: 140,
  },
  {
    name: "visite-loin",
    label: "La Visite Urbaine de loin",
    x: 5200,
    y: 13_200,
    lookX: 4000,
    lookY: 14_450,
    hour: 11,
    weather: "sunny",
    lift: 320,
  },
  // (les commerces et les îlots de la ville : city_life.py)
  {
    name: "commerces",
    label: "Les commerces du port : la pizzeria au coin de sa rue",
    x: 4042,
    y: 10_138,
    lookX: 4000,
    lookY: 10_108,
    hour: 11,
    weather: "sunny",
    lift: 4,
  },
  {
    name: "commerces-nuit",
    label: "Les commerces, la nuit : la salle d'arcade et ses voisins",
    x: 3362,
    y: 10_360,
    lookX: 3392,
    lookY: 10_300,
    hour: 22,
    weather: "sunny",
    lift: 8,
  },
  {
    name: "commerces-marche",
    label: "Le marché couvert près de la Visite Urbaine",
    x: 3138,
    y: 14_355,
    lookX: 3228,
    lookY: 14_325,
    hour: 11,
    weather: "sunny",
    lift: 20,
  },
  {
    name: "commerces-chantier",
    label: "Le chantier et sa grue, au grand carrefour",
    x: 3855,
    y: 11_655,
    lookX: 3975,
    lookY: 11_625,
    hour: 11,
    weather: "sunny",
    lift: 30,
  },
  {
    name: "commerces-ilots",
    label: "Les îlots de la côte ouest, de haut",
    x: 2100,
    y: 13_500,
    lookX: 2300,
    lookY: 14_300,
    hour: 11,
    weather: "sunny",
    lift: 200,
  },
  {
    name: "commerces-centre",
    label: "L'avenue du centre, de haut",
    x: 4350,
    y: 11_850,
    lookX: 4350,
    lookY: 12_200,
    hour: 11,
    weather: "sunny",
    lift: 90,
  },
  // Les rues de la ville (tools/hub/city_sidewalks.py, hub-streets.ts) : un carrefour à
  // hauteur de kart, la nuit, les blocs de haut, la promenade des quais
  {
    name: "rues",
    label: "Les rues : un carrefour à hauteur de kart",
    x: 4500,
    y: 12_080,
    lookX: 4500,
    lookY: 11_700,
    hour: 11,
    weather: "sunny",
    lift: 0,
  },
  {
    name: "rues-nuit",
    label: "Les rues la nuit",
    x: 4500,
    y: 12_080,
    lookX: 4500,
    lookY: 11_700,
    hour: 22,
    weather: "sunny",
    lift: 0,
  },
  {
    name: "rues-haut",
    label: "Les rues de haut : trottoirs, squares, boulevards",
    x: 4110,
    y: 13_000,
    lookX: 4200,
    lookY: 12_500,
    hour: 15,
    weather: "sunny",
    lift: 200,
  },
  {
    name: "rues-quai",
    label: "La promenade des quais",
    x: 1800,
    y: 12_700,
    lookX: 1900,
    lookY: 12_400,
    hour: 11,
    weather: "sunny",
    lift: 20,
  },
  // Les chemins des maisons (tools/hub/house_paths.py)
  {
    name: "chemin-village",
    label: "Le village : la ruelle devant les portes de son premier rang",
    x: 10_895,
    y: 11_877,
    lookX: 10_600,
    lookY: 11_760,
    hour: 11,
    weather: "sunny",
    lift: 0,
  },
  // Les routes selon le milieu (hub-road-look.ts, tools/hub/road_surfaces.py)
  {
    name: "chemin-foret",
    label: "Un chemin de terre creusé dans la forêt",
    x: 10_400,
    y: 8330,
    lookX: 10_330,
    lookY: 8198,
    hour: 11,
    weather: "sunny",
    lift: 0,
  },
  {
    name: "chemin-desert",
    label: "Une piste de sable tassé dans le désert",
    x: 15_840,
    y: 13_630,
    lookX: 15_820,
    lookY: 13_778,
    hour: 11,
    weather: "sunny",
    lift: 0,
  },
  {
    name: "chemin-neige",
    label: "Un chemin de montagne, de la terre à la neige tassée",
    x: 17_272,
    y: 4824,
    lookX: 17_392,
    lookY: 4913,
    hour: 11,
    weather: "sunny",
    lift: 0,
  },
  {
    name: "route-banlieue",
    label: "La route à l'entrée de la ville : asphalte, bordures, lignes",
    x: 5152,
    y: 12_162,
    lookX: 5003,
    lookY: 12_142,
    hour: 11,
    weather: "sunny",
    lift: 0,
  },
];

/** The URL's parameter naming a view */
export const HUB_VIEW_PARAM = "hubView";

/** A view by its name (null: none) */
export function hubDebugView(name: string | null): HubDebugView | null {
  return (
    [...HUB_DEBUG_VIEWS, ...ADDED_VIEWS].find((view) => view.name === name) ??
    null
  );
}

/** The views added from the console (hubDebug.add), for this page */
const ADDED_VIEWS: HubDebugView[] = [];

/**
 * The view the URL asks for (`?hubView=village`, before the hash or in the hash
 * route's own query: `#/hub?hubView=village`), null: none
 */
export function hubDebugViewFromUrl(
  search: string,
  hash = ""
): HubDebugView | null {
  const query = hash.includes("?") ? hash.slice(hash.indexOf("?")) : "";
  return hubDebugView(
    new URLSearchParams(search).get(HUB_VIEW_PARAM) ??
      new URLSearchParams(query).get(HUB_VIEW_PARAM)
  );
}

/**
 * The kart's rotation (degrees) to look from (x, y) to (lookX, lookY), map px (the
 * scene's heading (cos, sin) is the rotation - 90°, its y the map's -y)
 */
export function hubDebugRotation(view: HubDebugView): number {
  const dx = view.lookX - view.x;
  const dy = -(view.lookY - view.y);
  return ((((Math.atan2(dy, dx) * 180) / Math.PI + 90) % 360) + 360) % 360;
}

/** The wind and the hub's clock held while a view is shown (each frame) */
export const FROZEN_WIND = {
  angle: 0.6,
  strength: 0.35,
  phase: 12.5,
  travel: 4000,
  time: 100,
};

/** HUB_WIND and HUB_TIME set to the frozen values (the hour: the view's) */
export function freezeHubUniforms(hour: number) {
  HUB_WIND.uWindDir.value.set(
    Math.cos(FROZEN_WIND.angle),
    Math.sin(FROZEN_WIND.angle)
  );
  HUB_WIND.uWindStrength.value = FROZEN_WIND.strength;
  HUB_WIND.uWindPhase.value = FROZEN_WIND.phase;
  HUB_WIND.uWindTravel.value = FROZEN_WIND.travel;
  HUB_TIME.uHubTime.value = FROZEN_WIND.time;
  HUB_TIME.uHubHour.value = hour;
}

/** What the console's `hubDebug` drives (the hub's service) */
export interface HubDebugHost {
  showDebugView(
    name: string,
    weather?: string,
    hour?: number
  ): Promise<boolean>;
  releaseDebugView(): void;
  /** The creatures' seeds of these feet (world), read from the GPU (FaunaSeedReader) */
  debugSeeds(feet: readonly (readonly [number, number])[]): Promise<number[]>;
  /** The next frames' CPU and GPU times, the island's load (hub-perf.ts) */
  debugPerf(frames: number): Promise<HubPerfResult | null>;
  /** The island's cost layer by layer, as a text to copy (hub-perf-sweep.ts) */
  debugPerfSweep(options?: SweepOptions): Promise<string>;
  /** What was compiled while playing (hub-compile-watch.ts) */
  debugCompiles(): CompileStats;
  /** Une averse qu'on voit venir puis partir (hub-weather.ts) */
  debugRain(): string;
  /** Les façades de la ville revues en roulant, ou comme avant (hub-props-sight.ts) */
  debugFacades(on: boolean): string;
  /** Les arbres et les maisons au loin, ou sans (hub-horizon.ts) */
  debugHorizon(on: boolean): string;
  /** Les décors dessinés maintenant, par type */
  debugDecors(): string;
  debugMusic(): JazzSnapshot | MusicSnapshot | null;
  /** Les véhicules de la ville et ce qu'ils font (traffic/hub-traffic.ts) */
  debugTraffic(): string;
  /** A race's object given to the player (none: a heavy hit on its kart) */
  debugGive(power: PowerId | null): string;
  /** A circuit's race of the island launched at once (its id: "tina") */
  debugRace(id: string): Promise<boolean>;
  /** An arena's game on the island at once, the menu's default settings */
  debugArena(id: string, game: string): Promise<boolean>;
  /**
   * A boss's fight launched at once (its id: "sand-serpent", "wukong"; no arena on
   * the island: one made where the kart is, or round (x, y))
   */
  debugBoss(id: string, x?: number, y?: number): Promise<boolean>;
  /** The boss fought put at the start of its phase `phase` (1..), its health cut */
  debugBossPhase(phase: number, hp?: number): string;
  /** What the boss fought does now (Wukong's state: "perched", "ready"…) */
  debugBossState(): string;
  debugFinish(place: number): string;
  /** The clock put on an hour where one stands (frozen: held; null: the clock again) */
  debugHour(hour: number | null, frozen?: boolean): string;
  /** A weather forced where one stands (null: the island's own again) */
  debugWeather(weather: string | null): string;
  /** A rare animal shown: its night and its mist forced, the kart put near it */
  debugRare(id: string): Promise<string>;
  /** The heat haze forced (0..1; null: the lava's again) */
  debugHaze(amount: number | null): string;
  /** Le style dessiné allumé ou éteint (le réglage) */
  debugStyle(
    on: boolean,
    palette?: boolean,
    ground?: boolean,
    water?: boolean
  ): string;
  /** Les contours forcés (null : le réglage ; "copy" : la passe sans traits) */
  debugOutlines(mode: boolean | "copy" | null): string;
  /** Les ombres au sol forcées (null : le réglage) */
  debugShadows(level: "off" | "contact" | "sun" | null): string;
  /** The rising lava's phase forced (null: its cycle's again) */
  debugLava(phase: "low" | "warn" | "high" | null): string;
  /** The kart put before a talking character (its id: "brumaire") */
  debugNpc(id: string): Promise<string>;
  /** The kart taken in front of a hint stele (its index), its card opening */
  debugStele(index: number): Promise<string>;
  /**
   * Le Vaisseau alien : le kart posé au bord du rayon tracteur, au sol ("rayon"), dans
   * le hangar à son arrivée ("hangar"), ou sur la ligne de départ ("depart")
   */
  debugShip(where: string): Promise<string>;
  debugStation(where: string): Promise<string>;
}

/**
 * Commands of the hub's other services (the challenges': `hubDebug.defi("drift-desert")`),
 * added to window.hubDebug now and at each install
 */
export const HUB_DEBUG_EXTRAS: Record<string, unknown> = {};

export function addHubDebug(name: string, command: unknown) {
  HUB_DEBUG_EXTRAS[name] = command;
  const debug = (globalThis as { hubDebug?: Record<string, unknown> }).hubDebug;
  if (debug) {
    debug[name] = command;
  }
}

/** The console's commands (window.hubDebug), for this hub */
export function installHubDebug(host: HubDebugHost) {
  if (typeof window === "undefined") {
    return;
  }
  (window as unknown as { hubDebug: unknown }).hubDebug = {
    ...HUB_DEBUG_EXTRAS,
    list: () =>
      HUB_DEBUG_VIEWS.map((view) => `${view.name}: ${view.label}`).join("\n"),
    go: (name: string, weather?: string, hour?: number) =>
      host.showDebugView(name, weather, hour),
    release: () => host.releaseDebugView(),
    // (a view of one's own: then `hubDebug.go(view.name)`)
    add: (view: HubDebugView) => ADDED_VIEWS.push(view),
    seeds: (feet: readonly (readonly [number, number])[]) =>
      host.debugSeeds(feet),
    // (the CPU's and the GPU's time per frame, ~300 frames; the island's load)
    perf: (frames = 300) => host.debugPerf(frames),
    // (the cost layer by layer, ~1 min: `await hubDebug.perfSweep()`, its text
    // printed and copied where the browser lets it)
    // (`hubDebug.perfSweep({ only: ["résolution"] })`: some steps only;
    // `{ frames: 240 }`: longer measures)
    perfSweep: async (options: SweepOptions = {}) => {
      const text = await host.debugPerfSweep(options);
      console.info(text);
      // (not awaited: a page without the focus keeps it waiting)
      void navigator.clipboard?.writeText(text).catch(() => undefined);
      return text;
    },
    // (the pipelines compiled while playing: each one made at once a hitch's share)
    compiles: () => host.debugCompiles(),
    // (une averse d'un bout à l'autre : ses nuages, elle, l'éclaircie)
    pluie: () => host.debugRain(),
    // (la ville : `hubDebug.facades(false)`, comme avant la v0.1.71, pour comparer ;
    // `hubDebug.decors()` : ce qui est dessiné, du plus lourd au plus léger)
    facades: (on = true) => host.debugFacades(on),
    // (l'horizon : `hubDebug.horizon(false)`, sans les arbres et les maisons au loin)
    horizon: (on = true) => host.debugHorizon(on),
    decors: () => host.debugDecors(),
    // (la musique de l'île : sa gamme, son intensité, sa prochaine phrase)
    music: () => host.debugMusic(),
    // (in a race: an object to try, `hubDebug.give("rock")`; null: a heavy hit)
    give: (power: PowerId | null) => host.debugGive(power),
    // (a circuit's race of the island at once, `hubDebug.race("tina")`)
    race: (id: string) => host.debugRace(id),
    // (an arena's game on the island at once: `hubDebug.arena("crater-arena",
    // "bomb")`; battle, survival, bomb, virus, zone, flag)
    arena: (id = "crater-arena", game = "battle") => host.debugArena(id, game),
    // (a boss's fight at once, unlocked or not: `hubDebug.boss("sand-serpent")`,
    // `hubDebug.boss("wukong")` where the kart is, `hubDebug.boss("wukong", x, y)`)
    boss: (id = "sand-serpent", x?: number, y?: number) =>
      host.debugBoss(id, x, y),
    // (the boss fought at its phase's start, or with `hp` left: `hubDebug.bossPhase(4, 1)`)
    bossPhase: (phase = 2, hp?: number) => host.debugBossPhase(phase, hp),
    // (what the boss does now: `hubDebug.bossState()`)
    bossState: () => host.debugBossState(),
    // (the race over at once, the player at this place: `hubDebug.finish(5)`)
    finish: (place = 1) => host.debugFinish(place),
    // (where one stands, no teleport: `hubDebug.hour(7)` (the time goes on from
    // it; `hubDebug.hour(7, true)`: held there), `hubDebug.weather("fog")`; no
    // argument: back to the clock's, the island's own)
    hour: (hour: number | null = null, frozen = false) =>
      host.debugHour(hour, frozen),
    weather: (weather: string | null = null) => host.debugWeather(weather),
    // (a rare animal at once: its night and its mist, the kart near it,
    // `hubDebug.rare("renard-blanc")`)
    rare: (id = "renard-blanc") => host.debugRare(id),
    // (the heat haze forced, `hubDebug.haze(1)`; no argument: the lava's again)
    haze: (amount: number | null = null) => host.debugHaze(amount),
    // (le style dessiné : `hubDebug.style()`, éteint `hubDebug.style(false)`,
    // sans la palette des biomes — l'étape 3a seule — `hubDebug.style(true, false)`,
    // sans le sol calmé — 3a et 3b seules — `hubDebug.style(true, true, false)`,
    // sans l'eau du style — 3a, 3b et 3c — `hubDebug.style(true, true, true, false)`)
    style: (on = true, palette = true, ground = true, water = true) =>
      host.debugStyle(on, palette, ground, water),
    // (les contours du style dessiné forcés : `hubDebug.outlines(false)` éteints,
    // `hubDebug.outlines(true)` allumés même le style éteint, `hubDebug.outlines("copy")`
    // l'image recopiée par la passe sans traits (le coût de la variante A) ; sans
    // argument : ceux du réglage)
    outlines: (mode: boolean | "copy" | null = null) =>
      host.debugOutlines(mode),
    // (les ombres au sol forcées : `hubDebug.shadows("sun")`, "contact", "off" ; sans
    // argument : celles du réglage)
    shadows: (level: "off" | "contact" | "sun" | null = null) =>
      host.debugShadows(level),
    // (la circulation de la ville : chaque véhicule, sa vitesse, ce qui le retient)
    traffic: () => host.debugTraffic(),
    // (Lava Works' rising lava forced, `hubDebug.lava("high")`; no argument: its
    // cycle's again)
    lava: (phase: "low" | "warn" | "high" | null = null) =>
      host.debugLava(phase),
    // (the kart before a talking character, turned to it: `hubDebug.npc("brumaire")`;
    // an unknown id lists them)
    npc: (id = "brumaire") => host.debugNpc(id),
    // (in front of the white fox's hint stele, its card opening: `hubDebug.stele()`)
    stele: (index = 0) => host.debugStele(index),
    // (le Vaisseau alien : `hubDebug.vaisseau()` dans le hangar, `hubDebug.vaisseau("rayon")`
    // au bord du rayon tracteur au sol, `hubDebug.vaisseau("depart")` sur la ligne)
    vaisseau: (where = "hangar") => host.debugShip(where),
    // (la Station orbitale : `hubDebug.station()` sur la plate-forme ; "teleporteur",
    // "spirale", "looping", "tordue", "arrivee", "tube" ; "vaisseau" : devant le socle du
    // téléporteur dans le hangar)
    station: (where = "depart") => host.debugStation(where),
    // (the GPU's time: its timestamp queries, the island reloaded)
    perfGpu: (on = true) => {
      if (on) {
        sessionStorage.setItem(HUB_PERF_KEY, "1");
      } else {
        sessionStorage.removeItem(HUB_PERF_KEY);
      }
      location.reload();
    },
    nodes: (on: boolean | "webgpu" = true) => {
      if (on) {
        sessionStorage.setItem(
          HUB_RENDERER_KEY,
          on === true ? "nodes" : "nodes-webgpu"
        );
      } else {
        sessionStorage.removeItem(HUB_RENDERER_KEY);
      }
      location.reload();
    },
  };
}
