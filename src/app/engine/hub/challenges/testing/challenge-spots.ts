import { FAIR } from "../../fair/fair-layout";
import { CARGO } from "../../eastcoast/cargo-layout";
import { ORGAN } from "../../eastcoast/black-layout";
import { SUN } from "../../orrery/orrery-layout";
import { CANOPY } from "../../canopy/canopy-layout";
import { DAM } from "../../dam/dam-layout";
import { BEACH } from "../../beach/beach-layout";
import { PIT } from "../../frogs/frogs-layout";
import { DISC, IXCALUNE } from "../../ixcalune/ixcalune-layout";
import { MUSEUM, MUSEUM_CLEARING } from "../../museum/museum-layout";
import { WING_CLEARING } from "../../museum/cup-wing";
import { PILLARS } from "../../treasures/hideouts";
import { TREASURES } from "../../treasures/treasures";
import { climbNpcs } from "../../progression/climb-folk";
import { CLIMB_SITES, onMap } from "../../progression/climb-sites";
import { RELAY } from "../../relay/relay-layout";
import { WORM } from "../../sandworm/sandworm-layout";
import { CLIMB_WALLS } from "../../progression/climb-places";
import { OLD_TREE, TREE_CLEARING } from "../../oldtree/old-tree";
import { SANCTUARY } from "../../sanctuary/sanctuary";
import { nookClearings } from "../../progression/nooks";
import { SCHOOL_SITE } from "../../school/exam-specs";
import { TINY_CIRCUIT, TINY_REACH } from "../../tiny/tiny-course";
import { TINY_VILLAGE } from "../../tiny/tiny-village";
import { ALLEY_LONG, GREAT, PAGODA, along } from "../../torii/torii-layout";
import { villageNpcs } from "../../village/hub-village";

/** Un endroit déjà pris sur l'île : un rond, et ce qu'il y a là */
export interface TakenSpot {
  x: number;
  y: number;
  r: number;
  what: string;
}

/**
 * Ce que le JEU pose sur l'île (pas ses données : CourseGround les connaît) et où un
 * défi ne doit pas partir ni passer : les habitants, les lieux à grimper, l'école des
 * armes, les lieux miniatures, les arènes des batailles.
 */
export function takenSpots(arenas: {
  arenas: { id: string; arena: { x: number; y: number; radius: number } }[];
}): TakenSpot[] {
  return [
    ...[...villageNpcs(), ...climbNpcs()].map((npc) => ({
      x: npc.x,
      y: npc.y,
      r: 45,
      what: npc.name,
    })),
    ...CLIMB_SITES.map((site) => ({
      ...onMap(site, ...site.middle),
      r: site.reach + 30,
      what: `lieu à grimper ${site.id}`,
    })),
    ...CLIMB_WALLS.map((wall) => ({
      x: wall.x,
      y: wall.y,
      r: (wall.rock ?? wall.width) + 40,
      what: `paroi ${wall.id}`,
    })),
    ...nookClearings().map(([x0, y0, x1, y1], i) => ({
      x: (x0 + x1) / 2,
      y: (y0 + y1) / 2,
      r: Math.hypot(x1 - x0, y1 - y0) / 2 + 20,
      what: `terrier ou tuyau ${i}`,
    })),
    {
      x: TINY_VILLAGE.x,
      y: TINY_VILLAGE.y,
      r: TINY_VILLAGE.cap + 30,
      what: TINY_VILLAGE.name,
    },
    {
      x: FAIR.x,
      y: FAIR.y,
      r: FAIR.r,
      what: "La Foire aux Mille Ampoules",
    },
    { x: WORM.x, y: WORM.y, r: 640, what: "Le Grand Dormeur" },
    { x: IXCALUNE.x, y: IXCALUNE.y, r: 520, what: "Ixcalune" },
    { x: DISC.x, y: DISC.y, r: 130, what: "Le Disque du Soleil" },
    ...[
      ...Array.from({ length: Math.floor(ALLEY_LONG / 90) }, (_, k) => ({
        ...along(k * 90),
        r: 60,
      })),
      { ...PAGODA, r: 80 },
      { ...GREAT, r: 200 },
      { x: 7500, y: 1846, r: 60 },
      { x: 8340, y: 1300, r: 90 },
    ].map(({ x, y, r }) => ({
      x,
      y,
      r,
      what: "L'Allée des Mille Toriis",
    })),
    { ...MUSEUM_CLEARING, what: MUSEUM.name },
    { ...WING_CLEARING, what: "L'aile des coupes" },
    ...TREASURES.map(({ x, y, name }) => ({ x, y, r: 60, what: name })),
    ...PILLARS.map(({ x, y, r, id }) => ({
      x,
      y,
      r: r + 30,
      what: `piton ${id}`,
    })),
    { x: RELAY.x, y: RELAY.y, r: 300, what: "Le Relais des Quatre Vents" },
    { x: CARGO.x, y: CARGO.y, r: 340, what: "Le Pélican posé" },
    { x: ORGAN.x, y: ORGAN.y, r: 80, what: "L'Orgue de la Côte noire" },
    { x: CANOPY.x + 60, y: CANOPY.y, r: 480, what: "Hautebranche" },
    { x: SUN.x, y: SUN.y, r: 440, what: "Le Grand Planétaire" },
    { x: DAM.x, y: DAM.y, r: 560, what: "Le Grand Barrage" },
    { x: BEACH.x + 200, y: BEACH.y, r: 560, what: "Le Château de sable" },
    { x: PIT.x, y: PIT.y, r: 480, what: "Le Grand Orchestre" },
    {
      ...TREE_CLEARING,
      what: OLD_TREE.name,
    },
    {
      x: SANCTUARY.x,
      y: SANCTUARY.y,
      r: SANCTUARY.reach,
      what: SANCTUARY.name,
    },
    {
      x: TINY_CIRCUIT.x,
      y: TINY_CIRCUIT.y,
      r: Math.hypot(TINY_REACH.u, TINY_REACH.v) / 2,
      what: "circuit miniature",
    },
    {
      x: SCHOOL_SITE.x,
      y: SCHOOL_SITE.y,
      r: SCHOOL_SITE.radius,
      what: "école des armes",
    },
    ...arenas.arenas.map((a) => ({
      x: a.arena.x,
      y: a.arena.y,
      r: a.arena.radius,
      what: `arène ${a.id}`,
    })),
  ];
}
