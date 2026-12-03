// src/hooks/useWebGLCleanup.ts
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';

export type GameWorldId =
    | 'kayak_rush'
    | 'river_fishing'
    | 'summer_camp'
    | 'river_survival'
    | 'dino_journey'
    | 'multiverse_portal';

export interface WebGLMemoryReport {
    estimatedTextureMB: number;
    estimatedGeometryMB: number;
    estimatedRenderTargetMB: number;
    totalEstimatedMB: number;
    budgetMB: number;
    withinBudget: boolean;
    activeGeometries: number;
    activeTextures: number;
    contextLost: boolean;
}

export interface UseWebGLCleanupOptions {
    renderer: THREE.WebGLRenderer | null;
    scene: THREE.Scene | null;
    activeWorld: GameWorldId;
    renderTargets?: THREE.WebGLRenderTarget[];
    mobileVramBudgetMB?: number;
    onContextLost?: () => void;
    onContextRestored?: () => void;
    onBudgetExceeded?: (report: WebGLMemoryReport) => void;
}

const TEXTURE_MATERIAL_KEYS = [
    'map',
    'lightMap',
    'bumpMap',
    'normalMap',
    'specularMap',
    'envMap',
    'alphaMap',
    'aoMap',
    'displacementMap',
    'emissiveMap',
    'gradientMap',
    'metalnessMap',
    'roughnessMap',
    'clearcoatMap',
    'clearcoatNormalMap',
    'clearcoatRoughnessMap',
    'transmissionMap',
    'thicknessMap',
] as const;

/**
 * Estimates uncompressed GPU memory (in bytes) of a Three.js Texture, including 1.33x mipmap chain.
 */
function estimateTextureBytes(tex: THREE.Texture | null | undefined): number {
    if (!tex || !tex.image) return 0;
    const img = tex.image as {
        width?: number;
        height?: number;
        videoWidth?: number;
        videoHeight?: number;
        data?: { byteLength?: number };
    };

    if (img.data?.byteLength) {
        return img.data.byteLength;
    }

    const width = img.width || img.videoWidth || 512;
    const height = img.height || img.videoHeight || 512;
    const mipmapMultiplier = tex.generateMipmaps !== false ? 1.333 : 1.0;
    return Math.round(width * height * 4 * mipmapMultiplier);
}

/**
 * Estimates GPU buffer memory (in bytes) of a Three.js BufferGeometry.
 */
function estimateGeometryBytes(geometry: THREE.BufferGeometry | null | undefined): number {
    if (!geometry) return 0;
    let bytes = 0;
    const attributes = geometry.attributes;
    for (const key of Object.keys(attributes)) {
        const attr = attributes[key];
        if (attr?.array?.byteLength) {
            bytes += attr.array.byteLength;
        }
    }
    if (geometry.index?.array?.byteLength) {
        bytes += geometry.index.array.byteLength;
    }
    return bytes;
}

/**
 * Deeply disposes a Three.js Material and all of its attached texture maps.
 */
export function disposeMaterialDeep(material: THREE.Material | THREE.Material[]): void {
    if (Array.isArray(material)) {
        for (const mat of material) {
            disposeMaterialDeep(mat);
        }
        return;
    }

    const record = material as unknown as Record<string, unknown>;
    for (const key of TEXTURE_MATERIAL_KEYS) {
        const candidate = record[key];
        if (candidate instanceof THREE.Texture) {
            candidate.dispose();
        }
    }

    // Also dispose textures referenced inside custom ShaderMaterial uniforms
    if (material instanceof THREE.ShaderMaterial && material.uniforms) {
        for (const uniformKey of Object.keys(material.uniforms)) {
            const val = material.uniforms[uniformKey]?.value;
            if (val instanceof THREE.Texture) {
                val.dispose();
            }
        }
    }

    material.dispose();
}

/**
 * Traverses a Three.js Object3D hierarchy and disposes all geometries, materials, and textures.
 */
export function disposeSceneHierarchy(root: THREE.Object3D | null | undefined): void {
    if (!root) return;

    root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry instanceof THREE.BufferGeometry) {
            mesh.geometry.dispose();
        }
        if (mesh.material) {
            disposeMaterialDeep(mesh.material);
        }
    });
}

export function useWebGLCleanup(options: UseWebGLCleanupOptions) {
    const {
        renderer,
        scene,
        activeWorld,
        renderTargets = [],
        mobileVramBudgetMB = 15,
        onContextLost,
        onContextRestored,
        onBudgetExceeded,
    } = options;

    const [contextLost, setContextLost] = useState<boolean>(false);
    const [memoryReport, setMemoryReport] = useState<WebGLMemoryReport>({
        estimatedTextureMB: 0,
        estimatedGeometryMB: 0,
        estimatedRenderTargetMB: 0,
        totalEstimatedMB: 0,
        budgetMB: mobileVramBudgetMB,
        withinBudget: true,
        activeGeometries: 0,
        activeTextures: 0,
        contextLost: false,
    });

    const trackedRenderTargetsRef = useRef<Set<THREE.WebGLRenderTarget>>(new Set());
    const previousWorldRef = useRef<GameWorldId>(activeWorld);

    // Register any external WebGLRenderTarget instances (e.g., Portal 1024x1024 or Minimap 192x192)
    const registerRenderTarget = useCallback((target: THREE.WebGLRenderTarget | null) => {
        if (target) {
            trackedRenderTargetsRef.current.add(target);
        }
    }, []);

    useEffect(() => {
        for (const rt of renderTargets) {
            if (rt) trackedRenderTargetsRef.current.add(rt);
        }
    }, [renderTargets]);

    /**
     * Computes current VRAM footprint and automatically downscales pixelRatio / prunes non-essential
     * caches if usage approaches or exceeds the 15 MB mobile low-tier budget.
     */
    const auditAndEnforceVramBudget = useCallback((): WebGLMemoryReport => {
        const seenTextures = new Set<string>();
        const seenGeometries = new Set<string>();

        let textureBytes = 0;
        let geometryBytes = 0;
        let renderTargetBytes = 0;

        if (scene) {
            if (scene.background instanceof THREE.Texture) {
                seenTextures.add(scene.background.uuid);
                textureBytes += estimateTextureBytes(scene.background);
            }
            if (scene.environment instanceof THREE.Texture && !seenTextures.has(scene.environment.uuid)) {
                seenTextures.add(scene.environment.uuid);
                textureBytes += estimateTextureBytes(scene.environment);
            }

            scene.traverse((obj) => {
                const mesh = obj as THREE.Mesh;
                if (
                    mesh.geometry instanceof THREE.BufferGeometry &&
                    !seenGeometries.has(mesh.geometry.uuid)
                ) {
                    seenGeometries.add(mesh.geometry.uuid);
                    geometryBytes += estimateGeometryBytes(mesh.geometry);
                }

                const materials = Array.isArray(mesh.material)
                    ? mesh.material
                    : mesh.material
                        ? [mesh.material]
                        : [];

                for (const mat of materials) {
                    const rec = mat as unknown as Record<string, unknown>;
                    for (const key of TEXTURE_MATERIAL_KEYS) {
                        const tex = rec[key];
                        if (tex instanceof THREE.Texture && !seenTextures.has(tex.uuid)) {
                            seenTextures.add(tex.uuid);
                            textureBytes += estimateTextureBytes(tex);
                        }
                    }
                }
            });
        }

        for (const rt of trackedRenderTargetsRef.current) {
            // RGBA (4 bytes) + Depth buffer (2 bytes)
            renderTargetBytes += rt.width * rt.height * 6;
        }

        const estimatedTextureMB = Number((textureBytes / (1024 * 1024)).toFixed(2));
        const estimatedGeometryMB = Number((geometryBytes / (1024 * 1024)).toFixed(2));
        const estimatedRenderTargetMB = Number((renderTargetBytes / (1024 * 1024)).toFixed(2));
        const totalEstimatedMB = Number(
            (estimatedTextureMB + estimatedGeometryMB + estimatedRenderTargetMB).toFixed(2)
        );
        const withinBudget = totalEstimatedMB <= mobileVramBudgetMB;

        const report: WebGLMemoryReport = {
            estimatedTextureMB,
            estimatedGeometryMB,
            estimatedRenderTargetMB,
            totalEstimatedMB,
            budgetMB: mobileVramBudgetMB,
            withinBudget,
            activeGeometries: renderer?.info.memory.geometries ?? seenGeometries.size,
            activeTextures: renderer?.info.memory.textures ?? seenTextures.size,
            contextLost,
        };

        // Enforce low-tier mobile guard if VRAM exceeds 15 MB ceiling
        if (!withinBudget && renderer) {
            // 1. Cap pixel ratio to 0.75x (matches weak-device mode in `operations.md`)
            if (renderer.getPixelRatio() > 0.75) {
                renderer.setPixelRatio(0.75);
            }
            // 2. Disable expensive shadow map pass on low-tier memory pressure
            if (renderer.shadowMap.enabled) {
                renderer.shadowMap.enabled = false;
            }
            // 3. Downscale offscreen RenderTargets from 1024x1024 -> 512x512 (~4.5 MB saved per portal)
            for (const rt of trackedRenderTargetsRef.current) {
                if (rt.width > 512 || rt.height > 512) {
                    rt.setSize(512, 512);
                }
            }
            // 4. Clear Three.js global file cache
            THREE.Cache.clear();
            renderer.renderLists.dispose();

            onBudgetExceeded?.(report);
        }

        setMemoryReport(report);
        return report;
    }, [contextLost, mobileVramBudgetMB, onBudgetExceeded, renderer, scene]);

    /**
     * Deterministic full cleanup executed when switching between the 6 game worlds
     * or unmounting the 3D stage.
     */
    const purgeWorldResources = useCallback(() => {
        if (scene) {
            disposeSceneHierarchy(scene);
            if (scene.background instanceof THREE.Texture) {
                scene.background.dispose();
                scene.background = null;
            }
            if (scene.environment instanceof THREE.Texture) {
                scene.environment.dispose();
                scene.environment = null;
            }
        }

        for (const rt of trackedRenderTargetsRef.current) {
            rt.dispose();
        }
        trackedRenderTargetsRef.current.clear();

        if (renderer) {
            renderer.renderLists.dispose();
            renderer.info.reset();
        }

        THREE.Cache.clear();
    }, [renderer, scene]);

    // Trigger cleanup whenever the student switches from one game world to another
    useEffect(() => {
        if (previousWorldRef.current !== activeWorld) {
            purgeWorldResources();
            previousWorldRef.current = activeWorld;
        }
        auditAndEnforceVramBudget();
    }, [activeWorld, auditAndEnforceVramBudget, purgeWorldResources]);

    // Attach `webglcontextlost` and `webglcontextrestored` listeners on the WebGL canvas
    useEffect(() => {
        if (!renderer?.domElement) return;
        const canvas = renderer.domElement;

        const handleContextLost = (event: Event) => {
            // Calling preventDefault() is mandatory so the browser attempts to restore the WebGL context
            event.preventDefault();
            setContextLost(true);
            onContextLost?.();
        };

        const handleContextRestored = () => {
            setContextLost(false);
            if (renderer) {
                // Restore at safe mobile pixel ratio (1.0x max) to avoid immediate re-crash
                renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
            }
            auditAndEnforceVramBudget();
            onContextRestored?.();
        };

        canvas.addEventListener('webglcontextlost', handleContextLost, false);
        canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

        return () => {
            canvas.removeEventListener('webglcontextlost', handleContextLost, false);
            canvas.removeEventListener('webglcontextrestored', handleContextRestored, false);
        };
    }, [auditAndEnforceVramBudget, onContextLost, onContextRestored, renderer]);

    return {
        memoryReport,
        contextLost,
        registerRenderTarget,
        auditAndEnforceVramBudget,
        purgeWorldResources,
    };
}