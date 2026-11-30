import { Injectable, inject } from "@angular/core";
import { Circuit } from "../models/circuit";
import {
  BoxGeometry,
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
  TextureLoader,
} from "three";
import { forkJoin, Observable, of } from "rxjs";
import { Building } from "../models/building";
import { Observer } from "rxjs";
import { ItemType, MoveType } from "../models/item";
import { RequestService } from "./request.service";
import { CircuitLink } from "../models/gameData";
import { map } from "rxjs/operators";
import { CircuitSprite } from "../models/circuitSprite";
const degToRad = MathUtils.degToRad;

@Injectable({
  providedIn: "root",
})
export class CircuitService {
  private requestService = inject(RequestService);

  public circuits: CircuitLink[] = [];
  public currentCircuit: Circuit = null;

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
    if (
      this.currentCircuit &&
      this.currentCircuit.mapGrounds.length > 0 &&
      x &&
      y
    ) {
      return this.currentCircuit.mapGrounds[Math.round(x)][Math.round(y)];
    } else {
      return 0;
    }
  }

  public loadBuildings(): Observable<Building[]> {
    return new Observable<Building[]>((observer: Observer<Building[]>) => {
      this.currentCircuit.buildings.forEach((building) => {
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

                sprite.positions.forEach((position) => {
                  position.obj = sprite.obj.clone();
                  position.obj.position.set(
                    position.x,
                    -position.y,
                    sprite.height / 2
                  );
                  if (position.ry) {
                    position.obj.rotation.y = position.ry;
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

        this.currentCircuit.width = mgi.width;
        this.currentCircuit.height = mgi.height;

        const loader = new TextureLoader();
        loader.load(
          this.currentCircuit.map,
          (tex) => {
            tex.magFilter = NearestFilter;
            tex.minFilter = NearestFilter;
            const material = new MeshBasicMaterial({
              map: tex,
            });

            const geometry = new PlaneGeometry(
              this.currentCircuit.width,
              this.currentCircuit.height,
              1,
              1
            );

            const mesh = new Mesh(geometry, material);
            mesh.position.x = this.currentCircuit.width / 2;
            mesh.position.y = -this.currentCircuit.height / 2;

            this.currentCircuit.three = { tex, material, geometry, mesh };

            loader.load(this.currentCircuit.background, (paraTex) => {
              paraTex.magFilter = NearestFilter;
              paraTex.minFilter = NearestFilter;
              const paraMat = new MeshBasicMaterial({
                map: paraTex,
                side: DoubleSide,
              });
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
                Math.max(
                  this.currentCircuit.width,
                  this.currentCircuit.height
                ) * 1.5;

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
          },
          () => {},
          () => {
            observer.error("");
          }
        );
      });
      mgi.addEventListener("error", () => {
        observer.error("");
      });
      mgi.src = this.currentCircuit.normales;
    });
  }
}
