import { gameSound, GameShot } from "../sounds/game-sounds";
import { Moissonneuse, MoissonneuseEvents } from "./moissonneuse";

/**
 * Les bruits de la Moissonneuse : de vraies prises (Freesound, CC0) choisies par le joueur
 * (tools/sfx/game-sounds-9.json), chargées pour son combat.
 */
export interface MoissonneuseShot extends GameShot {
  /** Joué si longtemps après (s) */
  delay?: number;
  /** Au kart, pas à elle : la distance n'y change rien */
  near?: boolean;
}

type Heard = readonly [keyof MoissonneuseEvents, readonly MoissonneuseShot[]];

const HEARD: readonly Heard[] = [
  ["loaded", [{ id: "moissonneuse-hisse" }]],
  ["lobbed", [{ id: "moissonneuse-lance" }]],
  ["landed", [{ id: "moissonneuse-botte" }]],
  // (elle se retourne : sa vis se dresse aussi, plus grave)
  ["turned", [{ id: "moissonneuse-hisse", rate: 0.85, volume: 0.8 }]],
  ["rolled", [{ id: "moissonneuse-roule" }]],
  ["burst", [{ id: "moissonneuse-botte", rate: 1.15, volume: 0.6 }]],
  ["lit", [{ id: "moissonneuse-flamme" }]],
  ["aimed", [{ id: "moissonneuse-vise" }]],
  ["charged", [{ id: "moissonneuse-charge" }]],
  ["braked", [{ id: "moissonneuse-freine" }]],
  ["grazed", [{ id: "moissonneuse-ecorne" }]],
  ["crashed", [{ id: "moissonneuse-choc" }]],
  [
    "stalled",
    [
      { id: "moissonneuse-cale", delay: 0.35, near: true },
      { id: "moissonneuse-capot", delay: 1, near: true },
    ],
  ],
  ["hurt", [{ id: "moissonneuse-touche", near: true }]],
  ["restarted", [{ id: "moissonneuse-redemarre" }]],
  ["regrown", [{ id: "moissonneuse-roc" }]],
  ["phaseUp", [{ id: "moissonneuse-beugle" }]],
  ["died", [{ id: "moissonneuse-meurt" }]],
];

/** Ce qu'on entend de ce pas */
export function harvestShots(events: MoissonneuseEvents): MoissonneuseShot[] {
  const shots = HEARD.flatMap(([name, list]) => (events[name] ? list : []));
  // (une lame qui casse : par-dessus le choc ; son rang peut être zéro)
  return events.blade < 0
    ? [...shots]
    : [...shots, { id: "moissonneuse-lame", delay: 0.1 }];
}

/** Au-delà, on n'entend plus son moteur (px) */
const ENGINE_HEARD = 520;

/** Son moteur tourne tant qu'elle n'a pas calé, plus vite quand elle vise et charge */
export function harvestLoop(
  foe: unknown,
  kart: { x: number; y: number }
): [string, { url: string; volume: number; rate: number }][] {
  const engine = gameSound("moissonneuse-moteur");
  if (
    !engine ||
    !(foe instanceof Moissonneuse) ||
    foe.state === "stalled" ||
    foe.state === "dead"
  ) {
    return [];
  }
  const near = 1 - Math.hypot(foe.x - kart.x, foe.y - kart.y) / ENGINE_HEARD;
  const revs =
    foe.state === "charge"
      ? 1.4
      : foe.state === "aim"
        ? 1 + 0.35 * foe.progress(foe.clock)
        : 1;
  return near > 0.02
    ? [
        [
          "moissonneuse-moteur",
          {
            url: engine.url,
            volume: engine.volume * near,
            rate: revs,
          },
        ],
      ]
    : [];
}

/** Ce qu'elle fait, en une ligne (hubDebug.bossState) */
export function harvestState(foe: Moissonneuse): string {
  const whole = foe.rocks.filter((one) => one.back === 0 && !one.cracked);
  const cracked = foe.rocks.filter((one) => one.cracked).length;
  const engine = foe.open(foe.clock) ? " · moteur à nu" : "";
  return `phase ${foe.phase + 1} · ${foe.state} · ${Math.round(foe.x)}, ${Math.round(foe.y)} · ${foe.hp} PV · lames cassées ${foe.bladesLost}${engine} · rocs entiers ${whole.length}, fendus ${cracked} · bottes ${foe.lobs.length + foe.rolls.length} · flammes ${foe.fires.length}`;
}
