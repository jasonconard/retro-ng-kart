import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Scene,
} from "three";
import { LowPolyBuilder } from "../world/lowpoly";
import { litByHub } from "./hub-light";
import { Island, IslandSite } from "./island";

/**
 * The race entrances seen from afar: an arch over the road at each race and arena (the
 * name on its sign), and a column of light above every site (pink: a race, blue: an
 * arena, gold: the village), seen beyond the hills and brighter at night.
 */

const COLORS: Record<IslandSite["kind"], string> = {
  race: "#ff4f9a",
  arena: "#45c8ff",
  village: "#ffc94a",
};
/** The column of light: its radius, its height (px) */
const BEAM_RADIUS = 16;
const BEAM_HEIGHT = 1600;
/** The arch: its pillars this far from the road's middle, its height (px) */
const ARCH_HALF = 44;
/** The island's roads' half width (chunks.ts) */
const ROAD_HALF = 26;
const ARCH_HEIGHT = 58;

interface Marker {
  site: IslandSite;
  near: Mesh;
  far: Mesh;
}

export class HubMarkers {
  private readonly markers: Marker[] = [];
  private readonly beamMaterials = new Map<string, MeshBasicMaterial>();
  private readonly arches = new Group();
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;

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
      if (site.kind !== "village") {
        this.arch(site);
      }
    }
    nearScene.add(this.arches);
  }

  private beamMaterial(kind: IslandSite["kind"]): MeshBasicMaterial {
    let material = this.beamMaterials.get(kind);
    if (!material) {
      const color = new Color();
      color.setStyle(COLORS[kind], LinearSRGBColorSpace);
      material = new MeshBasicMaterial({
        color,
        vertexColors: true,
        transparent: true,
        opacity: 0.5,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
      });
      this.beamMaterials.set(kind, material);
      this.disposables.push(material);
    }
    return material;
  }

  /**
   * The road's direction at a site (map px): the road going through it rather than one
   * ending there (a crossroads), else the nearest
   */
  private roadAt(site: IslandSite): {
    direction: [number, number];
    half: number;
  } {
    let best = Number.POSITIVE_INFINITY;
    let direction: [number, number] = [1, 0];
    let half = ROAD_HALF;
    const info = this.island.info;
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
    return { direction, half };
  }

  /** An arch over the road at a site, its name on the sign */
  private arch(site: IslandSite) {
    const road = this.roadAt(site);
    // (the pillars beside the road, as wide as it is)
    const archHalf = Math.max(ARCH_HALF, road.half + 18);
    const builder = new LowPolyBuilder(() => 0, site.x + site.y);
    builder.albedo = true;
    const color = COLORS[site.kind];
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
    for (const marker of this.markers) {
      const near =
        Math.hypot(marker.site.x - cameraX, marker.site.y + cameraY) <
        nearRange;
      marker.near.visible = near;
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
