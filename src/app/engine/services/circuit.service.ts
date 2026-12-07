import { Injectable, inject } from "@angular/core";
import {
  BuildingFacade,
  Circuit,
  CircuitWeather,
  FacadeFit,
} from "../models/circuit";
import { Rect } from "../models/challenge";
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  NearestFilter,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  Texture,
  TextureLoader,
} from "three";
import { forkJoin, Observable, of } from "rxjs";
import { Building } from "../models/building";
import { Observer } from "rxjs";
import { ItemType, MoveType } from "../models/item";
import { RequestService } from "./request.service";
import { CircuitLink } from "../models/gameData";
import { map, switchMap } from "rxjs/operators";
import { CircuitSprite } from "../models/circuitSprite";
import {
  applyLightmap,
  computeLightmap,
  GroundLight,
  sampleLight,
} from "../world/lightmap";
import { computeWaterMap } from "../world/water";
import { Glows } from "../world/glows";
import { Terrain, TERRAIN_CELL } from "../world/terrain";
import { facadeRepeats, roofRepeats } from "../world/facade";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
const degToRad = MathUtils.degToRad;

/** Texture pixels per map pixel on the buildings' walls */
const FACADE_PPU = 2;
/** Light of the buildings' walls (their windows give their own light) */
const FACADE_LIGHT = 0.85;
const ROOF_COLOR = 0x0b_0a_12;
/** Light of the roofs' textures: in the shade of the night sky */
const ROOF_LIGHT = 0.7;
/** Barriers' faces (+x, -x, +y, -y, top, bottom): the relief reads better */
const BARRIER_FACE_SHADES = [0.8, 0.8, 0.7, 0.7, 1, 0.5];
/** The road blocks closing the paths in a challenge */
const CLOSURE_TEXTURE = "assets/img/sprites/road-block.png";
const CLOSURE_HEIGHT = 9;
/** Light of the lamps' sprites themselves (they give the light) */
const LAMP_LIGHT = 0.95;

@Injectable({
  providedIn: "root",
})
export class CircuitService {
  private requestService = inject(RequestService);

  public circuits: CircuitLink[] = [];
  public currentCircuit: Circuit = null;
  /** Weather of the race when it isn't the circuit's (a challenge), null: dry */
  public weatherOverride: CircuitWeather | null | undefined = undefined;
  /** Walls added by a challenge (its zone's closed paths) */
  public closures: Rect[] = [];

  /** Weather of the current race */
  public get weather(): CircuitWeather | null | undefined {
    return this.weatherOverride === undefined
      ? this.currentCircuit?.weather
      : this.weatherOverride;
  }

  /** The circuits loaded, by id: what is computed for each is kept (grounds, light...) */
  private readonly loaded = new Map<string, Circuit>();

  /** Makes a circuit the current one, its data loaded the first time */
  public selectCircuit(id: string): Observable<Circuit> {
    const cached = this.loaded.get(id);
    if (cached) {
      this.currentCircuit = cached;
      return of(cached);
    }
    const link = this.circuits.find((circuit) => circuit.id === id);
    if (!link) {
      throw new Error(`Unknown circuit: ${id}`);
    }
    return this.loadCircuitData(link.link).pipe(
      map((circuit) => {
        this.loaded.set(id, circuit);
        this.currentCircuit = circuit;
        return circuit;
      })
    );
  }

  public loadCircuitData(link: string): Observable<Circuit> {
    return this.requestService.getJson<Circuit>(link).pipe(
      map((circuit) => {
        // The JSON gives the enums by name
        circuit.items.forEach((item) => {
          item.move.type =
            MoveType[item.move.type as unknown as keyof typeof MoveType];
          item.type =
            ItemType[
              (
                item.type as unknown as string
              ).toLowerCase() as keyof typeof ItemType
            ];
          item.pos.y = -item.pos.y;
          if (item.move) {
            item.move.i = 0;
            item.move.sense = false;

            if (item.move.path) {
              item.move.path.forEach((path) => {
                path.y = -path.y;
              });
            }

            if (item.move.goY) {
              item.move.goY = -item.move.goY;
            }
          }
        });
        return circuit;
      })
    );
  }

  public getGroundValue(x: number, y: number) {
    if (this.closures.length > 0 && this.isClosed(x, y)) {
      return 0;
    }
    if (
      this.currentCircuit &&
      this.currentCircuit.mapGrounds.length > 0 &&
      x &&
      y
    ) {
      // (out of the map: a wall)
      return (
        this.currentCircuit.mapGrounds[Math.round(x)]?.[Math.round(y)] ?? 0
      );
    } else {
      return 0;
    }
  }

  /** Grip of the ground at a map position (0..1: 1 dry, less on ice), the circuit's own */
  public gripAt(x: number, y: number): number {
    const circuit = this.currentCircuit;
    const grip = circuit?.gripGrounds;
    if (!grip) {
      return 1;
    }
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= circuit.width || py >= circuit.height) {
      return 1;
    }
    return grip[py * circuit.width + px] / 255;
  }

  /** The grounds' green channel (the grip), row by row */
  private static readGrip(image: HTMLImageElement): Uint8Array {
    const pixels = CircuitService.readPixels(image);
    const grip = new Uint8Array(image.width * image.height);
    for (let i = 0; i < grip.length; i++) {
      grip[i] = pixels[i * 4 + 1];
    }
    return grip;
  }

  /** In a closure of the challenge (a wall) */
  private isClosed(x: number, y: number): boolean {
    return this.closures.some(
      ([cx, cy, width, height]) =>
        x >= cx && x < cx + width && y >= cy && y < cy + height
    );
  }

  /** Is there water at this map position (the karts fall in)? */
  public isWater(x: number, y: number): boolean {
    const circuit = this.currentCircuit;
    const water = circuit?.waterMap;
    if (!water) {
      return false;
    }
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= circuit.width || py >= circuit.height) {
      return false;
    }
    return water[py * circuit.width + px] === 1;
  }

  /** Light (r, g, b, 0..1) at a map position; full light without lighting */
  public lightAt(
    x: number,
    y: number,
    out: [number, number, number]
  ): [number, number, number] {
    const lightmap = this.currentCircuit?.lightmap;
    if (!lightmap) {
      out[0] = out[1] = out[2] = 1;
      return out;
    }
    return sampleLight(lightmap, x, y, out);
  }

  public loadBuildings(): Observable<Building[]> {
    const facades = this.currentCircuit.facades ?? {};
    const urls = new Set<string>();
    for (const facade of Object.values(facades)) {
      for (const url of [facade.wall, facade.ground, facade.end, facade.roof]) {
        if (url) {
          urls.add(url);
        }
      }
    }
    if (urls.size === 0) {
      return this.buildBuildings(new Map());
    }
    return forkJoin(
      [...urls].map((url) =>
        CircuitService.loadTexture(url).pipe(
          map((tex) => [url, tex] as [string, Texture])
        )
      )
    ).pipe(switchMap((entries) => this.buildBuildings(new Map(entries))));
  }

  private static loadTexture(url: string): Observable<Texture> {
    return new Observable<Texture>((observer) => {
      new TextureLoader().load(
        url,
        (tex) => {
          tex.magFilter = NearestFilter;
          tex.minFilter = NearestFilter;
          tex.wrapS = RepeatWrapping;
          tex.wrapT = RepeatWrapping;
          observer.next(tex);
          observer.complete();
        },
        undefined,
        () => observer.error(`ERR_LOAD_TEXTURE ${url}`)
      );
    });
  }

  /**
   * A wall of a building (on the ground, facing out): the texture repeated as the fit
   * says (see facadeRepeats), from z0 to z0 + height. alongY: the wall runs along the
   * y axis; mirror: flip the texture (the plane's back faces out).
   */
  private static buildWall(
    material: MeshBasicMaterial,
    texture: Texture,
    width: number,
    height: number,
    z0: number,
    alongY: boolean,
    fit?: FacadeFit,
    mirror = false
  ): Mesh {
    const geometry = new PlaneGeometry(width, height);
    const image = texture.image as { width: number; height: number };
    const [repeatX, repeatY] = facadeRepeats(
      width,
      height,
      image.width,
      image.height,
      FACADE_PPU,
      fit
    );
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) {
      const u = mirror ? 1 - uv.getX(i) : uv.getX(i);
      uv.setXY(i, u * repeatX, uv.getY(i) * repeatY);
    }
    geometry.rotateX(Math.PI / 2);
    if (alongY) {
      geometry.rotateZ(Math.PI / 2);
    }
    geometry.translate(0, 0, z0 + height / 2);
    return new Mesh(geometry, material);
  }

  /**
   * The top of a building: the roof texture (its width along the building's longer
   * side, fitted by roofFit or fit, see roofRepeats), or the flat dark color
   */
  private static buildRoof(
    building: Building,
    facade: BuildingFacade,
    material: MeshBasicMaterial,
    texture?: Texture
  ): Mesh {
    const geometry = new PlaneGeometry(building.sizeX, building.sizeY);
    if (texture) {
      const image = texture.image as { width: number; height: number };
      const alongY = building.sizeY > building.sizeX;
      const [repeatX, repeatY] = roofRepeats(
        alongY ? building.sizeY : building.sizeX,
        alongY ? building.sizeX : building.sizeY,
        image.width,
        image.height,
        FACADE_PPU,
        facade.roofFit ?? facade.fit
      );
      const uv = geometry.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i);
        const v = uv.getY(i);
        // (along y: the texture turned a quarter)
        uv.setXY(i, (alongY ? v : u) * repeatX, (alongY ? 1 - u : v) * repeatY);
      }
    }
    return new Mesh(geometry, material);
  }

  /**
   * A building with textured walls: shops along the bottom, floors above, a roof.
   * With a fit, the short sides show the end texture (if any) and no wall is mirrored.
   */
  private buildFacadeBuilding(
    building: Building,
    textures: Map<string, Texture>,
    materials: Map<string, MeshBasicMaterial>
  ): Object3D {
    const facade = this.currentCircuit.facades[building.facade];
    const material = (url: string, light = FACADE_LIGHT) => {
      const key = `${url}|${light}`;
      let mat = materials.get(key);
      if (!mat) {
        mat = new MeshBasicMaterial({
          map: textures.get(url),
          color: new Color(light, light, light),
          side: DoubleSide,
        });
        materials.set(key, mat);
      }
      return mat;
    };

    // (the visible part of the former boxes: centered on the ground)
    const height = building.height / 2;
    const group = new Object3D();
    const fit = facade.fit;
    const groundTex = facade.ground ? textures.get(facade.ground) : null;
    const groundHeight = groundTex
      ? Math.min(
          height,
          (groundTex.image as { height: number }).height / FACADE_PPU
        )
      : 0;
    // The short sides (none on a square); mirror: the plane's back faces out
    const endX = building.sizeY > building.sizeX;
    const endY = building.sizeX > building.sizeY;
    const { sizeX, sizeY } = building;
    const walls = [
      {
        width: sizeX,
        x: 0,
        y: sizeY / 2,
        alongY: false,
        end: endX,
        mirror: true,
      },
      {
        width: sizeX,
        x: 0,
        y: -sizeY / 2,
        alongY: false,
        end: endX,
        mirror: false,
      },
      {
        width: sizeY,
        x: sizeX / 2,
        y: 0,
        alongY: true,
        end: endY,
        mirror: false,
      },
      {
        width: sizeY,
        x: -sizeX / 2,
        y: 0,
        alongY: true,
        end: endY,
        mirror: true,
      },
    ];
    for (const wall of walls) {
      const parts: Mesh[] = [];
      const mirror = fit !== undefined && wall.mirror;
      const face = (url: string, faceHeight: number, z0: number) =>
        CircuitService.buildWall(
          material(url),
          textures.get(url),
          wall.width,
          faceHeight,
          z0,
          wall.alongY,
          fit,
          mirror
        );
      if (facade.end && wall.end) {
        parts.push(face(facade.end, height, 0));
      } else {
        if (groundTex) {
          parts.push(face(facade.ground, groundHeight, 0));
        }
        if (height > groundHeight) {
          parts.push(face(facade.wall, height - groundHeight, groundHeight));
        }
      }
      for (const part of parts) {
        part.position.set(wall.x, wall.y, 0);
        group.add(part);
      }
    }

    let roofMaterial = materials.get("roof");
    if (!roofMaterial) {
      roofMaterial = new MeshBasicMaterial({
        color: ROOF_COLOR,
        side: DoubleSide,
      });
      materials.set("roof", roofMaterial);
    }
    const roof = CircuitService.buildRoof(
      building,
      facade,
      facade.roof ? material(facade.roof, ROOF_LIGHT) : roofMaterial,
      facade.roof ? textures.get(facade.roof) : undefined
    );
    roof.position.z = height;
    group.add(roof);
    return group;
  }

  private buildBuildings(
    textures: Map<string, Texture>
  ): Observable<Building[]> {
    const materials = new Map<string, MeshBasicMaterial>();
    return new Observable<Building[]>((observer: Observer<Building[]>) => {
      this.currentCircuit.buildings.forEach((building) => {
        if (building.facade && this.currentCircuit.facades?.[building.facade]) {
          building.obj = this.buildFacadeBuilding(
            building,
            textures,
            materials
          );
          building.obj.position.x = building.x;
          building.obj.position.y = -building.y;
          return;
        }

        const geometry = new BoxGeometry(
          building.sizeX,
          building.sizeY,
          building.height
        );
        const material = new MeshPhongMaterial({
          color: building.color,
          polygonOffset: true,
          polygonOffsetFactor: 1, // positive value pushes polygon further away
          polygonOffsetUnits: 1,
        });

        material.transparent = building.opacity < 1;
        material.opacity = building.opacity;

        building.obj = new Mesh(geometry, material);

        const geo = new EdgesGeometry(geometry); // or WireframeGeometry
        const mat = new LineBasicMaterial({
          color: building.color,
          linewidth: 4,
        });
        const wireframe = new LineSegments(geo, mat);
        building.obj.add(wireframe);

        building.obj.position.x = building.x;
        building.obj.position.y = -building.y;
      });

      observer.next(this.currentCircuit.buildings);
      observer.complete();
    });
  }

  public loadSprites(): Observable<CircuitSprite[]> {
    const spritesKeys = Object.keys(this.currentCircuit.sprites ?? {});
    // (forkJoin of nothing completes without emitting)
    if (spritesKeys.length === 0) {
      return of([]);
    }
    return forkJoin(
      spritesKeys.map((spriteKey) => {
        const sprite = this.currentCircuit.sprites[spriteKey];

        const loader = new TextureLoader();
        return new Observable<CircuitSprite>(
          (observer: Observer<CircuitSprite>) => {
            loader.load(sprite.texfile, (spriteTex) => {
              if (spriteTex) {
                spriteTex.magFilter = NearestFilter;
                spriteTex.minFilter = NearestFilter;
                const texMaterial = new MeshBasicMaterial({
                  map: spriteTex,
                  side: DoubleSide,
                });

                texMaterial.transparent = true;
                // The transparent pixels hide nothing behind (e.g. the lamps' glows)
                texMaterial.alphaTest = 0.5;
                const texGeometry = new PlaneGeometry(
                  sprite.width,
                  sprite.height,
                  1,
                  1
                );

                const plane = new Mesh(texGeometry, texMaterial);
                plane.position.x = 0;
                plane.position.y = 0;
                plane.position.z = 0;

                plane.rotation.x = Math.PI / 2;

                sprite.obj = plane;

                const source = this.currentCircuit.lighting?.lights.find(
                  (light) => light.sprite === spriteKey
                );
                const light: [number, number, number] = [1, 1, 1];
                sprite.positions.forEach((position) => {
                  position.obj = sprite.obj.clone();
                  position.obj.position.set(
                    position.x,
                    -position.y,
                    sprite.height / 2 + this.heightAt(position.x, position.y)
                  );
                  if (position.ry) {
                    position.obj.rotation.y = position.ry;
                  }
                  if (this.currentCircuit.lightmap) {
                    // Lit where it stands (the lamps give the light: bright)
                    const mat = texMaterial.clone();
                    if (source) {
                      mat.color.setScalar(LAMP_LIGHT);
                    } else {
                      this.lightAt(position.x, position.y, light);
                      mat.color.setRGB(light[0], light[1], light[2]);
                    }
                    (position.obj as Mesh).material = mat;
                  }
                });

                observer.next(sprite);
                observer.complete();
              }
            });
          }
        );
      })
    );
  }

  /**
   * The barriers in relief, all in one mesh (one draw call), lit where they stand.
   * Null without barriers.
   */
  public loadBarriers(): Observable<Mesh | null> {
    const barriers = this.currentCircuit.barriers;
    if (!barriers?.rects.length) {
      return of(null);
    }
    return CircuitService.loadTexture(barriers.texture).pipe(
      map((texture) =>
        this.buildBarrierMesh(
          texture,
          barriers.rects,
          barriers.height,
          barriers.minLight ?? 0
        )
      )
    );
  }

  /** The closures of a challenge in relief (road blocks), null without them */
  public loadClosures(): Observable<Mesh | null> {
    if (this.closures.length === 0) {
      return of(null);
    }
    return CircuitService.loadTexture(CLOSURE_TEXTURE).pipe(
      map((texture) =>
        this.buildBarrierMesh(texture, this.closures, CLOSURE_HEIGHT, 0.9)
      )
    );
  }

  /** Boxes repeating the texture, all in one mesh (one draw call), lit where they stand */
  private buildBarrierMesh(
    texture: Texture,
    rects: Rect[],
    height: number,
    minLight: number
  ): Mesh {
    const image = texture.image as { width: number; height: number };
    const light: [number, number, number] = [1, 1, 1];
    const geometries = rects.map(([x, y, width, depth]) => {
      // From the lowest ground under it (no gap on a slope), `height` above the
      // highest
      const ground = this.groundRange(x, y, width, depth);
      const boxHeight = ground.max + height - ground.min;
      const geometry = CircuitService.buildBarrier(
        width,
        depth,
        boxHeight,
        image.width,
        image.height
      );
      geometry.translate(
        x + width / 2,
        -(y + depth / 2),
        ground.min + boxHeight / 2
      );
      this.lightAt(x + width / 2, y + depth / 2, light);
      const count = geometry.getAttribute("position").count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        // (4 vertices per face: the sides are a bit darker than the top)
        const shade = BARRIER_FACE_SHADES[Math.floor(i / 4)];
        colors[i * 3] = Math.max(minLight, light[0]) * shade;
        colors[i * 3 + 1] = Math.max(minLight, light[1]) * shade;
        colors[i * 3 + 2] = Math.max(minLight, light[2]) * shade;
      }
      geometry.setAttribute("color", new BufferAttribute(colors, 3));
      return geometry;
    });
    const merged = mergeGeometries(geometries);
    for (const geometry of geometries) {
      geometry.dispose();
    }
    return new Mesh(
      merged,
      new MeshBasicMaterial({ map: texture, vertexColors: true })
    );
  }

  /**
   * The raised parts of the map, all in one mesh, textured with the (lit) map: the top
   * shows the map where it stands, the sides stretch its edge pixels. Null without
   * reliefs. Call once the circuit is loaded.
   */
  public buildReliefs(): Mesh | null {
    const circuit = this.currentCircuit;
    const reliefs = circuit.reliefs;
    if (!reliefs?.rects.length || !circuit.three?.tex) {
      return null;
    }
    const { width: mapWidth, height: mapHeight } = circuit;
    const geometries = reliefs.rects.map(([x, y, width, depth]) => {
      // Top: `height` above `base` (all the boxes level) or the highest ground under
      // the box; bottom: the lowest ground under it (no gap on a slope)
      const ground = this.groundRange(x, y, width, depth);
      const top = (reliefs.base ?? ground.max) + reliefs.height;
      const bottom = Math.min(ground.min, top - reliefs.height);
      const geometry = new BoxGeometry(width, depth, top - bottom);
      geometry.translate(x + width / 2, -(y + depth / 2), (top + bottom) / 2);
      const position = geometry.getAttribute("position");
      const uv = geometry.getAttribute("uv");
      const colors = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        // Map pixel under the vertex, kept inside the box: the sides show its edge
        const mx = Math.min(
          x + width - 0.5,
          Math.max(x + 0.5, position.getX(i))
        );
        const my = Math.min(
          y + depth - 0.5,
          Math.max(y + 0.5, -position.getY(i))
        );
        uv.setXY(i, mx / mapWidth, 1 - my / mapHeight);
        // (4 vertices per face: +x, -x, +y, -y, top, bottom)
        const shade = BARRIER_FACE_SHADES[Math.floor(i / 4)];
        colors.set([shade, shade, shade], i * 3);
      }
      geometry.setAttribute("color", new BufferAttribute(colors, 3));
      return geometry;
    });
    const merged = mergeGeometries(geometries);
    for (const geometry of geometries) {
      geometry.dispose();
    }
    return new Mesh(
      merged,
      new MeshBasicMaterial({ map: circuit.three.tex, vertexColors: true })
    );
  }

  /**
   * A box (width along x, depth along y, height along z) whose faces repeat the
   * texture at its pixel size (one texture pixel per map pixel)
   */
  private static buildBarrier(
    width: number,
    depth: number,
    height: number,
    textureWidth: number,
    textureHeight: number
  ): BufferGeometry {
    const geometry: BufferGeometry = new BoxGeometry(width, depth, height);
    // Faces +x, -x, +y, -y, +z, -z (4 vertices each): sizes along their u and v
    const faces: [number, number][] = [
      [height, depth],
      [height, depth],
      [width, height],
      [width, height],
      [width, depth],
      [width, depth],
    ];
    const uv = geometry.getAttribute("uv");
    for (const [face, [u, v]] of faces.entries()) {
      for (let i = face * 4; i < face * 4 + 4; i++) {
        uv.setXY(
          i,
          (uv.getX(i) * u) / textureWidth,
          (uv.getY(i) * v) / textureHeight
        );
      }
    }
    return geometry;
  }

  /**
   * The glows around the lamps' heads (world positions: the sprite turns around z by
   * ry, its x axis goes to (cos ry, sin ry)), all drawn at once. Null without lamps.
   */
  public buildGlows(): Glows | null {
    const circuit = this.currentCircuit;
    const glows = new Glows();
    for (const source of circuit.lighting?.lights ?? []) {
      for (const position of circuit.sprites?.[source.sprite]?.positions ??
        []) {
        const ry = position.ry ?? 0;
        glows.add(
          position.x + source.headX * Math.cos(ry),
          -position.y + source.headX * Math.sin(ry),
          source.headZ + this.heightAt(position.x, position.y),
          source.glow,
          source.glowColor ?? source.color,
          source.flicker ?? 0
        );
      }
    }
    return glows.count > 0 ? glows : null;
  }

  /** The map (lit at night) on the ground, then the background */
  private loadMapMesh(observer: Observer<Circuit>) {
    const circuit = this.currentCircuit;
    if (circuit.litMap) {
      this.buildMapMesh(new CanvasTexture(circuit.litMap), observer);
      return;
    }
    new TextureLoader().load(
      circuit.map,
      (tex) => this.buildMapMesh(tex, observer),
      undefined,
      () => observer.error("")
    );
  }

  private buildMapMesh(tex: Texture, observer: Observer<Circuit>) {
    const circuit = this.currentCircuit;
    tex.magFilter = NearestFilter;
    tex.minFilter = NearestFilter;
    const material = new MeshBasicMaterial({ map: tex });
    // (in relief with a terrain)
    const geometry =
      (circuit.meshTerrain ?? circuit.terrain)?.buildGeometry() ??
      new PlaneGeometry(circuit.width, circuit.height, 1, 1);
    const mesh = new Mesh(geometry, material);
    mesh.position.x = circuit.width / 2;
    mesh.position.y = -circuit.height / 2;
    circuit.three = { tex, material, geometry, mesh };
    this.loadBackground(observer);
  }

  private loadBackground(observer: Observer<Circuit>) {
    const loader = new TextureLoader();
    loader.load(this.currentCircuit.background, (paraTex) => {
      paraTex.magFilter = NearestFilter;
      paraTex.minFilter = NearestFilter;
      const paraMat = new MeshBasicMaterial({
        map: paraTex,
        side: DoubleSide,
      });
      const skyLight = this.currentCircuit.lighting?.skyLight ?? 1;
      paraMat.color.setScalar(skyLight);
      const materials = [
        paraMat,
        new MeshBasicMaterial({
          color: new Color(this.currentCircuit.backgroundTop),
          side: DoubleSide,
        }), // top
        new MeshBasicMaterial({
          color: new Color(this.currentCircuit.backgroundBottom),
          side: DoubleSide,
        }), // bottom
      ];
      const max =
        Math.max(this.currentCircuit.width, this.currentCircuit.height) * 1.5;

      const paraGeo = new CylinderGeometry(max, max, max * 2, 100);
      const paraMesh = new Mesh(paraGeo, materials);
      paraMesh.rotation.x = degToRad(90);
      paraMesh.position.x = this.currentCircuit.height / 2;
      paraMesh.position.y = -this.currentCircuit.width / 2;
      paraMesh.position.z = max / -6;

      this.currentCircuit.background3d = {
        tex: paraTex,
        material: paraMat,
        geometry: paraGeo,
        mesh: paraMesh,
      };

      observer.next(this.currentCircuit);
      observer.complete();
    });
  }

  /** Once per circuit (kept between races): water, light, relief */
  private async prepareCircuit() {
    const circuit = this.currentCircuit;
    if (
      (circuit.water && !circuit.waterMap) ||
      (circuit.lighting && !circuit.litMap)
    ) {
      this.prepareMap(await CircuitService.loadImage(circuit.map));
    }
    if (circuit.heightmap && !circuit.terrain) {
      const image = await CircuitService.loadImage(circuit.heightmap);
      circuit.terrain = Terrain.fromHeightmap(
        CircuitService.readPixels(image),
        image.width,
        image.height,
        circuit.heightScale ?? 1,
        circuit.terrainCell,
        circuit.heightPrecise
      );
    }
    if (circuit.meshHeightmap && !circuit.meshTerrain) {
      const image = await CircuitService.loadImage(circuit.meshHeightmap);
      circuit.meshTerrain = Terrain.fromHeightmap(
        CircuitService.readPixels(image),
        image.width,
        image.height,
        circuit.heightScale ?? 1,
        circuit.meshCell,
        circuit.heightPrecise
      );
    }
  }

  private static loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.addEventListener("load", () => resolve(image));
      image.addEventListener("error", reject);
      image.src = url;
    });
  }

  private static readPixels(image: HTMLImageElement): Uint8ClampedArray {
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, image.width, image.height).data;
  }

  /** Lowest and highest ground under a rectangle of the map (grid and edges) */
  public groundRange(
    x: number,
    y: number,
    width: number,
    depth: number
  ): { min: number; max: number } {
    let min = Infinity;
    let max = -Infinity;
    const xs = CircuitService.samples(x, width);
    const ys = CircuitService.samples(y, depth);
    for (const sx of xs) {
      for (const sy of ys) {
        const h = this.heightAt(sx, sy);
        min = Math.min(min, h);
        max = Math.max(max, h);
      }
    }
    return { min, max };
  }

  /** From start to start + length: every terrain cell and both ends */
  private static samples(start: number, length: number): number[] {
    const values = [start, start + length];
    for (
      let v = Math.ceil(start / TERRAIN_CELL) * TERRAIN_CELL;
      v < start + length;
      v += TERRAIN_CELL
    ) {
      values.push(v);
    }
    return values;
  }

  /** Height of the ground at a map position (0 without relief) */
  public heightAt(x: number, y: number): number {
    return this.currentCircuit?.terrain?.heightAt(x, y) ?? 0;
  }

  /**
   * Once per circuit, from the map's pixels: the water and, at night, the lightmap and
   * the lit map.
   */
  private prepareMap(mapImage: HTMLImageElement) {
    const circuit = this.currentCircuit;
    const width = mapImage.width;
    const height = mapImage.height;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(mapImage, 0, 0);
    const imageData = ctx.getImageData(0, 0, width, height);

    if (circuit.water && !circuit.waterMap) {
      circuit.waterMap = computeWaterMap(
        imageData.data,
        width,
        height,
        circuit.water.colors,
        circuit.water.tolerance,
        circuit.mapGrounds
      );
    }

    if (circuit.lighting && !circuit.litMap) {
      circuit.lightmap = computeLightmap(
        width,
        height,
        circuit.lighting.ambient,
        circuit.lighting.ambientColor,
        this.getGroundLights(),
        undefined,
        circuit.lighting.shelterAmbient === undefined
          ? undefined
          : {
              rects: circuit.shelters ?? [],
              ambient: circuit.lighting.shelterAmbient,
            }
      );
      applyLightmap(imageData.data, width, height, circuit.lightmap);
      ctx.putImageData(imageData, 0, 0);
      circuit.litMap = canvas;
    }
  }

  /** Where the lamps' heads light the ground (map pixels) */
  private getGroundLights(): GroundLight[] {
    const circuit = this.currentCircuit;
    const lights: GroundLight[] = [];
    for (const source of circuit.lighting.lights) {
      const sprite = circuit.sprites?.[source.sprite];
      for (const position of sprite?.positions ?? []) {
        // The sprite turns around z by ry: its x axis goes to (cos ry, sin ry) in the
        // world, whose y is the map's -y
        const ry = position.ry ?? 0;
        lights.push({
          x: position.x + source.headX * Math.cos(ry),
          y: position.y - source.headX * Math.sin(ry),
          radius: source.radius,
          intensity: source.intensity,
          color: source.color,
        });
      }
    }
    return lights;
  }

  public loadItems(): Observable<Object3D[]> {
    // (forkJoin of nothing completes without emitting)
    if (this.currentCircuit.items.length === 0) {
      return of([]);
    }
    return forkJoin(
      this.currentCircuit.items.map((item) => {
        return new Observable<Object3D>((observer: Observer<Object3D>) => {
          const loader = new TextureLoader();
          loader.load(item.img, (itemTex) => {
            //item.obj = item.buildItem(itemTex);

            const group = new Object3D();
            //group.items = {};

            if (itemTex) {
              itemTex.magFilter = NearestFilter;
              itemTex.minFilter = NearestFilter;
              const texMaterial = new MeshBasicMaterial({
                map: itemTex,
                side: DoubleSide,
              });

              texMaterial.transparent = true;

              const texGeometry = new PlaneGeometry(5, 5, 1, 1);

              const plane = new Mesh(texGeometry, texMaterial);
              plane.position.x = 0;
              plane.position.y = 0;
              plane.position.z = 0;
              group.add(plane);

              //group.items.plane = plane;
            }

            let texColor = 0xcb_24_68;
            switch (item.type) {
              case ItemType.malus:
                texColor = 0xff_00_00;
                break;
              case ItemType.bonus:
                texColor = 0xcb_24_68;
                break;
              case ItemType.super_bonus:
                texColor = 0xe8_d7_44;
                break;
              case ItemType.invert:
              case ItemType.slow:
              case ItemType.speed:
                texColor = 0x44_44_44;
                break;
            }

            const geometry = new BoxGeometry(5, 5, 5);
            const material = new MeshBasicMaterial({ color: texColor });
            material.transparent = true;
            material.opacity = 0.4;
            const cube = new Mesh(geometry, material);

            group.add(cube);

            //group.items.cube = cube;

            group.position.x = item.pos.x;
            group.position.y = item.pos.y;

            group.position.z = 3;

            group.rotation.x = Math.PI / 2;

            item.obj = group;

            item.available = true;

            if (item.move) {
              item.move.i = 0;
              item.move.sense = false;
            }

            item.tempPos = { ...item.pos };
            item.prevPos = { ...item.pos };

            observer.next(group);
            observer.complete();
          });
        });
      })
    );
  }

  public loadCircuit(): Observable<Circuit> {
    return new Observable<Circuit>((observer: Observer<Circuit>) => {
      const mgi = new Image();
      mgi.addEventListener("load", () => {
        // The grounds are read once per circuit (kept between races)
        if (!this.currentCircuit.mapGrounds?.length) {
          const mgc = document.createElement("canvas");
          const mgctx = mgc.getContext("2d");
          mgc.width = mgi.width;
          mgc.height = mgi.height;
          mgctx.drawImage(mgi, 0, 0);

          const mgData = mgctx.getImageData(0, 0, mgc.width, mgc.height).data;
          const mapGrounds: number[][] = [];
          for (let i = 0; i < mgi.width; i++) {
            mapGrounds[i] = [];
            for (let j = 0; j < mgi.height; j++) {
              const index = j * (mgi.width * 4) + i * 4;
              mapGrounds[i][j] = mgData[index] / 255;
            }
          }
          this.currentCircuit.mapGrounds = mapGrounds;
        }
        if (this.currentCircuit.gripMap && !this.currentCircuit.gripGrounds) {
          this.currentCircuit.gripGrounds = CircuitService.readGrip(mgi);
        }

        this.currentCircuit.width = mgi.width;
        this.currentCircuit.height = mgi.height;

        this.prepareCircuit().then(
          () => this.loadMapMesh(observer),
          () => observer.error("")
        );
      });
      mgi.addEventListener("error", () => {
        observer.error("");
      });
      mgi.src = this.currentCircuit.normales;
    });
  }
}
