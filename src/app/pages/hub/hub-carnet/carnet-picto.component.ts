import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { CarnetPicto } from "../../../engine/hub/carnet/carnet-catalog";

/** The pictos' line drawings (48 × 48, strokes; `fill` the filled bits) */
const PICTOS: Record<CarnetPicto, { lines: string; fill?: string }> = {
  cow: {
    lines:
      "M15 18h20a5 5 0 0 1 5 5v7a3 3 0 0 1-3 3H17a5 5 0 0 1-5-5v-6M5 16h10v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM6 16l-2-5M14 16l2-5M18 33v7M23 33v7M31 33v7M36 33v7M40 22c4 1 4 6 3 10M5 23h10",
    fill: "M22 19h7a3 3 0 0 1-3 5h-3zM31 26a3 3 0 1 1 0.1 0z",
  },
  sheep: {
    lines:
      "M15 20a5 5 0 0 1 8-3a5 5 0 0 1 8 0a5 5 0 0 1 7 4a5 5 0 0 1-1 9a5 5 0 0 1-7 3a5 5 0 0 1-8 0a5 5 0 0 1-7-4a5 5 0 0 1 0-9zM10 20a5 6 0 1 0 0.1 0zM5 21l-2-1M15 21l2-1M19 34v6M25 35v5M31 35v5M36 32v7",
    fill: "M8 25a1.2 1.2 0 1 0 0.1 0z",
  },
  pig: {
    lines:
      "M14 22c2-6 8-9 14-9c8 0 13 5 13 12s-5 11-13 11c-6 0-12-3-14-8M9 21h5v8H9a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2zM19 15l2-6l4 5M20 35v5M35 34v6M41 22c3-1 4-4 2-6c-2 0-2 3 0 3",
    fill: "M10 24h1v2h-1zM18 20a1.3 1.3 0 1 0 0.1 0z",
  },
  gull: {
    lines:
      "M3 19c6-5 13-5 18 2c2-1 4-1 6 0c5-7 12-7 18-2M19 22c1 4 3 6 5 6s4-2 5-6M24 28v3M21 31h6",
  },
  crow: {
    lines:
      "M12 26c0-7 5-12 12-12c5 0 8 3 8 7l6 2l-6 2c-1 6-6 10-12 10l-8 6c0-4 1-7 2-9c-1-2-2-4-2-6zM22 33v7M27 32v8M19 40h12",
    fill: "M30 19a1.2 1.2 0 1 0 0.1 0z",
  },
  sparrow: {
    lines:
      "M13 27c0-7 5-12 11-12s10 4 10 9l5 1l-5 2c-1 6-6 9-12 9h-4l-8 4l3-6c0-2 0-5 0-7zM16 25c4 0 8 2 10 6M22 33v6M27 33v6",
    fill: "M29 20a1.2 1.2 0 1 0 0.1 0z",
  },
  butterfly: {
    lines:
      "M24 17c-3-7-15-10-16-2c-1 6 7 10 16 10c9 0 17-4 16-10c-1-8-13-5-16 2zM24 25c-6 0-12 4-10 9c2 4 8 2 10-4c2 6 8 8 10 4c2-5-4-9-10-9zM24 14v22M24 14c-1-4-4-6-6-7M24 14c1-4 4-6 6-7",
  },
  fish: {
    lines:
      "M5 24c6-8 18-10 28-3l9-6v18l-9-6c-10 7-22 5-28-3zM22 17c2 3 2 11 0 14",
    fill: "M12 21a1.6 1.6 0 1 0 0.1 0z",
  },
  crab: {
    lines:
      "M14 27a10 7 0 1 0 20 0a10 7 0 1 0-20 0zM21 20v-5M27 20v-5M15 24l-6-5M9 19l-3-5M9 19l5-2M33 24l6-5M39 19l3-5M39 19l-5-2M16 31l-6 3M18 33l-5 6M32 31l6 3M30 33l5 6",
    fill: "M20 14a1.5 1.5 0 1 0 0.1 0zM28 14a1.5 1.5 0 1 0 0.1 0z",
  },
  wisp: {
    lines:
      "M24 16c5 0 9 4 9 9s-4 9-9 9s-9-4-9-9s4-9 9-9zM16 31c-4 4-9 5-12 3M15 26c-3 1-6 1-8-1M38 12l2 2M40 22h3M35 36l2 2",
    fill: "M24 21a4 4 0 1 0 0.1 0z",
  },
  // (the animals in their biomes, hub-wildlife.ts)
  squirrel: {
    lines:
      "M31 12a5 5 0 1 0 0.1 0zM33 12l1-4l3 4M27 20c-6 2-9 8-8 14c0 3 2 5 5 5h9c1-2 0-3-2-3M33 22c2 4 2 9-1 13M19 34c-7 0-11-5-11-11c0-6 5-10 10-8c4 2 4 7 0 9M29 26l5 2",
    fill: "M33 15a1.2 1.2 0 1 0 0.1 0z",
  },
  monkey: {
    lines:
      "M24 8a8 8 0 1 0 0.1 0zM16 13a3 3 0 1 0 0 6M32 13a3 3 0 1 1 0 6M20 14c0 5 2 7 4 7s4-2 4-7M19 23c-3 4-3 10 0 14h10c3-4 3-10 0-14M18 27l-7-6M30 27l7-6M29 37c6 2 11-1 11-6c0-4-5-4-5-1",
    fill: "M21 13a1.2 1.2 0 1 0 0.1 0zM27 13a1.2 1.2 0 1 0 0.1 0z",
  },
  crocodile: {
    lines:
      "M3 31c6-2 10-6 16-6h10l15-6l-11 9l11 4h-17c-4 3-10 4-16 3M17 25l2-3l2 3l2-3l2 3M14 34v4M26 34v4M34 23l1 2l2-3M38 21l1 2l2-3",
    fill: "M28 20a1.3 1.3 0 1 0 0.1 0z",
  },
  scorpion: {
    lines:
      "M18 26a6 5 0 1 0 12 0a6 5 0 1 0-12 0zM20 22l-6-6M14 16l-4 1l1-5zM28 22l6-6M34 16l4 1l-1-5zM18 27l-7 2M19 30l-6 5M30 27l7 2M29 30l6 5M24 31c0 6 5 10 10 8c5-2 5-8 0-9l4-2",
  },
  reindeer: {
    lines:
      "M17 25c0-5 3-8 7-8s7 3 7 8c0 7-3 14-7 14s-7-7-7-14zM18 21l-6-2M30 21l6-2M20 17c-2-3-6-4-8-9M14 11l-5 1M15 13l-1-6M28 17c2-3 6-4 8-9M34 11l5 1M33 13l1-6",
    fill: "M22 35h4a2 2 0 0 1-4 0zM20 26a1.2 1.2 0 1 0 0.1 0zM28 26a1.2 1.2 0 1 0 0.1 0z",
  },
  fox: {
    lines:
      "M10 9l6 13c-2 3-2 6 0 9l8 8l8-8c2-3 2-6 0-9l6-13l-10 7h-8zM16 31c3-1 5-3 8-3s5 2 8 3",
    fill: "M22 37l2 2l2-2zM19 24a1.2 1.2 0 1 0 0.1 0zM29 24a1.2 1.2 0 1 0 0.1 0z",
  },
  owl: {
    lines:
      "M14 20c0-7 4-12 10-12s10 5 10 12v10c0 6-4 10-10 10s-10-4-10-10zM14 11l3 3M34 11l-3 3M19 14a4 4 0 1 0 0.1 0zM29 14a4 4 0 1 0 0.1 0zM22 23l2 3l2-3M20 40v3M28 40v3M19 31c2 2 3 2 5 0c2 2 3 2 5 0",
    fill: "M19 16.5a1.5 1.5 0 1 0 0.1 0zM29 16.5a1.5 1.5 0 1 0 0.1 0z",
  },
  frog: {
    lines:
      "M10 28c0-8 6-13 14-13s14 5 14 13c0 6-6 9-14 9s-14-3-14-9zM14 10a4 4 0 1 0 0.1 0zM34 10a4 4 0 1 0 0.1 0zM16 28c5 3 11 3 16 0M12 34l-6 5h8M36 34l6 5h-8",
    fill: "M14 12.5a1.4 1.4 0 1 0 0.1 0zM34 12.5a1.4 1.4 0 1 0 0.1 0z",
  },
  flamingo: {
    lines:
      "M16 24a8 6 0 1 0 16 0a8 6 0 1 0-16 0zM30 20c4-2 5-6 2-9c-3-3-1-7 3-7c3 0 4 2 4 4l-3 2M25 30v13M25 43h4M22 30l-3 6l5 2",
    fill: "M35 6.5a1 1 0 1 0 0.1 0z",
  },
  turtle: {
    lines:
      "M10 30c0-9 6-14 14-14s14 5 14 14zM38 27c3-2 7-1 7 2c0 2-3 3-7 2M14 30l-3 6h5l1-6M33 30l1 6h5l-3-6M10 29l-5 2M18 30l3-7h6l3 7M21 23l-2-6M27 23l2-6",
    fill: "M42 27.5a1 1 0 1 0 0.1 0z",
  },
  lizard: {
    lines:
      "M12 9c0 4 3 6 3 10c0 3 2 5 5 7l8 4c4 2 6 5 6 8c0 3 3 5 7 3M18 24l-7 2l-2 4M24 28l-3 7l-4 1M17 15l6-3l1-4M30 33l6-3l1-4",
    fill: "M12 3l3 3l-3 5l-3-5z",
  },
  ibex: {
    lines:
      "M18 27c0-5 3-8 6-8s6 3 6 8c0 6-2 12-6 12s-6-6-6-12zM20 20c-1-7-6-12-13-13c3 3 5 8 6 13M28 20c1-7 6-12 13-13c-3 3-5 8-6 13M19 24l-5-1M29 24l5-1M24 39v5",
    fill: "M21 27a1.2 1.2 0 1 0 0.1 0zM27 27a1.2 1.2 0 1 0 0.1 0z",
  },
  hare: {
    lines:
      "M31 20a5 5 0 1 0 0.1 0zM29 21l-3-13c2-1 4 0 4 3zM33 21l2-12c2 0 3 2 3 4zM27 29c-7 1-12 5-12 11h20c2-3 1-7-1-9M15 40a3 3 0 1 1-1-5",
    fill: "M33 24a1.1 1.1 0 1 0 0.1 0z",
  },
  parrot: {
    lines:
      "M22 7c6 0 10 4 10 10v8c0 6-3 10-8 12l-6 8v-10c-2-3-3-6-3-10v-8c0-6 3-10 7-10zM15 15c-4 0-6 3-5 6l5-2M24 23c2 3 2 8 0 12M13 40h14",
    fill: "M21 12a1.4 1.4 0 1 0 0.1 0z",
  },
  bat: {
    lines:
      "M24 19c-1-3-3-4-4-7c2 1 3 2 4 2s2-1 4-2c-1 3-3 4-4 7zM21 19c-5-3-12-3-18 2c4 0 5 3 5 6c2-3 5-3 7-1c1-2 3-2 5-1c1 3 2 6 4 8c2-2 3-5 4-8c2-1 4-1 5 1c2-2 5-2 7 1c0-3 1-6 5-6c-6-5-13-5-18-2",
  },
  penguin: {
    lines:
      "M24 6c5 0 8 4 8 9c4 5 5 12 4 18c-1 5-5 9-12 9s-11-4-12-9c-1-6 0-13 4-18c0-5 3-9 8-9zM18 18c-2 6-2 14 1 20M30 18c2 6 2 14-1 20M12 22l-5 10M36 22l5 10M18 42l-3 2h6M30 42l3 2h-6M22 14l2 3l2-3",
    fill: "M20 10a1.1 1.1 0 1 0 0.1 0zM28 10a1.1 1.1 0 1 0 0.1 0z",
  },
  // (Gorge rouage's: a marmot standing up, a dipper on its stone, a falcon gliding)
  marmot: {
    lines:
      "M18 12a6 5 0 1 0 12 0a6 5 0 1 0-12 0zM19 8l-1-3M29 8l1-3M22 15h4M17 20c-2 6-2 14 1 19h12c3-5 3-13 1-19c-2-2-5-3-7-3s-5 1-7 3zM19 24l3 3M29 24l-3 3M18 39l-3 2M30 39l3 2M30 37c5 0 8 2 9 5",
    fill: "M21 11a1.1 1.1 0 1 0 0.1 0zM27 11a1.1 1.1 0 1 0 0.1 0z",
  },
  dipper: {
    lines:
      "M12 26c0-6 5-10 11-10c4 0 7 2 8 5l6 1l-6 2c0 6-5 10-11 10c-5 0-8-4-8-8zM12 24l-5-7M26 24c2 2 2 5 0 7M20 34v4M25 34v4M10 39c4-3 24-3 28 0c-4 4-24 4-28 0z",
    fill: "M28 20a1.1 1.1 0 1 0 0.1 0z",
  },
  falcon: {
    lines:
      "M24 10c2 0 3 2 3 4v14l3 8h-12l3-8v-14c0-2 1-4 3-4zM21 18c-6-1-13 1-18 6c6-1 12 0 18 3M27 18c6-1 13 1 18 6c-6-1-12 0-18 3M23 9l1-2l1 2M20 36l-2 4M28 36l2 4",
    fill: "M22.6 12a0.9 0.9 0 1 0 0.1 0zM25.4 12a0.9 0.9 0 1 0 0.1 0z",
  },
  // (the north mountain's: a yak's shaggy head and horns, a wolf howling, an eagle
  // soaring)
  yak: {
    lines:
      "M17 18c0-3 3-5 7-5s7 2 7 5v8c0 4-3 7-7 7s-7-3-7-7zM17 18c-4 0-8-2-10-6c3 0 6 1 8 3M31 18c4 0 8-2 10-6c-3 0-6 1-8 3M16 24c-2 4-2 10 0 15M32 24c2 4 2 10 0 15M20 39v3M24 38v4M28 39v3M21 29h6",
    fill: "M20.5 21a1.2 1.2 0 1 0 0.1 0zM27.5 21a1.2 1.2 0 1 0 0.1 0z",
  },
  wolf: {
    lines:
      "M28 8l3 6l4 1l-2 5l-5 3l-4 9l2 10h-4l-2-8l-6 2l-2 6h-4l2-8c-3-3-4-7-3-11l-4 1c1-3 3-4 6-4c4-2 8-2 11-1l3-5zM31 14l3-3M10 22c-3 2-4 6-3 9",
    fill: "M30 13a1 1 0 1 0 0.1 0z",
  },
  eagle: {
    lines:
      "M24 13c2 0 3 2 3 4v9l3 7h-12l3-7v-9c0-2 1-4 3-4zM21 19c-6-2-13-1-19 4l4 0l-2 3l5-1l-1 3c4-3 9-4 13-3M27 19c6-2 13-1 19 4l-4 0l2 3l-5-1l1 3c-4-3-9-4-13-3M23 12l1-2l2 1M20 33l-1 5l3-2l2 3l2-3l3 2l-1-5",
    fill: "M22.6 15a0.9 0.9 0 1 0 0.1 0zM25.4 15a0.9 0.9 0 1 0 0.1 0z",
  },
  // (the north-west heights' snow macaque: its round furry head, its face, sitting
  // in the steaming water)
  macaque: {
    lines:
      "M24 8c7 0 11 5 11 11s-4 11-11 11s-11-5-11-11s4-11 11-11zM19 15c2-2 8-2 10 0c2 3 1 9-5 10c-6-1-7-7-5-10zM13 19c-2 0-3 1-3 3s1 3 3 3M35 19c2 0 3 1 3 3s-1 3-3 3M15 29c-3 2-5 6-5 9M33 29c3 2 5 6 5 9M6 38c4-2 8 2 12 0s8-2 12 0s8 2 12 0M18 3c0 2-1 3 0 4M24 2c0 2-1 3 0 4M30 3c0 2-1 3 0 4",
    fill: "M21.4 18a1 1 0 1 0 0.1 0zM26.6 18a1 1 0 1 0 0.1 0z",
  },
  // (la bambouseraie : le panda roux, sa tête ronde masquée et sa queue annelée ; la
  // grue, debout, sa calotte)
  redpanda: {
    lines:
      "M10 20c0-6 5-10 12-10s12 4 12 10s-5 10-12 10s-12-4-12-10zM11 14l-2-6l7 3M33 14l2-6l-7 3M16 22c2 3 10 3 12 0M30 28c6 2 10 6 12 12M34 33l4-2M37 37l4-1",
    fill: "M17 18a1.5 1.5 0 1 0 0.1 0zM27 18a1.5 1.5 0 1 0 0.1 0zM20.5 22h3l-1.5 1.6z",
  },
  // (la toundra : le bœuf musqué de profil, sa toison et ses cornes en crochet ; le
  // lagopède rond, son sourcil)
  muskox: {
    lines:
      "M8 26c0-8 6-13 15-13s15 4 17 11c1 4-1 7-4 8H12c-3 0-4-3-4-6zM40 22c3 0 5 3 5 6s-2 5-5 5M38 18c-3-3-6-2-6 1s3 5 6 4M13 33v8M20 33v8M30 33v8M36 33v8M10 34c2 2 4 2 6 0M24 34c2 2 4 2 6 0",
    fill: "M41 25a1 1 0 1 0 0.1 0z",
  },
  ptarmigan: {
    lines:
      "M10 28c0-8 6-13 14-13s12 5 12 11s-5 10-13 10s-13-3-13-8zM34 17c0-3 2-5 5-5s4 2 4 4l-4 2M10 26l-5-3M18 36v6M26 36v6M15 42h6M23 42h6M37 10c1-1 3-1 4 0",
    fill: "M38 14a1 1 0 1 0 0.1 0z",
  },
  // (la côte de basalte : le macareux dressé, sa grosse tête et son bec en triangle ;
  // le phoque couché, la tête levée, sa queue en palettes)
  puffin: {
    lines:
      "M16 40c-3-6-3-14 1-20c2-3 4-4 6-4M23 16c5 0 8 4 8 8c0 6-2 12-6 16H16M23 16c0-5 3-8 7-8s6 3 6 6M36 13l7 3l-7 3M19 40l-2 4M25 40l2 4M20 26c2 4 3 9 2 13",
    fill: "M30 12a1.3 1.3 0 1 0 0.1 0zM36 13l7 3l-7 3z",
  },
  // (les piliers de grès : le rhinopithèque assis, sa tête ronde, son nez retroussé,
  // sa longue queue ; le goral de profil, ses cornes courtes en arrière)
  goldmonkey: {
    lines:
      "M18 40c-4-3-5-9-3-14c2-4 6-6 10-6s7 3 8 7c1 5 0 10-3 13H18M25 20c-5 0-8-4-8-8s3-7 8-7s8 3 8 7s-3 8-8 8M22 12c2 2 4 2 6 0M15 40c-6 2-9 0-10-4c-1-3 1-6 3-6M20 30l-3 9M30 30l2 9",
    fill: "M22 9a1.2 1.2 0 1 0 0.1 0zM28 9a1.2 1.2 0 1 0 0.1 0z",
  },
  goral: {
    lines:
      "M9 24c0-4 4-6 9-6h12c3 0 5-2 6-5l2-4M38 9l-3-4M38 9c2 0 4 2 5 4l-4 2M9 24c0 4 2 6 5 6h16c2 0 4-2 5-4M14 30v12M19 30v12M26 30v12M31 30v12M9 22l-3-2",
    fill: "M39 12a1 1 0 1 0 0.1 0z",
  },
  yeti: {
    lines:
      "M12 42c-3-6-3-14 0-19c0-9 5-15 12-15s12 6 12 15c3 5 3 13 0 19M12 42h9M27 42h9M12 26c-4 1-6-2-7-6M36 26c4 1 6-2 7-6M17 9l-3-5M31 9l3-5M18 16h12c2 5 0 10-6 10s-8-5-6-10M22 22h4",
    fill: "M21 18a1.2 1.2 0 1 0 0.1 0zM27 18a1.2 1.2 0 1 0 0.1 0z",
  },
  bear: {
    lines:
      "M10 38c-3-9 0-19 9-22c10-3 20 2 21 12c1 4 0 8-1 10M10 38h7l1-6h10l1 6h10M36 18c4-3 8 0 8 4c0 4-4 6-8 5M20 15c-1-4 1-7 4-8c3 1 5 4 4 8M24 7V4",
    fill: "M40 20a1.2 1.2 0 1 0 0.1 0z",
  },
  mammoth: {
    lines:
      "M6 40V24c0-9 7-14 16-14c4 0 7 1 9 3c6-1 10 3 10 9v14c0 3-4 3-4 0M6 40h7v-9h11v9h7V28M31 13c-3 3-4 7-2 11M37 26c1 5 5 8 9 5M12 31l2 4 2-4 2 4 2-4",
    fill: "M35 18a1.3 1.3 0 1 0 0.1 0z",
  },
  phoenix: {
    lines:
      "M24 14c-2-3 0-8 4-8c3 0 5 2 5 5l4 2l-5 1c0 4-3 6-5 9M24 14C18 10 9 9 3 14c3 1 4 3 4 5c3-1 5 0 6 2c3-1 5 0 6 3M27 23c4-3 7-3 9-2c1-2 3-3 6-2c0-3 1-4 4-5M19 24c0 4 3 7 5 9l-6 11M24 33l1 11M24 33l7 10",
    fill: "M29 9a1 1 0 1 0 0.1 0z",
  },
  axolotl: {
    lines:
      "M10 26c0-8 6-13 14-13s14 5 14 13c0 7-6 11-14 11s-14-4-14-11zM12 18L4 11M10 23l-8-2M10 28l-7 4M36 18l8-7M38 23l8-2M38 28l7 4M18 29c3 4 9 4 12 0",
    fill: "M17 22a1.6 1.6 0 1 0 0.1 0zM31 22a1.6 1.6 0 1 0 0.1 0z",
  },
  whale: {
    lines:
      "M4 27c0-8 8-13 17-13c10 0 14 8 21 8c2-2 2-5 0-8c4 0 5 3 5 5c0 8-10 17-24 17C11 36 4 33 4 27zM4 28c8 3 16 3 22 0M18 14c0-4-2-6-5-6M18 14c0-4 2-6 5-6",
    fill: "M12 23a1.3 1.3 0 1 0 0.1 0zM23 18l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3zM32 22l.7 1.5 1.6.2-1.2 1.1.3 1.6-1.4-.8-1.4.8.3-1.6-1.2-1.1 1.6-.2z",
  },
  bamboodragon: {
    lines:
      "M12 44V16c0-6 4-10 10-10h8c5 0 9 3 9 7s-4 6-9 6h-8v25M12 24h10M12 33h10M36 17c4 1 6 4 6 9M30 19c1 4 0 7-3 10M18 7l-4-4M25 6l-1-4",
    fill: "M31 10a1.3 1.3 0 1 0 0.1 0z",
  },
  waterdragon: {
    lines:
      "M6 40c6 4 12 0 12-6s-8-7-8-14c0-8 6-13 14-13h8c5 0 8 3 8 6s-3 6-8 6h-6c-4 0-6 3-4 7c3 5 8 7 8 13M22 8l-5-5M29 7l-3-5M36 18c4 2 6 4 6 8M36 42c2-3 4-3 6 0M24 43c2-3 4-3 6 0",
    fill: "M32 10a1.3 1.3 0 1 0 0.1 0z",
  },
  dino: {
    lines:
      "M4 30c4 5 9 5 13 1c3-4 6-5 8-9c-1-8 3-13 9-13c5 0 9 3 9 7c0 3-3 4-7 4c0 3 0 6-1 9c-1 6-5 10-11 10c-7 0-13-2-20-9M20 39v5M29 38v6M33 27l5 1M27 13l3-6l3 3l4-3l2 5",
    fill: "M36 13a1.3 1.3 0 1 0 0.1 0z",
  },
  seal: {
    lines:
      "M6 36c4-2 8-3 14-3h12c4 0 7-2 8-6c1-4 0-8-3-9s-6 1-7 5c-1 3-3 5-7 6M6 36l-3-4M6 36l-3 4M20 33c1 3 3 5 6 5M44 20l3-1M44 23l3 1",
    fill: "M38 21a1.2 1.2 0 1 0 0.1 0z",
  },
  crane: {
    lines:
      "M14 26a9 6 0 1 0 18 0a9 6 0 1 0-18 0zM29 22c2-4 2-9 0-13c-1-2 0-4 2-4s3 2 2 4l8 2l-8 1M14 26l-8 4l9 1M22 32v11M26 32v11M20 43h4M24 43h4",
    fill: "M30 4h3v2h-3z",
  },
  // (Gorge rouage's airship: its envelope and bands, its fins, its gondola hung under)
  airship: {
    lines:
      "M10 18a15 8 0 1 0 30 0a15 8 0 1 0-30 0zM19 10.6v14.8M30 10.8v14.4M11 15l-6-5v6M11 21l-6 5v-6M5 13v10M20 26l1 6M30 26l-1 6M18 32h14l-2 5h-10z",
    fill: "M21 33.5h2v2h-2zM25 33.5h2v2h-2z",
  },
  // (the south-west's Mars: a little robot on its six wheels, a jerboa sitting up)
  marsbot: {
    lines:
      "M12 26h24v7h-24zM10 24h28M30 24v-8M26 10h9v6h-9zM15 37a3 3 0 1 0 0.1 0zM24 37a3 3 0 1 0 0.1 0zM33 37a3 3 0 1 0 0.1 0zM15 24l-3-12",
    fill: "M28.5 12.2h1.6v1.6h-1.6zM31.5 12.2h1.6v1.6h-1.6zM11.4 11a1 1 0 1 0 0.1 0z",
  },
  jerboa: {
    lines:
      "M22 20a6 7 0 1 0 0.1 0zM24 14a4 4 0 1 0 0.1 0zM22 11l-2-8l4 6M26 11l2-8l-1 7M19 33l-2 8h6M26 33l1 8h6M17 30c-6 2-10 6-12 12M5 42l-2 3",
    fill: "M24.5 13a0.9 0.9 0 1 0 0.1 0z",
  },
  // (the open lands' guinguette lake: a mallard floating on the ripples)
  duck: {
    lines:
      "M8 30c0-5 6-8 14-8h8c0-6 3-10 8-10s7 3 7 6l4 1l-4 2c-1 3-3 5-6 6c1 2 2 3 2 5c0 4-7 7-16 7s-17-3-17-9zM14 27c4 2 9 2 13 0M5 41c4-2 8-2 12 0s8 2 12 0s8-2 12 0",
    fill: "M38.5 16a1.2 1.2 0 1 0 0.1 0z",
  },
  // (the poorest biomes': a pigeon pecking, a fire salamander from above, a giant
  // snail and its eye stalks)
  pigeon: {
    lines:
      "M12 30c0-7 6-12 14-12c3 0 5-4 9-4c4 0 6 3 6 6l5 2l-5 1c0 3-2 5-5 6c-1 6-7 10-14 10h-4l-10 3l4-6c0-2 0-4 0-6zM16 27c5 0 10 2 13 6M24 37v5M30 36v6M20 42h14",
    fill: "M36.5 18a1.2 1.2 0 1 0 0.1 0z",
  },
  salamander: {
    lines:
      "M24 4c3 0 5 3 5 6c0 2-1 3-2 4v12c0 4-1 7-3 9c-3 3-3 6-1 9M21 14c-1-1-2-2-2-4c0-3 2-6 5-6M21 14v12c0 4 1 7 3 9M21 16l-7-3l-2 3M27 16l7-3l2 3M21 27l-7 3l-2-2M27 27l7 3l2-2",
    fill: "M22 9a1.4 1.4 0 1 0 0.1 0zM26 9a1.4 1.4 0 1 0 0.1 0zM23 19h2v3h-2zM23 25h2v3h-2z",
  },
  snail: {
    lines:
      "M4 38h32c3 0 5-2 6-5l2-7M42 26l-3-10M44 26l3-9M20 34a11 11 0 1 1 0.1 0M20 30a6 6 0 1 1-0.1 0M20 27a2.5 2.5 0 1 1 0.1 0",
    fill: "M39 16a1.4 1.4 0 1 0 0.1 0zM47 17a1.4 1.4 0 1 0 0.1 0z",
  },
  // (the mushroom forest's treant: its crown, a mushroom on top, its arms, its
  // root-legs)
  treant: {
    lines:
      "M17 16a8 6 0 0 1 14 0M18 16v14M30 16v14M18 20l-8 6l-1 6M30 20l8 6l1 6M18 30l-3 11l-4 1M15 41l2 1M30 30l3 11l4 1M33 41l-2 1M24 10V6M19 6c0-4 10-4 10 0z",
    fill: "M21 21h2v2h-2zM25 21h2v2h-2z",
  },
};

/** An animal's picto (the notebook's Faune tab): white lines, a few filled bits */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-carnet-picto",
  template: `
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true">
      <path
        class="lines"
        [attr.d]="shape().lines" />
      @if (shape().fill; as fill) {
        <path
          class="fill"
          [attr.d]="fill" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      width: 1em;
      height: 1em;
    }
    svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .lines {
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .fill {
      fill: currentColor;
    }
  `,
})
export class CarnetPictoComponent {
  readonly picto = input.required<CarnetPicto>();
  readonly shape = computed(() => PICTOS[this.picto()]);
}
