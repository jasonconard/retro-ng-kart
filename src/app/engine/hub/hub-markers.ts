import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearSRGBColorSpace,
  Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Scene,
} from "three";
import { LowPolyBuilder, Vec } from "../world/lowpoly";
import { litByHub } from "./hub-light";
import { hubNodes } from "./hub-node-materials";
import { Island, IslandSite } from "./island";

/**
 * The race entrances seen from afar: an arch over the road at each race and arena (the
 * name on its sign), a teleport pad at the races entered by one (`entry: "pad"`: an
 * interior, as the alien ship), and a column of light above every site (pink: a race,
 * blue: an arena, gold: the village), seen beyond the hills and brighter at night.
 */

export const SITE_COLORS: Record<IslandSite["kind"], string> = {
  race: "#ff4f9a",
  arena: "#45c8ff",
  village: "#ffc94a",
  place: "#9be07a",
};
/** The column of light: its radius, its height (px) */
const BEAM_RADIUS = 16;
const BEAM_HEIGHT = 1600;
/**
 * A column is not drawn with the camera this close to its foot (map px): seen from
 * inside, its additive pink or blue would tint the whole view (the start line of a
 * race entered by its road: the circuit's track looked salmon pink)
 */
const BEAM_CLEAR = BEAM_RADIUS * 3;
/** The arch: its pillars this far from the road's middle, its height (px) */
const ARCH_HALF = 44;
/** The island's roads' half width (chunks.ts) */
const ROAD_HALF = 26;
/** Plus étroit (px), un chemin de maison : jamais la route d'un lieu */
const PATH_HALF = 12;
const ARCH_HEIGHT = 58;
/** The sign's height over a circuit's own arch (px : la Forêt des Champignons, ses
 * branches à 66 px, hub-props.ts CHAMPI.arch.top x 1,5) */
const OWN_ARCH_SIGN = 80;
/**
 * A teleport pad: its disc's radius; the kart on it within this distance of its centre
 * (map px: the race starts, hub.service.ts); its column of light's height, its color
 */
const PAD_RADIUS = 62;
export const PAD_TRIGGER = 46;
const PAD_COLUMN = 150;
const PAD_COLOR = "#5cffd2";
/**
 * The sign over the Vaisseau alien's teleporter (to the Station orbitale): its text
 * (the word « Téléporteur » in the chosen language, then the place's proper name),
 * its colour, its height over the socle (px)
 */
const TELEPORTER_SIGN = "Station orbitale";
const TELEPORTER_COLOR = "#b98cff";
/** The sign over la Station orbitale's teleporter back to the ship */
const STATION_SIGN = "Vaisseau alien";
const TELEPORTER_SIGN_Z = 46;

interface Marker {
  site: IslandSite;
  near: Mesh;
  far: Mesh;
}

export class HubMarkers {
  private readonly markers: Marker[] = [];
  private readonly beamMaterials = new Map<string, MeshBasicMaterial>();
  /** The arches and the pads */
  private readonly arches = new Group();
  /**
   * Those in a volume apart (la Station orbitale's, hidden from the island: its
   * start's arch, its teleporter): drawn only while `apartShown`
   */
  private readonly apart = new Group();
  /** Le plot posé sur l'iris du Vaisseau alien (irisShown) */
  private iris: Object3D | null = null;
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  /** The pads' time (s): their waves, their columns' bands */
  private readonly padTime = { value: 0 };
  private readonly padColumns: Material[] = [];
  /**
   * The tall columns of light (le Vaisseau alien's tractor beam, from the crater up
   * to the ship): their twin in the far pass, drawn there beyond the near range
   */
  private readonly tall: { x: number; y: number; near: Mesh; far: Mesh }[] = [];

  constructor(
    private readonly island: Island,
    nearScene: Scene,
    private readonly farScene: Scene,
    /** « Téléporteur » in the chosen language (the teleporters' signs) */
    teleporterWord = "Téléporteur"
  ) {
    const beam = new CylinderGeometry(
      BEAM_RADIUS,
      BEAM_RADIUS * 0.6,
      BEAM_HEIGHT,
      10,
      1,
      true
    );
    // (upright: the cylinder's axis is its y; bright at the foot, fading upward)
    beam.rotateX(Math.PI / 2);
    beam.translate(0, 0, BEAM_HEIGHT / 2);
    const positions = beam.getAttribute("position");
    const shades: number[] = [];
    for (let k = 0; k < positions.count; k++) {
      const t = 1 - positions.getZ(k) / BEAM_HEIGHT;
      shades.push(t, t, t);
    }
    beam.setAttribute("color", new Float32BufferAttribute(shades, 3));
    this.disposables.push(beam);

    for (const site of island.info.sites) {
      // (a quiet place: no column, found by driving round)
      if (site.quiet) {
        // (a start in the air, le Vaisseau alien's, la Station orbitale's: its arch)
        if (site.archWay) {
          this.arch(site);
        }
        continue;
      }
      const material = this.beamMaterial(site.kind);
      const near = new Mesh(beam, material);
      const far = new Mesh(beam, material);
      for (const mesh of [near, far]) {
        mesh.position.set(site.x, -site.y, site.h);
        mesh.renderOrder = 5;
        mesh.frustumCulled = false;
      }
      nearScene.add(near);
      farScene.add(far);
      this.markers.push({ site, near, far });
      if (site.entry === "pad") {
        this.pad(site);
      } else if (site.kind !== "village" && site.kind !== "place") {
        this.arch(site);
      }
    }
    // Le Vaisseau alien (tools/hub/alien_mothership.py): its tractor beam, a pad in
    // the crater whose column of light reaches the ship's underside; its way down, a
    // pad in the hangar's floor; the sign over the teleporter's socle (off: soon)
    const ship = island.info.mothership;
    if (ship) {
      const [bx, by, bz, under] = ship.beam;
      this.pad({ x: bx, y: by, h: bz }, under - bz);
      const [ix, iy, iz] = ship.iris;
      this.iris = this.pad({ x: ix, y: iy, h: iz }, PAD_COLUMN * 0.6);
      const [tx, ty, tz] = ship.teleporter;
      const sign = this.sign(
        `${teleporterWord} · ${TELEPORTER_SIGN}`,
        TELEPORTER_COLOR,
        26
      );
      if (sign) {
        sign.position.set(tx, -ty, tz + TELEPORTER_SIGN_Z);
        this.arches.add(sign);
      }
    }
    // La Station orbitale (tools/hub/orbital_station.py): its teleporter back to the
    // ship's hangar, a pad and its sign, hidden with the station
    const station = island.info.station;
    if (station) {
      const [sx, sy, sz] = station.teleporter;
      this.pad({ x: sx, y: sy, h: sz }, PAD_COLUMN * 0.6);
      const sign = this.sign(
        `${teleporterWord} · ${STATION_SIGN}`,
        TELEPORTER_COLOR,
        26
      );
      if (sign) {
        sign.position.set(sx, -sy, sz + TELEPORTER_SIGN_Z);
        this.apart.add(sign);
      }
    }
    this.apart.visible = false;
    nearScene.add(this.arches, this.apart);
  }

  /**
   * Le plot de l'iris du vaisseau dessiné : caché tant qu'un rayon porte le kart (il
   * passerait à travers), le trou du sol ouvert sous lui
   */
  set irisShown(shown: boolean) {
    if (this.iris) {
      this.iris.visible = shown;
    }
  }

  /** The markers in a volume apart drawn (the camera in la Station orbitale) */
  set apartShown(shown: boolean) {
    this.apart.visible = shown;
  }

  /** Where a marker at (x, y, h) goes: the station's apart, else with the arches */
  private holder(x: number, y: number, h = 0): Group {
    const station = this.island.info.station;
    if (station) {
      const [x0, y0, x1, y1] = station.box;
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && h >= station.volume[0]) {
        return this.apart;
      }
    }
    return this.arches;
  }

  private beamMaterial(kind: IslandSite["kind"]): MeshBasicMaterial {
    let material = this.beamMaterials.get(kind);
    if (!material) {
      const color = new Color();
      color.setStyle(SITE_COLORS[kind], LinearSRGBColorSpace);
      material = new MeshBasicMaterial({
        color,
        vertexColors: true,
        transparent: true,
        opacity: 0.5,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
        // (additive: both faces in one pass; three.js draws a transparent double-sided
        // material twice a frame otherwise, its shader key rebuilt each time: garbage)
        forceSinglePass: true,
        fog: false,
      });
      this.beamMaterials.set(kind, material);
      this.disposables.push(material);
    }
    return material;
  }

  /**
   * The road's direction at a site (map px): the road going through it rather than one
   * ending there (a crossroads), else the nearest; with no road within 120 px (an
   * arena laid into the island, its site on its floor: Patinoire Glacier, Dojo Sakura),
   * the way in of the nearest road (its spur road's end at the arena's gate)
   */
  private roadAt(site: IslandSite): {
    direction: [number, number];
    half: number;
  } {
    // (its own way: a start in the air, no road there)
    if (site.archWay) {
      const [dx, dy, half] = site.archWay;
      return { direction: [dx, dy], half: half - 18 };
    }
    let best = Number.POSITIVE_INFINITY;
    let direction: [number, number] = [1, 0];
    let half = ROAD_HALF;
    const info = this.island.info;
    let closest = Number.POSITIVE_INFINITY;
    let fallback: [number, number] = [1, 0];
    for (const [r, road] of info.roads.entries()) {
      // (a house's path is no road to a site: tools/hub/house_paths.py)
      if ((info.roadHalves?.[r] ?? ROAD_HALF) < PATH_HALF) {
        continue;
      }
      let nearest = 0;
      let distance = Number.POSITIVE_INFINITY;
      road.forEach(([x, y], k) => {
        const d = Math.hypot(x - site.x, y - site.y);
        if (d < distance) {
          distance = d;
          nearest = k;
        }
      });
      if (distance < closest && road.length > 1) {
        closest = distance;
        const [ax, ay] = road[Math.max(0, nearest - 1)];
        const [bx, by] = road[Math.min(road.length - 1, nearest + 1)];
        const norm = Math.hypot(bx - ax, by - ay) || 1;
        fallback = [(bx - ax) / norm, (by - ay) / norm];
      }
      if (distance > 120) {
        continue;
      }
      const through = nearest > 0 && nearest < road.length - 1;
      // (a road going through wins over a nearer one ending at the site, a circuit's
      // over the island's: its start line)
      const wide = (info.roadHalves?.[r] ?? ROAD_HALF) > ROAD_HALF;
      const score = distance - (through ? 1000 : 0) - (wide ? 2000 : 0);
      if (score < best) {
        best = score;
        const [ax, ay] = road[Math.max(0, nearest - 1)];
        const [bx, by] = road[Math.min(road.length - 1, nearest + 1)];
        const norm = Math.hypot(bx - ax, by - ay) || 1;
        direction = [(bx - ax) / norm, (by - ay) / norm];
        half = info.roadHalves?.[r] ?? ROAD_HALF;
      }
    }
    return {
      direction: best < Number.POSITIVE_INFINITY ? direction : fallback,
      half,
    };
  }

  /**
   * An arch over the road at a site, its name on the sign (`ownArch` : l'arche dessinée
   * par le circuit, la Forêt des Champignons : l'enseigne seule, au-dessus)
   */
  private arch(site: IslandSite) {
    const road = this.roadAt(site);
    // (the pillars beside the road, as wide as it is)
    const archHalf = Math.max(ARCH_HALF, road.half + 18);
    const builder = new LowPolyBuilder(() => 0, site.x + site.y);
    builder.albedo = true;
    const color = SITE_COLORS[site.kind];
    const stone = "#3b3550";
    for (const side of site.ownArch ? [] : [-1, 1]) {
      const x = side * archHalf;
      builder.box([x, 0, 0], 9, 9, ARCH_HEIGHT, 0, stone);
      builder.box([x, 0, ARCH_HEIGHT], 12, 12, 4, 0, stone);
      // (a glowing band up each pillar)
      builder.box(
        [x, 0, ARCH_HEIGHT * 0.15],
        9.6,
        3,
        ARCH_HEIGHT * 0.7,
        0,
        color
      );
    }
    if (!site.ownArch) {
      builder.box([0, 0, ARCH_HEIGHT - 2], archHalf * 2 + 14, 8, 6, 0, stone);
    }
    const group = new Object3D();
    const mesh = site.ownArch ? null : builder.mesh();
    if (!site.ownArch && !mesh) {
      return;
    }
    if (mesh) {
      (mesh.material as MeshBasicMaterial).dispose();
      const material = litByHub(
        new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
      );
      mesh.material = material;
      this.disposables.push(mesh.geometry, material);
      group.add(mesh);
    }
    // The sign: the name, readable both ways (au-dessus des branches de l'arche du
    // circuit : OWN_ARCH_SIGN)
    const sign = this.sign(site.name, color, archHalf);
    if (sign) {
      sign.position.set(
        0,
        0,
        site.signAt?.[2] ?? (site.ownArch ? OWN_ARCH_SIGN : ARCH_HEIGHT + 12)
      );
      group.add(sign);
    }
    const [dx, dy] = site.signAt
      ? [site.signAt[3], site.signAt[4]]
      : road.direction;
    // (the arch's y along the road, its x across: map y down)
    group.rotation.z = Math.atan2(-dx, -dy);
    // (its exported height: its region may not be loaded yet)
    const [x, y] = site.signAt ?? [site.x, site.y];
    group.position.set(x, -y, site.h);
    this.holder(x, y, site.h).add(group);
  }

  /**
   * A teleport pad at a site: a metal disc ringed with glowing circles (waves running
   * out from its centre, in the shader), three emitters leaning over it, a column of
   * light pulsing up from it (bands rising)
   */
  private pad(
    site: Pick<IslandSite, "x" | "y" | "h">,
    columnHeight = PAD_COLUMN
  ): Object3D | null {
    const builder = new LowPolyBuilder(() => 0, site.x + site.y);
    builder.albedo = true;
    const sides = 24;
    const point = (r: number, z: number, i: number): Vec => {
      const a = (i / sides) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    };
    /** A flat ring from r0 to r1 at z (r0 0: a disc) */
    const annulus = (
      r0: number,
      r1: number,
      z: number,
      color: string,
      bright = false
    ) => {
      for (let i = 0; i < sides; i++) {
        const [a, b] = [point(r0, z, i), point(r0, z, i + 1)];
        const [c, d] = [point(r1, z, i + 1), point(r1, z, i)];
        builder.tri(a, c, d, color, true, bright);
        if (r0 > 0) {
          builder.tri(a, b, c, color, true, bright);
        }
      }
    };
    const metal = "#7f8a9c";
    const dark = "#262c3a";
    annulus(0, PAD_RADIUS * 0.9, 0.9, dark);
    annulus(PAD_RADIUS * 0.9, PAD_RADIUS, 2.2, metal);
    for (let i = 0; i < sides; i++) {
      const [a, b] = [point(PAD_RADIUS, -2, i), point(PAD_RADIUS, -2, i + 1)];
      const [c, d] = [point(PAD_RADIUS, 2.2, i + 1), point(PAD_RADIUS, 2.2, i)];
      builder.tri(a, b, c, "#596273", true);
      builder.tri(a, c, d, "#596273", true);
    }
    // The glowing circles, the centre
    annulus(0, 8, 1.2, PAD_COLOR, true);
    for (const r of [20, 35, 50]) {
      annulus(r, r + 3, 1.2, PAD_COLOR, true);
    }
    // The emitters, leaning in over the disc, their tips glowing
    for (let k = 0; k < 3; k++) {
      const i = sides * (0.25 + k / 3);
      builder.prism(
        point(PAD_RADIUS + 6, -2, i),
        point(PAD_RADIUS - 8, 30, i),
        3,
        1.6,
        5,
        "#4b5364"
      );
      builder.blob(point(PAD_RADIUS - 9, 32, i), 3, 3, PAD_COLOR, 0.1, true);
    }
    const mesh = builder.mesh();
    if (!mesh) {
      return null;
    }
    (mesh.material as MeshBasicMaterial).dispose();
    const padTime = this.padTime;
    const material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
      hubNodes()?.padLit(padTime)
    );
    mesh.material = material;
    this.disposables.push(mesh.geometry, material);

    // The column of light: fading up, its bands rising
    const column = new CylinderGeometry(
      PAD_RADIUS * 0.8,
      PAD_RADIUS * 0.8,
      columnHeight,
      sides,
      1,
      true
    );
    column.rotateX(Math.PI / 2);
    column.translate(0, 0, columnHeight / 2);
    const positions = column.getAttribute("position");
    const shades: number[] = [];
    // (a tall one, a tractor beam: bright all the way up, fading at its top only)
    const tall = columnHeight > PAD_COLUMN;
    for (let k = 0; k < positions.count; k++) {
      const up = positions.getZ(k) / columnHeight;
      const t = tall ? 0.75 + 0.25 * (1 - up) : 1 - up;
      shades.push(t, t, t);
    }
    column.setAttribute("color", new Float32BufferAttribute(shades, 3));
    const color = new Color();
    color.setStyle(PAD_COLOR, LinearSRGBColorSpace);
    const light = this.padColumn(color, padTime);
    this.padColumns.push(light);
    this.disposables.push(column, light);
    const beam = new Mesh(column, light);
    beam.renderOrder = 5;

    const group = new Object3D();
    group.add(mesh, beam);
    // (its exported height: its region may not be loaded yet)
    group.position.set(site.x, -site.y, site.h);
    this.holder(site.x, site.y, site.h).add(group);
    if (tall) {
      // (seen from afar too: its twin in the far pass)
      const far = new Mesh(column, light);
      far.renderOrder = 5;
      far.position.set(site.x, -site.y, site.h);
      far.visible = false;
      this.farScene.add(far);
      this.tall.push({ x: site.x, y: site.y, near: beam, far });
    }
    return group;
  }

  /**
   * A pad's column of light: its bands rising (uPadTime), on its basic look (in TSL:
   * tsl/hub-materials.tsl.ts padColumnMaterial)
   */
  private padColumn(color: Color, padTime: { value: number }): Material {
    const nodes = hubNodes();
    if (nodes) {
      return nodes.padColumn({ color, opacity: 0.4 }, padTime);
    }
    // (the TSL materials not installed: its basic look, no bands)
    const light = new MeshBasicMaterial({
      color,
      vertexColors: true,
      transparent: true,
      opacity: 0.4,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      fog: false,
    });
    return light;
  }

  private sign(name: string, color: string, archHalf: number): Object3D | null {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 96;
    const context = canvas.getContext("2d");
    if (!context) {
      return null;
    }
    context.fillStyle = "#1a1530";
    context.fillRect(0, 0, 512, 96);
    context.strokeStyle = color;
    context.lineWidth = 8;
    context.strokeRect(4, 4, 504, 88);
    context.fillStyle = "#ffffff";
    context.textAlign = "center";
    context.textBaseline = "middle";
    let size = 54;
    do {
      context.font = `bold ${size}px sans-serif`;
      size -= 4;
    } while (context.measureText(name.toUpperCase()).width > 470 && size > 20);
    context.fillText(name.toUpperCase(), 256, 50);
    const texture = new CanvasTexture(canvas);
    texture.anisotropy = 4;
    const material = new MeshBasicMaterial({ map: texture, fog: true });
    const geometry = new PlaneGeometry(
      archHalf * 2 + 10,
      (archHalf * 2 + 10) * (96 / 512)
    );
    // (upright, facing along the road; a face each way: readable from both sides)
    geometry.rotateX(Math.PI / 2);
    this.disposables.push(texture, material, geometry);
    const sign = new Object3D();
    const front = new Mesh(geometry, material);
    const back = new Mesh(geometry, material);
    front.position.y = -0.3;
    back.position.y = 0.3;
    back.rotation.z = Math.PI;
    sign.add(front, back);
    return sign;
  }

  /**
   * Each frame: the columns near the camera drawn with the near scene (in front of the
   * ground), the others with the far one; brighter at night, pulsing
   */
  /**
   * The sites' columns of light: none during a race (its own, on its start line, was
   * cut by the ceilings and hid the arch at each lap)
   */
  columnsShown = true;

  update(
    dt: number,
    cameraX: number,
    cameraY: number,
    nearRange: number,
    night: number
  ) {
    this.time += dt;
    const pulse = 0.85 + 0.15 * Math.sin(this.time * 2);
    for (const material of this.beamMaterials.values()) {
      material.opacity = (0.28 + 0.45 * night) * pulse;
    }
    this.padTime.value = this.time;
    for (const material of this.padColumns) {
      material.opacity =
        (0.3 + 0.35 * night) * (0.8 + 0.2 * Math.sin(this.time * 3));
    }
    for (const marker of this.markers) {
      const distance = Math.hypot(
        marker.site.x - cameraX,
        marker.site.y + cameraY
      );
      const near = distance < nearRange;
      marker.near.visible = this.columnsShown && near && distance > BEAM_CLEAR;
      marker.far.visible = this.columnsShown && !near;
    }
    for (const column of this.tall) {
      const near =
        Math.hypot(column.x - cameraX, column.y + cameraY) < nearRange;
      column.near.visible = near;
      column.far.visible = !near;
    }
  }

  dispose() {
    for (const marker of this.markers) {
      marker.near.removeFromParent();
      marker.far.removeFromParent();
    }
    for (const column of this.tall) {
      column.far.removeFromParent();
    }
    this.arches.removeFromParent();
    this.apart.removeFromParent();
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
