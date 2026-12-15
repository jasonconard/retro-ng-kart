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
const ARCH_HEIGHT = 58;
/**
 * A teleport pad: its disc's radius; the kart on it within this distance of its centre
 * (map px: the race starts, hub.service.ts); its column of light's height, its color
 */
const PAD_RADIUS = 62;
export const PAD_TRIGGER = 46;
const PAD_COLUMN = 150;
const PAD_COLOR = "#5cffd2";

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
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  /** The pads' time (s): their waves, their columns' bands */
  private readonly padTime = { value: 0 };
  private readonly padColumns: Material[] = [];

  constructor(
    private readonly island: Island,
    nearScene: Scene,
    private readonly farScene: Scene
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
    nearScene.add(this.arches);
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
    let best = Number.POSITIVE_INFINITY;
    let direction: [number, number] = [1, 0];
    let half = ROAD_HALF;
    const info = this.island.info;
    let closest = Number.POSITIVE_INFINITY;
    let fallback: [number, number] = [1, 0];
    for (const [r, road] of info.roads.entries()) {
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

  /** An arch over the road at a site, its name on the sign */
  private arch(site: IslandSite) {
    const road = this.roadAt(site);
    // (the pillars beside the road, as wide as it is)
    const archHalf = Math.max(ARCH_HALF, road.half + 18);
    const builder = new LowPolyBuilder(() => 0, site.x + site.y);
    builder.albedo = true;
    const color = SITE_COLORS[site.kind];
    const stone = "#3b3550";
    for (const side of [-1, 1]) {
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
    builder.box([0, 0, ARCH_HEIGHT - 2], archHalf * 2 + 14, 8, 6, 0, stone);
    const mesh = builder.mesh();
    if (!mesh) {
      return;
    }
    (mesh.material as MeshBasicMaterial).dispose();
    const material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    mesh.material = material;
    this.disposables.push(mesh.geometry, material);

    const group = new Object3D();
    group.add(mesh);
    // The sign: the name, readable both ways
    const sign = this.sign(site.name, color, archHalf);
    if (sign) {
      sign.position.set(0, 0, ARCH_HEIGHT + 12);
      group.add(sign);
    }
    const [dx, dy] = road.direction;
    // (the arch's y along the road, its x across: map y down)
    group.rotation.z = Math.atan2(-dx, -dy);
    // (its exported height: its region may not be loaded yet)
    group.position.set(site.x, -site.y, site.h);
    this.arches.add(group);
  }

  /**
   * A teleport pad at a site: a metal disc ringed with glowing circles (waves running
   * out from its centre, in the shader), three emitters leaning over it, a column of
   * light pulsing up from it (bands rising)
   */
  private pad(site: IslandSite) {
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
      return;
    }
    (mesh.material as MeshBasicMaterial).dispose();
    const padTime = this.padTime;
    const material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
      {
        key: "-pad",
        patch: (shader) => {
          shader.uniforms["uPadTime"] = padTime;
          shader.vertexShader = shader.vertexShader
            .replace("void main() {", "varying vec2 vPadLocal;\nvoid main() {")
            .replace(
              "// HUB_VERTEX",
              "vPadLocal = position.xy;\n// HUB_VERTEX"
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              "void main() {",
              "uniform float uPadTime;\nvarying vec2 vPadLocal;\nvoid main() {"
            )
            .replace(
              "// HUB_ALBEDO",
              `float padWave = 0.5 + 0.5 * sin(length(vPadLocal) * 0.2 - uPadTime * 4.0);
              diffuseColor.rgb *= mix(1.0, 0.5 + 0.8 * padWave, hubGlow);
              // HUB_ALBEDO`
            );
        },
        nodes: hubNodes()?.padLit(padTime),
      }
    );
    mesh.material = material;
    this.disposables.push(mesh.geometry, material);

    // The column of light: fading up, its bands rising
    const column = new CylinderGeometry(
      PAD_RADIUS * 0.8,
      PAD_RADIUS * 0.8,
      PAD_COLUMN,
      sides,
      1,
      true
    );
    column.rotateX(Math.PI / 2);
    column.translate(0, 0, PAD_COLUMN / 2);
    const positions = column.getAttribute("position");
    const shades: number[] = [];
    for (let k = 0; k < positions.count; k++) {
      const t = 1 - positions.getZ(k) / PAD_COLUMN;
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
    this.arches.add(group);
  }

  /**
   * A pad's column of light: its bands rising (uPadTime), on its basic look; its TSL
   * twin on a node renderer (tsl/hub-materials.tsl.ts padColumnMaterial)
   */
  private padColumn(color: Color, padTime: { value: number }): Material {
    const nodes = hubNodes();
    if (nodes) {
      return nodes.padColumn({ color, opacity: 0.4 }, padTime);
    }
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
    light.onBeforeCompile = (shader) => {
      shader.uniforms["uPadTime"] = padTime;
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "varying float vPadZ;\nvoid main() {")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvPadZ = position.z;"
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "void main() {",
          "uniform float uPadTime;\nvarying float vPadZ;\nvoid main() {"
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          diffuseColor.rgb *= 0.4 + 0.6 * (0.5 + 0.5 * sin(vPadZ * 0.12 - uPadTime * 5.0));`
        );
    };
    light.customProgramCacheKey = () => "hub-pad-column";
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
      marker.near.visible = near && distance > BEAM_CLEAR;
      marker.far.visible = !near;
    }
  }

  dispose() {
    for (const marker of this.markers) {
      marker.near.removeFromParent();
      marker.far.removeFromParent();
    }
    this.arches.removeFromParent();
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
