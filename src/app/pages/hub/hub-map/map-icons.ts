import type { PoiKind } from "./map-poi";

/** Les points de la grande carte et de la minimap : leur icône, leur couleur */

/** The kinds' icons (24×24, stroked) */
export const POI_ICONS: Record<PoiKind, string> = {
  todo: "M5 21V4M5 4h12l-2 4 2 4H5",
  won: "M5 12l5 5 9-10",
  friend:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  circuit: "M6 21V4M6 4h11l-2.5 4L17 12H6",
  arena: "M4 4l11 11M20 4L9 15M6 16l-2 4M18 16l2 4M5 13l6 6M19 13l-6 6",
  school:
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 12h.01",
  relay:
    "M12 12v9M9 21h6M8.5 15.5l7-7M15.5 15.5l-7-7M12 12a1 1 0 1 0 0-2 1 1 0 0 0 0 2M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14",
  boss: "M12 3a7 7 0 0 0-7 7c0 2.6 1.4 4.3 3 5.3V19h8v-3.7c1.6-1 3-2.7 3-5.3a7 7 0 0 0-7-7M9 11h.01M15 11h.01M10 19v2M14 19v2",
  place: "M3 21h18M5 21v-9M10 21v-9M14 21v-9M19 21v-9M2 10l10-6 10 6z",
  town: "M3 11l9-7 9 7M5 10v11h14V10M10 21v-6h4v6",
  port: "M12 8v13M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M5 13a7 7 0 0 0 14 0M8 11h8",
  bridge: "M2 17h20M4 17v-4a8 8 0 0 1 16 0v4M8 17v-6M16 17v-6M12 17V9",
  nature: "M2 20h20M3 20l6-11 4 6M11 20l5-9 6 9",
  sky: "M7 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.3 1.2A3.5 3.5 0 0 1 17.5 18z",
  deep: "M12 3v12M7 10l5 5 5-5M3 20c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0",
  // (une gemme sur son socle)
  museum: "M8 3h8l3 4-7 8-7-8zM5 7h14M12 15V7M7 18h10M5 21h14",
  // (un étal et son auvent)
  shop: "M4 4h16l1.5 6h-19zM5 10v11h14V10M9 21v-6h6v6",
  cup: "M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v2a4 4 0 0 0 4 4M17 5h4v2a4 4 0 0 1-4 4M12 15v4M8 21h8",
};

/** Leur couleur (la même que `$kinds`, hub-map.component.scss) */
export const POI_COLORS: Record<PoiKind, string> = {
  todo: "#8a5bff",
  won: "#2ba567",
  friend: "#ff8000",
  circuit: "#ff4f7b",
  arena: "#35d6ff",
  boss: "#ff4a1f",
  school: "#e8732c",
  relay: "#7a6cff",
  place: "#1f86c9",
  town: "#ffc83d",
  port: "#2ec4b6",
  bridge: "#b59a78",
  nature: "#5bc94f",
  sky: "#6fb7ff",
  deep: "#1d3f8f",
  museum: "#c8327d",
  shop: "#d9822b",
  cup: "#ff4fae",
};
