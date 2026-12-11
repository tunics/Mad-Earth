import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CarArchetypeId, TrackPropKind } from '../sim/types';

export interface ModelsManifest {
  cars?: Partial<Record<CarArchetypeId, string>>;
  props?: Partial<Record<TrackPropKind, string>>;
}

/**
 * Lightweight, zero-crash GLB/GLTF Model Loader & Cache for Three.js.
 * - Supports custom .glb overrides declared in ./models/manifest.json (cars & props)
 *   as well as direct prop.modelUrl paths from the Visual Track Editor!
 * - Auto-centers X/Z, sits bottom cleanly on y=0, enables shadows, and normalizes scale.
 */
class ModelLibrary {
  private loader = new GLTFLoader();
  private cache = new Map<string, THREE.Group | null>();
  private inFlight = new Map<string, Promise<THREE.Group | null>>();
  private manifest: ModelsManifest | null = null;
  private manifestPromise: Promise<ModelsManifest> | null = null;

  public async loadManifest(): Promise<ModelsManifest> {
    if (this.manifest) return this.manifest;
    if (this.manifestPromise) return this.manifestPromise;

    this.manifestPromise = fetch('./models/manifest.json')
      .then(async (res) => {
        if (!res.ok) return {};
        const parsed = (await res.json()) as ModelsManifest;
        return parsed ?? {};
      })
      .catch(() => ({}))
      .then((m) => {
        this.manifest = m;
        return m;
      });
    return this.manifestPromise;
  }

  public getManifestSync(): ModelsManifest | null {
    return this.manifest;
  }

  public async loadNormalizedModel(
    url: string,
    targetSize: number,
    fitAxis: 'height' | 'length' = 'height'
  ): Promise<THREE.Group | null> {
    const cleanUrl = url.trim();
    if (!cleanUrl) return null;

    let template = this.cache.get(cleanUrl);
    if (template === undefined) {
      let pending = this.inFlight.get(cleanUrl);
      if (!pending) {
        pending = new Promise<THREE.Group | null>((resolve) => {
          this.loader.load(
            cleanUrl,
            (gltf) => {
              const root = new THREE.Group();
              const raw = gltf.scene;
              raw.traverse((obj) => {
                if ((obj as THREE.Mesh).isMesh) {
                  const m = obj as THREE.Mesh;
                  m.castShadow = true;
                  m.receiveShadow = true;
                }
              });

              // Measure bounding box, center X/Z and place bottom flush at y = 0
              const box = new THREE.Box3().setFromObject(raw);
              const size = new THREE.Vector3();
              const center = new THREE.Vector3();
              box.getSize(size);
              box.getCenter(center);

              raw.position.set(-center.x, -box.min.y, -center.z);
              root.add(raw);
              root.userData.rawSize = size;
              this.cache.set(cleanUrl, root);
              resolve(root);
            },
            undefined,
            () => {
              // Missing or invalid file -> cache null silently so procedural fallback takes over
              this.cache.set(cleanUrl, null);
              resolve(null);
            }
          );
        });
        this.inFlight.set(cleanUrl, pending);
      }
      template = await pending;
      this.inFlight.delete(cleanUrl);
    }

    if (!template) return null;

    const clone = template.clone(true);
    const rawSize = (template.userData.rawSize as THREE.Vector3 | undefined) ?? new THREE.Vector3(1, 1, 1);
    const refDim =
      fitAxis === 'length'
        ? Math.max(0.01, Math.max(rawSize.x, rawSize.z))
        : Math.max(0.01, rawSize.y);
    const s = targetSize / refDim;
    clone.scale.setScalar(s);
    return clone;
  }
}

export const modelLibrary = new ModelLibrary();
