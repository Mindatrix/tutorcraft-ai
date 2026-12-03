// src/components/3D/PortalScene.tsx
'use client';

import React, { useRef, useMemo, useEffect, useState, useCallback } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, ThreeElements } from '@react-three/fiber';
import { useGLTF, Html, PerspectiveCamera } from '@react-three/drei';
import type { GLTF } from 'three-stdlib';
import {
    usePortalQuestState,
    QuestState,
    SquadRole,
    StudentAvatarData,
    PortalResonancePayload,
} from './usePortalQuestState';

// Khai báo JSX IntrinsicElements cho React 19 + React Three Fiber để VS Code không báo lỗi đỏ trên thẻ <mesh>, <group>, ...
declare global {
    // eslint-disable-next-line @typescript-eslint/no-namespace
    namespace React {
        // eslint-disable-next-line @typescript-eslint/no-namespace
        namespace JSX {
            // eslint-disable-next-line @typescript-eslint/no-empty-object-type
            interface IntrinsicElements extends ThreeElements { }
        }
    }
}

const PORTAL_GLB_PATH = '/models/portal_scene.glb';

// 1. Kiểu dữ liệu GLTF trích xuất từ `portal_scene.glb` (bao gồm cả `nodes` và `materials`)
export type PortalGLTFResult = GLTF & {
    nodes: {
        Magic_Portal: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        Room_Environment: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    };
    materials: Record<string, THREE.MeshStandardMaterial>;
};

export interface RoleMetaInfo {
    label: string;
    badgeBg: string;
    borderColor: string;
    icon: string;
}

// 2. Cấu hình huy hiệu vai trò (WP5 / Mục 4.1: Leader, Scout, Decoder, Keeper)
export const ROLE_META: Record<SquadRole, RoleMetaInfo> = {
    LEADER: {
        label: 'Leader · Định hướng',
        badgeBg: '#1b1448',
        borderColor: '#fcd34d',
        icon: '★',
    },
    SCOUT: {
        label: 'Scout · Trinh sát',
        badgeBg: '#0b0b2e',
        borderColor: '#6ee7b7',
        icon: '◈',
    },
    DECODER: {
        label: 'Decoder · Giải mã',
        badgeBg: '#1b1448',
        borderColor: '#7dd3fc',
        icon: '❖',
    },
    KEEPER: {
        label: 'Keeper · Cộng hưởng',
        badgeBg: '#0b0b2e',
        borderColor: '#ec4899',
        icon: '◉',
    },
};

// 3. GLSL Shader: Biến dạng sóng âm & Hòa tan vật cản (`uProgress`, `uOrigin`) trên `Room_Environment`
const ENVIRONMENT_DISSOLVE_VERTEX_PATCH = /* glsl */ `
    uniform float uProgress;
    uniform vec3 uOrigin;
    varying vec3 vWorldPos;
    varying float vWaveFactor;
`;

const ENVIRONMENT_DISSOLVE_VERTEX_MAIN = /* glsl */ `
  vec4 worldPositionTemp = modelMatrix * vec4(transformed, 1.0);
    vWorldPos = worldPositionTemp.xyz;
    float distToOrigin = distance(vWorldPos, uOrigin);
  float waveFront = uProgress * 28.0;
  float waveBand = exp(-pow(distToOrigin - waveFront, 2.0) * 0.45);
  vWaveFactor = waveBand * step(0.01, uProgress) * step(uProgress, 0.99);
    vec3 radialDir = normalize(vWorldPos - uOrigin + vec3(0.0001));
  transformed += radialDir * vWaveFactor * 0.28;
`;

const ENVIRONMENT_DISSOLVE_FRAGMENT_PATCH = /* glsl */ `
    uniform float uProgress;
    uniform vec3 uOrigin;
    varying vec3 vWorldPos;
    varying float vWaveFactor;

    float hash31(vec3 p3) {
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
`;

const ENVIRONMENT_DISSOLVE_FRAGMENT_MAIN = /* glsl */ `
    float distFromPortal = distance(vWorldPos, uOrigin);
  float noiseVal = hash31(floor(vWorldPos * 6.0));
    float obstacleMask = step(distFromPortal, 6.5);
  float dissolveCutoff = uProgress * 1.35 - (distFromPortal / 9.0) * 0.35;

    if (obstacleMask > 0.5 && uProgress > 0.05 && noiseVal < dissolveCutoff) {
    discard;
}

  float edgeGlow = smoothstep(dissolveCutoff - 0.12, dissolveCutoff, noiseVal) * obstacleMask * step(0.05, uProgress);
    vec3 sonicEdgeColor = mix(vec3(0.99, 0.83, 0.30), vec3(0.0, 0.92, 1.0), uProgress);
  totalEmissiveRadiance += sonicEdgeColor * (edgeGlow * 2.8 + vWaveFactor * 2.2);
`;

// 4. GLSL Shader: Bề mặt Cổng Không Gian (Chuyển từ mặt gương gợn sóng sang RenderTarget xuyên thấu)
const PORTAL_SURFACE_VERTEX_SHADER = /* glsl */ `
    varying vec2 vUv;
    varying vec4 vClipPos;
    void main() {
    vUv = uv;
    vClipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = vClipPos;
}
`;

const PORTAL_SURFACE_FRAGMENT_SHADER = /* glsl */ `
    uniform sampler2D uRenderTargetTex;
    uniform float uTime;
    uniform float uEmissiveIntensity;
    uniform float uChargeProgress;
    uniform vec3 uBaseColor;
    uniform vec3 uActiveColor;

    varying vec2 vUv;
    varying vec4 vClipPos;

    void main() {
    vec2 ndc = (vClipPos.xy / max(vClipPos.w, 0.0001)) * 0.5 + 0.5;
    vec2 centeredUv = vUv - 0.5;
    float radius = length(centeredUv);
    float angle = atan(centeredUv.y, centeredUv.x);

    float ripple = sin(radius * 26.0 - uTime * 4.2 + angle * 3.0) * 0.025 * (1.0 - uChargeProgress);
    vec2 sampleUv = clamp(ndc + vec2(ripple), 0.002, 0.998);

    vec4 destinationColor = texture2D(uRenderTargetTex, sampleUv);

    float vortex = sin(radius * 32.0 - uTime * 6.0) * 0.5 + 0.5;
    float rimGlow = smoothstep(0.32, 0.5, radius);
    vec3 energyTone = mix(uBaseColor, uActiveColor, clamp((uEmissiveIntensity - 0.1) / 3.4, 0.0, 1.0));
    vec3 dormantLiquid = energyTone * (0.25 + vortex * 0.35) * uEmissiveIntensity;

    vec3 finalRgb = mix(dormantLiquid, destinationColor.rgb, smoothstep(0.15, 0.95, uChargeProgress));
    finalRgb += energyTone * rimGlow * (0.45 * uEmissiveIntensity);

    gl_FragColor = vec4(finalRgb, 1.0);
}
`;

export type PortalSceneProps = ThreeElements['group'] & {
    sessionToken: string;
    zoneId?: string;
    destinationZoneId?: string;
    portalId?: string;
    targetId?: string;
    targetPhrase?: string;
    targetIPA?: string;
    studentId: string;
    studentRole: SquadRole;
    squadId?: string;
    squadSize?: number;
    playerPosition: THREE.Vector3;
    studentAvatars?: StudentAvatarData[];
    onResonanceBroadcast?: (payload: PortalResonancePayload) => void;
    onZoneWarp?: (nextZoneId: string) => void;
};

export function PortalScene({
    sessionToken,
    zoneId = 'mv-01-alexandria',
    destinationZoneId = 'mv-02-cyberbabel',
    portalId = 'portal_gate_mv01_to_mv02',
    targetId = 'q101s',
    targetPhrase = 'Although submerged, the knowledge endures',
    targetIPA = '/ɔːlˈðoʊ sʌbˈmɜːrdʒd ðə ˈnɒlɪdʒ ɪnˈdjʊərz/',
    studentId,
    studentRole,
    squadId = 'squad_alpha',
    squadSize = 4,
    playerPosition,
    studentAvatars = [],
    onResonanceBroadcast,
    onZoneWarp,
    ...groupProps
}: PortalSceneProps) {
    // Khai báo đầy đủ cả `nodes` và `materials` từ `useGLTF('/models/portal_scene.glb')`
    const { nodes, materials } = useGLTF(PORTAL_GLB_PATH) as unknown as PortalGLTFResult;
    const { gl, camera } = useThree();

    const portalMeshRef = useRef<THREE.Mesh>(null);
    const environmentMeshRef = useRef<THREE.Mesh>(null);
    const destinationCameraRef = useRef<THREE.PerspectiveCamera>(null);

    const [fallbackMode, setFallbackMode] = useState<'TYPED_DICTATION' | 'TILE_SORT'>(
        'TYPED_DICTATION'
    );
    const [typedDraft, setTypedDraft] = useState<string>('');
    const [selectedTiles, setSelectedTiles] = useState<string[]>([]);
    const [isListeningMic, setIsListeningMic] = useState<boolean>(false);

    const {
        phase,
        setPhase,
        slot,
        speechScore,
        setSpeechScore,
        resonancePercent,
        voiceAttemptsUsed,
        fallbackActive,
        xpMultiplier,
        petState,
        isPortalLocked,
        squadVocalizations,
        requiredQuorum,
        submitSpeechAttempt,
        completeNonBlockingFallback,
        claimGoldenChallenge,
        markPortalStabilized,
        triggerWarpTransition,
    } = usePortalQuestState({
        sessionToken,
        zoneId,
        destinationZoneId,
        portalId,
        targetId,
        targetPhrase,
        studentId,
        role: studentRole,
        squadId,
        squadSize,
        onResonanceBroadcast,
        onZoneWarp,
    });

    // Biến `questState` và `studentRoleData` tường minh để sử dụng trong HUD và logic
    const questState: QuestState = phase;
    const studentRoleData: RoleMetaInfo = ROLE_META[studentRole];

    // ---------------------------------------------------------------------------
    // 1. Offscreen RenderTarget & Secondary Destination Scene Setup
    // ---------------------------------------------------------------------------
    const portalRenderTarget = useMemo(() => {
        return new THREE.WebGLRenderTarget(1024, 1024, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            stencilBuffer: false,
            depthBuffer: true,
        });
    }, []);

    useEffect(() => {
        return () => {
            portalRenderTarget.dispose();
        };
    }, [portalRenderTarget]);

    const destinationPreviewScene = useMemo(() => {
        const previewScene = new THREE.Scene();
        previewScene.background = new THREE.Color('#0b0b2e');

        const ambient = new THREE.AmbientLight('#7dd3fc', 0.85);
        const dirLight = new THREE.DirectionalLight('#fcd34d', 2.4);
        dirLight.position.set(6, 12, 8);
        previewScene.add(ambient, dirLight);

        const pillarGeo = new THREE.CylinderGeometry(0.45, 0.55, 6, 16);
        const pillarMat = new THREE.MeshStandardMaterial({
            color: '#1b1448',
            roughness: 0.3,
            metalness: 0.7,
            emissive: new THREE.Color('#6ee7b7'),
            emissiveIntensity: 0.35,
        });

        for (let i = 0; i < 6; i++) {
            const mesh = new THREE.Mesh(pillarGeo, pillarMat);
            const side = i % 2 === 0 ? -1 : 1;
            const depth = -4 - Math.floor(i / 2) * 5;
            mesh.position.set(side * 3.2, 2.5, depth);
            previewScene.add(mesh);
        }

        const coreGeo = new THREE.OctahedronGeometry(1.3, 1);
        const coreMat = new THREE.MeshStandardMaterial({
            color: '#fcd34d',
            emissive: new THREE.Color('#ec4899'),
            emissiveIntensity: 1.8,
            roughness: 0.15,
            metalness: 0.9,
        });
        const coreMesh = new THREE.Mesh(coreGeo, coreMat);
        coreMesh.position.set(0, 2.2, -10);
        coreMesh.name = 'Destination_Core';
        previewScene.add(coreMesh);

        return previewScene;
    }, []);

    // ---------------------------------------------------------------------------
    // 2. Portal Material & Environment Radial Dissolve Shader Binding
    // ---------------------------------------------------------------------------
    const portalWorldOrigin = useMemo(() => {
        if (!nodes?.Magic_Portal) return new THREE.Vector3(0, 1.5, 0);
        const box = new THREE.Box3().setFromObject(nodes.Magic_Portal);
        const center = new THREE.Vector3();
        box.getCenter(center);
        return center;
    }, [nodes]);

    // Tọa độ gốc camera cổng không gian (`portalCameraOrigin`)
    const portalCameraOrigin = useMemo(() => {
        return portalWorldOrigin.clone();
    }, [portalWorldOrigin]);

    const portalPbrMaterial = useMemo(() => {
        const sourceMaterial =
            nodes?.Magic_Portal?.material ||
            materials?.Magic_Portal ||
            new THREE.MeshStandardMaterial({ color: '#1b1448' });

        const baseMat = sourceMaterial.clone() as THREE.MeshStandardMaterial;
        baseMat.emissive = new THREE.Color('#bb2626');
        baseMat.emissiveIntensity = 0.1;
        baseMat.roughness = 0.22;
        baseMat.metalness = 0.82;
        return baseMat;
    }, [nodes, materials]);

    const portalSurfaceShaderMaterial = useMemo(() => {
        return new THREE.ShaderMaterial({
            uniforms: {
                uRenderTargetTex: { value: portalRenderTarget.texture },
                uTime: { value: 0 },
                uEmissiveIntensity: { value: 0.1 },
                uChargeProgress: { value: 0.0 },
                uBaseColor: { value: new THREE.Color('#992222') },
                uActiveColor: { value: new THREE.Color('#00f5d4') },
            },
            vertexShader: PORTAL_SURFACE_VERTEX_SHADER,
            fragmentShader: PORTAL_SURFACE_FRAGMENT_SHADER,
            transparent: true,
            depthWrite: true,
        });
    }, [portalRenderTarget.texture]);

    const environmentShaderUniforms = useMemo(
        () => ({
            uProgress: { value: 0.0 },
            uOrigin: { value: portalWorldOrigin.clone() },
        }),
        [portalWorldOrigin]
    );

    const environmentMaterial = useMemo(() => {
        const sourceEnvMat =
            nodes?.Room_Environment?.material ||
            materials?.Room_Environment ||
            new THREE.MeshStandardMaterial({
                color: '#1b1448',
                roughness: 0.65,
                metalness: 0.25,
            });

        const envMat = sourceEnvMat.clone() as THREE.MeshStandardMaterial;

        envMat.onBeforeCompile = (shader) => {
            shader.uniforms.uProgress = environmentShaderUniforms.uProgress;
            shader.uniforms.uOrigin = environmentShaderUniforms.uOrigin;

            shader.vertexShader =
                ENVIRONMENT_DISSOLVE_VERTEX_PATCH +
                '\n' +
                shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    `#include <begin_vertex>\n${ENVIRONMENT_DISSOLVE_VERTEX_MAIN}`
                );

            shader.fragmentShader =
                ENVIRONMENT_DISSOLVE_FRAGMENT_PATCH +
                '\n' +
                shader.fragmentShader.replace(
                    '#include <emissivemap_fragment>',
                    `#include <emissivemap_fragment>\n${ENVIRONMENT_DISSOLVE_FRAGMENT_MAIN}`
                );
        };
        envMat.needsUpdate = true;
        return envMat;
    }, [nodes, materials, environmentShaderUniforms]);

    // ---------------------------------------------------------------------------
    // 3. Positional 3D Web Audio API Formant Synthesizer (`AudioContext`, `PannerNode`, `BiquadFilterNode`)
    // ---------------------------------------------------------------------------
    const audioNodesRef = useRef<{
        ctx: AudioContext;
        osc: OscillatorNode;
        subOsc: OscillatorNode;
        formantFilter: BiquadFilterNode;
        gain: GainNode;
        panner: PannerNode;
    } | null>(null);

    const ensureSpatialAudioInitialized = useCallback(() => {
        if (audioNodesRef.current || typeof window === 'undefined') return;
        const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const subOsc = ctx.createOscillator();
        const formantFilter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        const panner = ctx.createPanner();

        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = 2.0;
        panner.maxDistance = 35.0;
        panner.rolloffFactor = 1.2;
        panner.coneInnerAngle = 360;

        panner.positionX.setValueAtTime(portalWorldOrigin.x, ctx.currentTime);
        panner.positionY.setValueAtTime(portalWorldOrigin.y, ctx.currentTime);
        panner.positionZ.setValueAtTime(portalWorldOrigin.z, ctx.currentTime);

        formantFilter.type = 'bandpass';
        formantFilter.frequency.setValueAtTime(320, ctx.currentTime);
        formantFilter.Q.setValueAtTime(6.5, ctx.currentTime);

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(110, ctx.currentTime);
        subOsc.type = 'triangle';
        subOsc.frequency.setValueAtTime(220, ctx.currentTime);

        gain.gain.setValueAtTime(0.001, ctx.currentTime);

        osc.connect(formantFilter);
        subOsc.connect(formantFilter);
        formantFilter.connect(gain);
        gain.connect(panner);
        panner.connect(ctx.destination);

        osc.start();
        subOsc.start();

        audioNodesRef.current = {
            ctx,
            osc,
            subOsc,
            formantFilter,
            gain,
            panner,
        };
    }, [portalWorldOrigin]);

    useEffect(() => {
        return () => {
            if (audioNodesRef.current) {
                try {
                    audioNodesRef.current.osc.stop();
                    audioNodesRef.current.subOsc.stop();
                    void audioNodesRef.current.ctx.close();
                } catch {
                    // Ignore already closed context
                }
                audioNodesRef.current = null;
            }
        };
    }, []);

    // ---------------------------------------------------------------------------
    // 4. Web Speech API Synchronized Gesture Handler (iOS / Chrome / Safari safe)
    // ---------------------------------------------------------------------------
    const handleStartVoiceCalibration = useCallback(() => {
        ensureSpatialAudioInitialized();
        if (audioNodesRef.current?.ctx.state === 'suspended') {
            void audioNodesRef.current.ctx.resume();
        }

        setPhase('PHONETIC_CHALLENGE');

        const SpeechRec =
            typeof window !== 'undefined'
                ? (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
                    .SpeechRecognition ||
                (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
                : null;

        if (!SpeechRec) {
            void submitSpeechAttempt({ mode: 'shadow', transcript: '', durationMs: 0 });
            return;
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const recognition = new (SpeechRec as any)();
        recognition.lang = 'en-US';
        recognition.interimResults = true;
        recognition.maxAlternatives = 5;
        recognition.continuous = false;

        const startTime = performance.now();
        setIsListeningMic(true);

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recognition.onresult = (event: any) => {
            const result = event.results[event.results.length - 1];
            const topAlt = result[0];
            const confidence =
                typeof topAlt.confidence === 'number' && topAlt.confidence > 0
                    ? topAlt.confidence
                    : 0.82;

            if (!result.isFinal) {
                setSpeechScore(Math.round(confidence * 92));
            } else {
                setIsListeningMic(false);
                const durationMs = Math.max(450, Math.round(performance.now() - startTime));
                void submitSpeechAttempt({
                    mode: 'shadow',
                    transcript: topAlt.transcript,
                    confidence,
                    durationMs,
                });
            }
        };

        recognition.onerror = () => {
            setIsListeningMic(false);
            void submitSpeechAttempt({ mode: 'shadow', transcript: '', durationMs: 500 });
        };

        recognition.onend = () => {
            setIsListeningMic(false);
        };

        recognition.start();
    }, [ensureSpatialAudioInitialized, setPhase, setSpeechScore, submitSpeechAttempt]);

    // ---------------------------------------------------------------------------
    // 5. Per-Frame Render Loop: Emissive Scaling, Oblique Clipping, AABB Collision & Audio
    // ---------------------------------------------------------------------------
    const portalBoundingBox = useMemo(() => new THREE.Box3(), []);
    const playerColliderBox = useMemo(() => new THREE.Box3(), []);
    const playerBoxSize = useMemo(() => new THREE.Vector3(0.8, 1.8, 0.8), []);
    const portalWorldPos = useMemo(() => new THREE.Vector3(), []);
    const portalWorldQuat = useMemo(() => new THREE.Quaternion(), []);
    const portalNormal = useMemo(() => new THREE.Vector3(), []);
    const clipPlane = useMemo(() => new THREE.Plane(), []);
    const clipVector = useMemo(() => new THREE.Vector4(), []);
    const qVec = useMemo(() => new THREE.Vector4(), []);
    const cameraWorldPos = useMemo(() => new THREE.Vector3(), []);
    const cameraForward = useMemo(() => new THREE.Vector3(), []);
    const cameraUp = useMemo(() => new THREE.Vector3(), []);

    useFrame((state, delta) => {
        const elapsedTime = state.clock.getElapsedTime();

        // A. Scale `emissiveIntensity` linearly from 0.1 (idle) to 3.5 (100% accuracy)
        const normalizedAccuracy = THREE.MathUtils.clamp(speechScore / 100, 0, 1);
        const targetEmissiveIntensity = 0.1 + normalizedAccuracy * 3.4;

        portalPbrMaterial.emissiveIntensity = THREE.MathUtils.lerp(
            portalPbrMaterial.emissiveIntensity,
            targetEmissiveIntensity,
            delta * 5.0
        );

        const targetColor = new THREE.Color().lerpColors(
            new THREE.Color('#992222'),
            new THREE.Color('#00f5d4'),
            normalizedAccuracy
        );
        portalPbrMaterial.emissive.lerp(targetColor, delta * 4.5);

        portalSurfaceShaderMaterial.uniforms.uTime.value = elapsedTime;
        portalSurfaceShaderMaterial.uniforms.uEmissiveIntensity.value =
            portalPbrMaterial.emissiveIntensity;

        const targetCharge = !isPortalLocked
            ? 1.0
            : THREE.MathUtils.clamp(resonancePercent / 100, 0, 0.95);
        const nextCharge = THREE.MathUtils.lerp(
            portalSurfaceShaderMaterial.uniforms.uChargeProgress.value,
            targetCharge,
            delta * 2.5
        );
        portalSurfaceShaderMaterial.uniforms.uChargeProgress.value = nextCharge;

        if (questState === 'PORTAL_CHARGING' && nextCharge >= 0.98) {
            markPortalStabilized();
        }

        // B. Update Radial Displacement / Dissolve Shader on `Room_Environment`
        const targetDissolve = !isPortalLocked ? 1.0 : normalizedAccuracy >= 0.85 ? 0.65 : 0.0;
        environmentShaderUniforms.uProgress.value = THREE.MathUtils.lerp(
            environmentShaderUniforms.uProgress.value,
            targetDissolve,
            delta * 2.2
        );

        if (portalMeshRef.current) {
            portalMeshRef.current.getWorldPosition(portalWorldPos);
            portalMeshRef.current.getWorldQuaternion(portalWorldQuat);
            environmentShaderUniforms.uOrigin.value.copy(portalWorldPos);
        }

        // C. Update 3D Web Audio API Panner & Formant Pitch Resonance
        if (audioNodesRef.current) {
            const { ctx, osc, subOsc, formantFilter, gain, panner } = audioNodesRef.current;
            const now = ctx.currentTime;

            camera.getWorldPosition(cameraWorldPos);
            camera.getWorldDirection(cameraForward);
            cameraUp.copy(camera.up).applyQuaternion(camera.quaternion);

            if (ctx.listener.positionX) {
                ctx.listener.positionX.setValueAtTime(cameraWorldPos.x, now);
                ctx.listener.positionY.setValueAtTime(cameraWorldPos.y, now);
                ctx.listener.positionZ.setValueAtTime(cameraWorldPos.z, now);
                ctx.listener.forwardX.setValueAtTime(cameraForward.x, now);
                ctx.listener.forwardY.setValueAtTime(cameraForward.y, now);
                ctx.listener.forwardZ.setValueAtTime(cameraForward.z, now);
                ctx.listener.upX.setValueAtTime(cameraUp.x, now);
                ctx.listener.upY.setValueAtTime(cameraUp.y, now);
                ctx.listener.upZ.setValueAtTime(cameraUp.z, now);
            }

            panner.positionX.setValueAtTime(portalWorldPos.x, now);
            panner.positionY.setValueAtTime(portalWorldPos.y, now);
            panner.positionZ.setValueAtTime(portalWorldPos.z, now);

            const baseFreq = normalizedAccuracy >= 0.85 ? 220 : 110 + normalizedAccuracy * 85;
            const formantFreq = 320 + normalizedAccuracy * 1480;
            const targetGain =
                isListeningMic || !isPortalLocked ? 0.08 + normalizedAccuracy * 0.14 : 0.015;

            osc.frequency.setTargetAtTime(baseFreq, now, 0.08);
            subOsc.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.08);
            formantFilter.frequency.setTargetAtTime(formantFreq, now, 0.08);
            gain.gain.setTargetAtTime(targetGain, now, 0.12);
        }

        // D. Offscreen RenderTarget Camera Alignment & Oblique Near-Plane Clipping Matrix
        if (destinationCameraRef.current && portalMeshRef.current) {
            const destCam = destinationCameraRef.current;

            destCam.position.copy(camera.position).sub(portalCameraOrigin).add(portalWorldPos);
            destCam.quaternion.copy(camera.quaternion);
            if (camera instanceof THREE.PerspectiveCamera) {
                destCam.fov = camera.fov;
                destCam.aspect = camera.aspect;
            }
            destCam.updateMatrixWorld(true);
            destCam.updateProjectionMatrix();

            portalNormal.set(0, 0, 1).applyQuaternion(portalWorldQuat).normalize();
            clipPlane.setFromNormalAndCoplanarPoint(portalNormal, portalWorldPos);
            clipPlane.applyMatrix4(destCam.matrixWorldInverse);

            clipVector.set(
                clipPlane.normal.x,
                clipPlane.normal.y,
                clipPlane.normal.z,
                clipPlane.constant
            );

            if (clipVector.w < 0) {
                const proj = destCam.projectionMatrix.elements;
                qVec.x = (Math.sign(clipVector.x) + proj[8]) / proj[0];
                qVec.y = (Math.sign(clipVector.y) + proj[9]) / proj[5];
                qVec.z = -1.0;
                qVec.w = (1.0 + proj[10]) / proj[14];

                const scale = 2.0 / clipVector.dot(qVec);
                clipVector.multiplyScalar(scale);

                proj[2] = clipVector.x;
                proj[6] = clipVector.y;
                proj[10] = clipVector.z + 1.0;
                proj[14] = clipVector.w;
            }

            const destCore = destinationPreviewScene.getObjectByName('Destination_Core');
            if (destCore) {
                destCore.rotation.y = elapsedTime * 0.8;
                destCore.rotation.x = elapsedTime * 0.4;
            }

            const previousTarget = gl.getRenderTarget();
            gl.setRenderTarget(portalRenderTarget);
            gl.clear();
            gl.render(destinationPreviewScene, destCam);
            gl.setRenderTarget(previousTarget);
        }

        // E. AABB Bounding Box Collision Detector (`THREE.Box3`) around `Magic_Portal`
        if (portalMeshRef.current && questState === 'PORTAL_STABILIZED') {
            portalBoundingBox.setFromObject(portalMeshRef.current);
            portalBoundingBox.expandByVector(new THREE.Vector3(0.4, 0.5, 0.35));
            playerColliderBox.setFromCenterAndSize(playerPosition, playerBoxSize);

            if (portalBoundingBox.intersectsBox(playerColliderBox)) {
                triggerWarpTransition();
            }
        }
    });

    const wordTiles = useMemo(() => {
        const tokens = targetPhrase.split(/\s+/);
        return [...tokens].sort((a, b) => a.localeCompare(b));
    }, [targetPhrase]);

    const handleTileToggle = useCallback(
        (word: string) => {
            setSelectedTiles((prev) => {
                const next = [...prev, word];
                const candidateSentence = next.join(' ');
                if (next.length === wordTiles.length) {
                    void completeNonBlockingFallback(candidateSentence);
                }
                return next;
            });
        },
        [completeNonBlockingFallback, wordTiles.length]
    );

    const isSlotGateOpen = slot === null || slot.open;

    return (
        <group {...groupProps} dispose={null}>
            {/* Secondary Offscreen Camera for RenderTarget Spatial Portal */}
            <PerspectiveCamera
                ref={destinationCameraRef}
                makeDefault={false}
                fov={60}
                near={0.1}
                far={250}
            />

            {/* 1. Extracted `Room_Environment` Mesh with Radial Displacement & Dissolve Shader */}
            <mesh
                ref={environmentMeshRef}
                geometry={nodes.Room_Environment.geometry}
                material={environmentMaterial}
                receiveShadow
                castShadow
            />

            {/* 2. Extracted `Magic_Portal` Mesh with Dynamic Emissive Driver & Spatial RenderTarget Surface */}
            <group>
                <mesh
                    ref={portalMeshRef}
                    name="Magic_Portal"
                    geometry={nodes.Magic_Portal.geometry}
                    material={portalPbrMaterial}
                    castShadow
                />
                {/* Inner RenderTarget Portal Mask mapped onto `nodes.Magic_Portal.geometry` */}
                <mesh
                    geometry={nodes.Magic_Portal.geometry}
                    material={portalSurfaceShaderMaterial}
                    scale={[0.96, 0.96, 0.96]}
                />
            </group>

            {/* 3. Dynamic Point Light driven by Speech Evaluation Score (0.1 -> 3.5) */}
            <pointLight
                position={[
                    portalWorldOrigin.x,
                    portalWorldOrigin.y + 1.2,
                    portalWorldOrigin.z + 0.6,
                ]}
                intensity={0.1 + (speechScore / 100) * 3.4}
                distance={14}
                color={speechScore >= 85 ? '#00f5d4' : '#fcd34d'}
            />

            {/* 4. WP5 Student Avatars with Squad Role Badges & Team Color Tints */}
            {studentAvatars.map((student) => {
                const roleMeta = ROLE_META[student.role];
                return (
                    <group
                        key={student.studentId}
                        position={student.position}
                        rotation={[0, student.rotationY, 0]}
                    >
                        {/* Team Color Ring at Avatar Feet */}
                        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
                            <ringGeometry args={[0.42, 0.56, 24]} />
                            <meshBasicMaterial color={student.color} side={THREE.DoubleSide} />
                        </mesh>

                        {/* Student Capsule Avatar with Team Color Tint */}
                        <mesh position={[0, 0.85, 0]} castShadow>
                            <capsuleGeometry args={[0.32, 0.85, 8, 16]} />
                            <meshStandardMaterial
                                color={student.color}
                                roughness={0.35}
                                metalness={0.2}
                            />
                        </mesh>

                        {/* Floating Spatial Badge (Leader, Scout, Decoder, Keeper) */}
                        <Html position={[0, 2.05, 0]} center distanceFactor={10}>
                            <div
                                style={{
                                    background: roleMeta.badgeBg,
                                    border: `2px solid ${roleMeta.borderColor}`,
                                    color: '#fff7e0',
                                    padding: '3px 8px',
                                    borderRadius: '4px',
                                    fontSize: '12px',
                                    fontFamily: 'var(--font-body, sans-serif)',
                                    whiteSpace: 'nowrap',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    boxShadow: '0 2px 8px rgba(11,11,46,0.65)',
                                }}
                            >
                                <span style={{ color: roleMeta.borderColor, fontWeight: 700 }}>
                                    {roleMeta.icon}
                                </span>
                                <span style={{ fontWeight: 600 }}>{student.nickname}</span>
                                <span style={{ opacity: 0.85, fontSize: '11px' }}>
                                    ({roleMeta.label})
                                </span>
                            </div>
                        </Html>
                    </group>
                );
            })}

            {/* 5. Spatial UI HUD Anchored Near `Magic_Portal` (WP7 Schedule + WP8 Speech + 3-Attempt Fallback) */}
            <Html
                position={[portalWorldOrigin.x, portalWorldOrigin.y + 2.35, portalWorldOrigin.z]}
                center
                distanceFactor={8}
            >
                <div
                    style={{
                        width: '360px',
                        background: 'rgba(11, 11, 46, 0.88)',
                        backdropFilter: 'blur(14px)',
                        border: '2px solid #fcd34d',
                        borderRadius: '6px',
                        padding: '14px',
                        color: '#fff7e0',
                        fontFamily: 'var(--font-body, sans-serif)',
                        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.55)',
                    }}
                >
                    {/* Header: Quest State, Role Badge & Lumi Companion Status */}
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '8px',
                        }}
                    >
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#fcd34d' }}>
                            {studentRoleData.icon} {studentRoleData.label}
                        </span>
                        <span style={{ fontSize: '12px', color: '#6ee7b7' }}>
                            Lumi: {petState.toUpperCase()} · {questState}
                        </span>
                    </div>

                    {/* WP7 Class Slot Gate & Golden Challenge Banner */}
                    {!isSlotGateOpen && (
                        <div
                            style={{
                                background: 'rgba(251, 146, 60, 0.2)',
                                border: '1px solid #fb923c',
                                padding: '8px',
                                borderRadius: '4px',
                                fontSize: '13px',
                                marginBottom: '10px',
                            }}
                        >
                            Chưa tới điểm hỏi — chờ đồng hồ lịch trận mở cổng nhé.
                        </div>
                    )}

                    {slot?.golden && !slot.goldenTaken && isSlotGateOpen && (
                        <div
                            style={{
                                marginBottom: '10px',
                                display: 'flex',
                                gap: '8px',
                                alignItems: 'center',
                            }}
                        >
                            <button
                                type="button"
                                onClick={() => void claimGoldenChallenge()}
                                style={{
                                    minHeight: '44px',
                                    flex: 1,
                                    background: '#fcd34d',
                                    color: '#1b1448',
                                    fontWeight: 700,
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    fontSize: '14px',
                                }}
                            >
                                ✦ Nhận Thử Thách Vàng (×2 Xu)
                            </button>
                        </div>
                    )}

                    {/* Target Phrase & Phonetic Guide */}
                    <div style={{ marginBottom: '10px' }}>
                        <div
                            style={{
                                fontSize: '16px',
                                fontWeight: 700,
                                color: '#ffffff',
                                marginBottom: '4px',
                            }}
                        >
                            “{targetPhrase}”
                        </div>
                        {(voiceAttemptsUsed >= 1 || studentRole === 'DECODER') && (
                            <div style={{ fontSize: '13px', color: '#7dd3fc' }}>
                                Pronunciation guide: {targetIPA}
                            </div>
                        )}
                    </div>

                    {/* Pronunciation Score & Quorum Resonance Progress */}
                    <div
                        style={{
                            fontSize: '13px',
                            marginBottom: '10px',
                            display: 'flex',
                            justifyContent: 'space-between',
                        }}
                    >
                        <span>Pronunciation score: {speechScore}%</span>
                        <span>
                            Cộng hưởng: {squadVocalizations}/{requiredQuorum} (
                            {Math.round(resonancePercent)}%)
                        </span>
                    </div>

                    {/* Primary Voice Gate vs Non-Blocking 3-Attempt Fallback UI */}
                    {!fallbackActive ? (
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                                type="button"
                                disabled={!isSlotGateOpen || isListeningMic}
                                onClick={handleStartVoiceCalibration}
                                style={{
                                    minHeight: '44px',
                                    flex: 1,
                                    background: isListeningMic ? '#ec4899' : '#fb923c',
                                    color: '#1b1448',
                                    fontWeight: 700,
                                    fontSize: '15px',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: isSlotGateOpen ? 'pointer' : 'not-allowed',
                                }}
                            >
                                {isListeningMic
                                    ? 'Đang nghe... (Listening)'
                                    : `🎤 Phát âm mở cổng (${3 - voiceAttemptsUsed} lượt còn)`}
                            </button>
                        </div>
                    ) : (
                        <div
                            style={{
                                borderTop: '1px solid rgba(252, 211, 77, 0.35)',
                                paddingTop: '10px',
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    marginBottom: '8px',
                                    fontSize: '12px',
                                }}
                            >
                                <span style={{ color: '#fcd34d', fontWeight: 600 }}>
                                    Chế độ hỗ trợ (Nhận {Math.round(xpMultiplier * 100)}% XP cơ bản)
                                </span>
                                <div style={{ display: 'flex', gap: '4px' }}>
                                    <button
                                        type="button"
                                        onClick={() => setFallbackMode('TYPED_DICTATION')}
                                        style={{
                                            background:
                                                fallbackMode === 'TYPED_DICTATION' ? '#7dd3fc' : '#1b1448',
                                            color:
                                                fallbackMode === 'TYPED_DICTATION' ? '#1b1448' : '#fff7e0',
                                            border: '1px solid #7dd3fc',
                                            borderRadius: '3px',
                                            padding: '2px 6px',
                                            fontSize: '11px',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Gõ câu
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedTiles([]);
                                            setFallbackMode('TILE_SORT');
                                        }}
                                        style={{
                                            background: fallbackMode === 'TILE_SORT' ? '#7dd3fc' : '#1b1448',
                                            color: fallbackMode === 'TILE_SORT' ? '#1b1448' : '#fff7e0',
                                            border: '1px solid #7dd3fc',
                                            borderRadius: '3px',
                                            padding: '2px 6px',
                                            fontSize: '11px',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Ghép từ
                                    </button>
                                </div>
                            </div>

                            {fallbackMode === 'TYPED_DICTATION' ? (
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    <input
                                        type="text"
                                        value={typedDraft}
                                        onChange={(e) => setTypedDraft(e.target.value)}
                                        placeholder="Gõ lại câu mục tiêu..."
                                        style={{
                                            flex: 1,
                                            minHeight: '44px',
                                            padding: '0 10px',
                                            borderRadius: '4px',
                                            border: '1px solid #c4b5fd',
                                            background: '#1b1448',
                                            color: '#fff7e0',
                                            fontSize: '15px',
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => void completeNonBlockingFallback(typedDraft)}
                                        style={{
                                            minHeight: '44px',
                                            padding: '0 14px',
                                            background: '#6ee7b7',
                                            color: '#1b1448',
                                            fontWeight: 700,
                                            border: 'none',
                                            borderRadius: '4px',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Mở cổng
                                    </button>
                                </div>
                            ) : (
                                <div>
                                    <div
                                        style={{
                                            minHeight: '38px',
                                            background: '#1b1448',
                                            border: '1px dashed #7dd3fc',
                                            borderRadius: '4px',
                                            padding: '6px',
                                            marginBottom: '8px',
                                            fontSize: '14px',
                                        }}
                                    >
                                        {selectedTiles.join(' ') || 'Chạm các thẻ từ theo đúng thứ tự...'}
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                        {wordTiles.map((word, idx) => (
                                            <button
                                                key={`${word}-${idx}`}
                                                type="button"
                                                onClick={() => handleTileToggle(word)}
                                                style={{
                                                    minHeight: '44px',
                                                    padding: '6px 10px',
                                                    background: '#0b0b2e',
                                                    color: '#fcd34d',
                                                    border: '1px solid #fcd34d',
                                                    borderRadius: '4px',
                                                    fontSize: '14px',
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                {word}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Portal Ready Step-Through Indicator */}
                    {questState === 'PORTAL_STABILIZED' && (
                        <div
                            style={{
                                marginTop: '10px',
                                padding: '8px',
                                background: 'rgba(110, 231, 183, 0.2)',
                                border: '1px solid #6ee7b7',
                                borderRadius: '4px',
                                color: '#6ee7b7',
                                fontWeight: 700,
                                fontSize: '13px',
                                textAlign: 'center',
                            }}
                        >
                            Cổng không gian đã ổn định! Điều khiển nhân vật bước qua cổng để xuyên không.
                        </div>
                    )}
                </div>
            </Html>
        </group>
    );
}

useGLTF.preload(PORTAL_GLB_PATH);