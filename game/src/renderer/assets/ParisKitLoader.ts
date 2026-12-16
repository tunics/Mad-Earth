import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type ParisPackId =
  | 'blocks_l1'
  | 'blocks_l2'
  | 'blocks_l3'
  | 'quarters'
  | 'portao1'
  | 'lego'
  | 'track_hero'
  | 'street_props'
  | 'grandstands_l0'
  | 'veg_l0'
  | 'props_l0'
  | 'eiffel_l0'
  | 'arc_l0';

const PACK_URLS: Record<ParisPackId, string> = {
  blocks_l1: './models/paris/ME_BLD_Blocks_L1.glb',
  blocks_l2: './models/paris/ME_BLD_Blocks_L2.glb',
  blocks_l3: './models/paris/ME_BLD_Blocks_L3.glb',
  quarters: './models/paris/paris_quarters.glb',
  portao1: './models/paris/paris_lego_p1.glb',
  lego: './models/paris/paris_lego.glb',
  track_hero: './models/paris/paris_track_hero.glb',
  street_props: './models/paris/paris_street_props.glb',
  grandstands_l0: './models/paris/ME_TRK_Grandstands_L0.glb',
  veg_l0: './models/paris/ME_VEG_Paris_L0.glb',
  props_l0: './models/paris/ME_PRP_Paris_L0.glb',
  eiffel_l0: './models/paris/ME_LMK_Eiffel_L0.glb',
  arc_l0: './models/paris/ME_LMK_Arc_L0.glb',
};

export interface ExtractedPrimitive {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  localMatrix: THREE.Matrix4;
  isDecal: boolean;
  isEmissive: boolean;
}

export interface ParisAssetTemplate {
  name: string;
  primitives: ExtractedPrimitive[];
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

export interface InstanceTransform {
  x: number;
  y?: number;
  z: number;
  rotationY?: number;
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
}

function tuneBlenderMaterial(mat: THREE.Material): { mat: THREE.Material; isDecal: boolean; isEmissive: boolean } {
  const name = mat.name || '';
  const isDecal = name.includes('Decal');
  const isEmissive = name.includes('Neon') || name.includes('Amber') || name.includes('Fire') || name.includes('Cyan') || name.includes('Pink');

  if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    const std = mat as THREE.MeshStandardMaterial;
    if (isDecal) {
      std.alphaTest = 0.42;
      std.transparent = false;
      std.side = THREE.DoubleSide;
      std.roughness = 0.72;
      std.metalness = 0.0;
      // Avoid accidental vertex-color darkening on decal quads if Blender didn't paint pure white
      std.vertexColors = false;
    } else if (isEmissive) {
      std.vertexColors = false;
      std.emissiveIntensity = Math.max(std.emissiveIntensity || 1.0, 1.8);
      std.roughness = 0.3;
      std.toneMapped = false;
    } else {
      std.roughness = Math.max(std.roughness ?? 0.85, 0.8);
      std.metalness = Math.min(std.metalness ?? 0.05, 0.15);
    }
    std.needsUpdate = true;
  }

  return { mat, isDecal, isEmissive };
}

class ParisKitLoader {
  private loader = new GLTFLoader();
  private packCache = new Map<ParisPackId, Map<string, ParisAssetTemplate>>();
  private inFlight = new Map<ParisPackId, Promise<Map<string, ParisAssetTemplate>>>();

  public async loadPack(packId: ParisPackId): Promise<Map<string, ParisAssetTemplate>> {
    const cached = this.packCache.get(packId);
    if (cached) return cached;

    let pending = this.inFlight.get(packId);
    if (!pending) {
      pending = new Promise<Map<string, ParisAssetTemplate>>((resolve) => {
        const url = PACK_URLS[packId];
        this.loader.load(
          url,
          (gltf) => {
            const assets = new Map<string, ParisAssetTemplate>();
            gltf.scene.updateMatrixWorld(true);

            // Each top-level child in our Blender-exported GLBs is a named asset (or single mesh)
            const roots = gltf.scene.children.length > 0 ? gltf.scene.children : [gltf.scene];
            for (const root of roots) {
              // GLTFLoader sanitizes Object3D.name, so use the original name to detect Blender's .001 suffix.
              const sourceName = typeof root.userData.name === 'string' ? root.userData.name : root.name;
              const baseName = sourceName.replace(/(?:_L[0-3]|\.\d{3,})+$/, '');
              const primitives: ExtractedPrimitive[] = [];
              const box = new THREE.Box3();
              const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();

              root.traverse((obj) => {
                if ((obj as THREE.Mesh).isMesh) {
                  const mesh = obj as THREE.Mesh;
                  const relMat = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
                  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

                  // Multi-material geometry groups or single material
                  const geo = mesh.geometry;
                  if (Array.isArray(mesh.material) && geo.groups.length > 0) {
                    // Keep full geometry per material by referencing the primary tuned materials
                    materials.forEach((m) => tuneBlenderMaterial(m));
                    primitives.push({
                      geometry: geo,
                      material: materials[0],
                      localMatrix: relMat,
                      isDecal: false,
                      isEmissive: false,
                    });
                  } else {
                    const tuned = tuneBlenderMaterial(materials[0]);
                    primitives.push({
                      geometry: geo,
                      material: tuned.mat,
                      localMatrix: relMat,
                      isDecal: tuned.isDecal,
                      isEmissive: tuned.isEmissive,
                    });
                  }

                  const meshBox = new THREE.Box3().setFromObject(mesh);
                  meshBox.applyMatrix4(rootInv);
                  box.union(meshBox);
                }
              });

              if (primitives.length > 0) {
                const size = new THREE.Vector3();
                const center = new THREE.Vector3();
                box.getSize(size);
                box.getCenter(center);
                const tpl: ParisAssetTemplate = {
                  name: baseName,
                  primitives,
                  size,
                  center,
                  minY: isFinite(box.min.y) ? box.min.y : 0,
                };
                assets.set(baseName, tpl);
                if (sourceName !== baseName) assets.set(sourceName, tpl);
                if (root.name !== baseName) assets.set(root.name, tpl);
              }
            }

            this.packCache.set(packId, assets);
            this.inFlight.delete(packId);
            resolve(assets);
          },
          undefined,
          (err) => {
            console.warn(`[ParisKitLoader] Failed to load ${url}:`, err);
            const empty = new Map<string, ParisAssetTemplate>();
            this.packCache.set(packId, empty);
            this.inFlight.delete(packId);
            resolve(empty);
          }
        );
      });
      this.inFlight.set(packId, pending);
    }

    return pending;
  }

  public async loadPacks(ids: ParisPackId[]): Promise<Partial<Record<ParisPackId, Map<string, ParisAssetTemplate>>>> {
    const uniqueIds = Array.from(new Set(ids));
    const results = await Promise.all(uniqueIds.map((id) => this.loadPack(id)));
    const map: Partial<Record<ParisPackId, Map<string, ParisAssetTemplate>>> = {};
    uniqueIds.forEach((id, i) => {
      map[id] = results[i];
    });
    return map;
  }

  public async loadAllPacks(): Promise<Record<ParisPackId, Map<string, ParisAssetTemplate>>> {
    const ids: ParisPackId[] = [
      'blocks_l1',
      'blocks_l2',
      'blocks_l3',
      'quarters',
      'portao1',
      'lego',
      'track_hero',
      'street_props',
      'grandstands_l0',
      'veg_l0',
      'props_l0',
      'eiffel_l0',
      'arc_l0',
    ];
    const results = await Promise.all(ids.map((id) => this.loadPack(id)));
    const map = {} as Record<ParisPackId, Map<string, ParisAssetTemplate>>;
    ids.forEach((id, i) => {
      map[id] = results[i];
    });
    return map;
  }

  /**
   * Builds batched THREE.InstancedMesh nodes for an array of transforms of one asset template.
   * Zero geometry cloning -> 1 draw call per material primitive across dozens/hundreds of instances!
   */
  public buildInstancedGroup(
    template: ParisAssetTemplate | undefined,
    transforms: InstanceTransform[],
    options?: { centerXZ?: boolean; castShadow?: boolean; receiveShadow?: boolean }
  ): THREE.Group {
    const group = new THREE.Group();
    if (!template || transforms.length === 0) return group;

    const centerXZ = options?.centerXZ ?? false;
    const castShadow = options?.castShadow ?? true;
    const receiveShadow = options?.receiveShadow ?? true;

    const offsetMat = new THREE.Matrix4().makeTranslation(
      centerXZ ? -template.center.x : 0,
      -template.minY,
      centerXZ ? -template.center.z : 0
    );

    const dummy = new THREE.Object3D();
    const instanceMat = new THREE.Matrix4();
    const finalMat = new THREE.Matrix4();

    for (const prim of template.primitives) {
      const inst = new THREE.InstancedMesh(prim.geometry, prim.material, transforms.length);
      inst.castShadow = castShadow && !prim.isDecal && !prim.isEmissive;
      inst.receiveShadow = receiveShadow && !prim.isEmissive;

      for (let i = 0; i < transforms.length; i++) {
        const t = transforms[i];
        const s = t.scale ?? 1;
        dummy.position.set(t.x, t.y ?? 0, t.z);
        dummy.rotation.set(0, t.rotationY ?? 0, 0);
        dummy.scale.set((t.scaleX ?? 1) * s, (t.scaleY ?? 1) * s, (t.scaleZ ?? 1) * s);
        dummy.updateMatrix();

        instanceMat.multiplyMatrices(dummy.matrix, offsetMat);
        finalMat.multiplyMatrices(instanceMat, prim.localMatrix);
        inst.setMatrixAt(i, finalMat);
      }

      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }

    return group;
  }
}

export const parisKitLoader = new ParisKitLoader();
