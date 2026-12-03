// src/components/3D/usePortalQuestState.ts
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

export type QuestState =
    | 'UNINITIALIZED'
    | 'EXPLORATION'
    | 'INVESTIGATION'
    | 'PUZZLE_DEDUCTION'
    | 'PHONETIC_CHALLENGE'
    | 'FALLBACK_SELECTION'
    | 'PORTAL_CHARGING'
    | 'PORTAL_STABILIZED'
    | 'WARP_TRANSITION';

export type QuestStateMachinePhase = QuestState;

export type SquadRole = 'LEADER' | 'SCOUT' | 'DECODER' | 'KEEPER';

export type PetState = 'idle' | 'listening' | 'celebrate' | 'coach';

export interface ClassSlotView {
    id: string;
    kind: 'point' | 'chot';
    stage: number;
    chain: number;
    questions: number;
    golden: boolean;
    goldenTaken: boolean;
    open: boolean;
    opensAt: number | null;
    closesAt: number | null;
}

export interface SpeechGameEffect {
    kind: 'portal_open';
    pet: PetState;
}

export interface SpeechAttemptResponse {
    targetId: string;
    accepted: boolean;
    reason?: 'too_short' | 'no_attempts_left' | 'voice_disabled' | 'unknown_target';
    score: number;
    passed: boolean;
    stars: 0 | 1 | 2 | 3;
    almost?: true;
    attemptNo: number;
    attemptsLeft: number;
    bestScore: number;
    weakWords?: string[];
    hint?: 'mouth_shape';
    coins?: number;
    effect?: SpeechGameEffect;
}

export interface StudentAvatarData {
    studentId: string;
    nickname: string;
    role: SquadRole;
    squadId: string;
    color: string;
    position: [number, number, number];
    rotationY: number;
}

export interface PortalResonancePayload {
    eventName: 'PORTAL_RESONANCE_UPDATE';
    timestamp: number;
    portalId: string;
    sourceActor: {
        studentId: string;
        role: SquadRole;
        squadId: string;
    };
    metrics: {
        recognizedText: string;
        phonemeAccuracyScore: number;
        currentResonancePercent: number;
        isLocked: boolean;
    };
    renderTargetDirectives: {
        active: boolean;
        destinationZoneId: string;
        portalMeshName: string;
        renderTargetResolution: [number, number];
        nearClipPlaneOblique: boolean;
    };
}

export interface UsePortalQuestOptions {
    sessionToken: string;
    zoneId: string;
    destinationZoneId: string;
    portalId: string;
    targetId: string;
    targetPhrase: string;
    studentId: string;
    role: SquadRole;
    squadId: string;
    squadSize: number;
    onResonanceBroadcast?: (payload: PortalResonancePayload) => void;
    onZoneWarp?: (nextZoneId: string) => void;
}

export function usePortalQuestState(options: UsePortalQuestOptions) {
    const {
        sessionToken,
        destinationZoneId,
        portalId,
        targetId,
        targetPhrase,
        studentId,
        role,
        squadId,
        squadSize,
        onResonanceBroadcast,
        onZoneWarp,
    } = options;

    const [phase, setPhase] = useState<QuestState>('EXPLORATION');
    const [slot, setSlot] = useState<ClassSlotView | null>(null);
    const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
    const [speechScore, setSpeechScore] = useState<number>(0);
    const [resonancePercent, setResonancePercent] = useState<number>(0);
    const [voiceAttemptsUsed, setVoiceAttemptsUsed] = useState<number>(0);
    const [fallbackActive, setFallbackActive] = useState<boolean>(false);
    const [xpMultiplier, setXpMultiplier] = useState<number>(1.0);
    const [petState, setPetState] = useState<PetState>('idle');
    const [isPortalLocked, setIsPortalLocked] = useState<boolean>(true);
    const [squadVocalizations, setSquadVocalizations] = useState<number>(0);

    const requiredQuorum = Math.max(1, Math.ceil(squadSize * 0.6));
    const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const fetchSlotSchedule = useCallback(async () => {
        if (!sessionToken) return;
        try {
            const res = await fetch('/api/session/slot', {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'x-battle-session': sessionToken,
                },
                cache: 'no-store',
            });
            if (!res.ok) return;
            const data: { slot: ClassSlotView | null; serverNow: number } = await res.json();
            const offset = data.serverNow - Date.now();
            setServerOffsetMs(offset);
            setSlot(data.slot);

            if (data.slot && !data.slot.open && data.slot.opensAt) {
                const delay = Math.max(500, data.slot.opensAt - (Date.now() + offset));
                if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
                pollTimerRef.current = setTimeout(() => {
                    void fetchSlotSchedule();
                }, delay);
            }
        } catch {
            // Non-blocking network fallback
        }
    }, [sessionToken]);

    useEffect(() => {
        void fetchSlotSchedule();
        return () => {
            if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
        };
    }, [fetchSlotSchedule]);

    const registerSquadContribution = useCallback(
        (accuracyScore: number, recognizedText: string) => {
            setSquadVocalizations((prev) => {
                const updatedCount = prev + 1;
                const pct = Math.min(100, (updatedCount / requiredQuorum) * 100);
                setResonancePercent(pct);

                const unlocked = pct >= 100;
                if (unlocked) {
                    setIsPortalLocked(false);
                    setPhase('PORTAL_CHARGING');
                }

                if (onResonanceBroadcast) {
                    onResonanceBroadcast({
                        eventName: 'PORTAL_RESONANCE_UPDATE',
                        timestamp: Date.now() + serverOffsetMs,
                        portalId,
                        sourceActor: { studentId, role, squadId },
                        metrics: {
                            recognizedText,
                            phonemeAccuracyScore: accuracyScore / 100,
                            currentResonancePercent: pct,
                            isLocked: !unlocked,
                        },
                        renderTargetDirectives: {
                            active: unlocked,
                            destinationZoneId,
                            portalMeshName: 'Magic_Portal',
                            renderTargetResolution: [1024, 1024],
                            nearClipPlaneOblique: true,
                        },
                    });
                }
                return updatedCount;
            });
        },
        [
            destinationZoneId,
            onResonanceBroadcast,
            portalId,
            requiredQuorum,
            role,
            serverOffsetMs,
            squadId,
            studentId,
        ]
    );

    const submitSpeechAttempt = useCallback(
        async (params: {
            mode: 'shadow' | 'dictate' | 'repeat';
            transcript?: string;
            confidence?: number;
            durationMs?: number;
            typed?: string;
        }) => {
            try {
                const res = await fetch('/api/session/speech', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-battle-session': sessionToken,
                    },
                    cache: 'no-store',
                    body: JSON.stringify({
                        targetId,
                        ...params,
                    }),
                });

                if (!res.ok) {
                    throw new Error('Speech evaluation request failed');
                }

                const reply: SpeechAttemptResponse = await res.json();
                setSpeechScore(reply.score);

                if (reply.effect?.pet) {
                    setPetState(reply.effect.pet);
                }

                if (reply.passed || reply.effect?.kind === 'portal_open') {
                    setPetState('celebrate');
                    registerSquadContribution(
                        reply.score,
                        params.transcript ?? params.typed ?? targetPhrase
                    );
                    return reply;
                }

                if (params.mode === 'shadow') {
                    const nextAttempts = reply.attemptNo || voiceAttemptsUsed + 1;
                    setVoiceAttemptsUsed(nextAttempts);
                    setPetState('coach');

                    if (
                        nextAttempts >= 3 ||
                        reply.attemptsLeft === 0 ||
                        reply.reason === 'voice_disabled'
                    ) {
                        setFallbackActive(true);
                        setXpMultiplier(0.8);
                        setPhase('FALLBACK_SELECTION');
                    }
                }

                return reply;
            } catch {
                const nextAttempts = voiceAttemptsUsed + 1;
                setVoiceAttemptsUsed(nextAttempts);
                if (nextAttempts >= 3) {
                    setFallbackActive(true);
                    setXpMultiplier(0.8);
                    setPhase('FALLBACK_SELECTION');
                }
                return null;
            }
        },
        [registerSquadContribution, sessionToken, targetId, targetPhrase, voiceAttemptsUsed]
    );

    const completeNonBlockingFallback = useCallback(
        async (userInput: string) => {
            const normalizedInput = userInput
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, '');
            const normalizedTarget = targetPhrase
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, '');

            if (normalizedInput === normalizedTarget) {
                setXpMultiplier(0.8);
                setSpeechScore(85);
                setPetState('celebrate');
                await submitSpeechAttempt({
                    mode: 'dictate',
                    typed: userInput,
                });
                registerSquadContribution(85, userInput);
                return true;
            }
            return false;
        },
        [registerSquadContribution, submitSpeechAttempt, targetPhrase]
    );

    const claimGoldenChallenge = useCallback(async () => {
        if (!slot?.golden || !slot.open) return false;
        try {
            const res = await fetch('/api/session/golden', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-battle-session': sessionToken,
                },
            });
            if (!res.ok) return false;
            await fetchSlotSchedule();
            return true;
        } catch {
            return false;
        }
    }, [fetchSlotSchedule, sessionToken, slot]);

    const markPortalStabilized = useCallback(() => {
        setPhase((current) => (current === 'PORTAL_CHARGING' ? 'PORTAL_STABILIZED' : current));
    }, []);

    const triggerWarpTransition = useCallback(() => {
        if (phase !== 'PORTAL_STABILIZED') return;
        setPhase('WARP_TRANSITION');
        if (onZoneWarp) {
            onZoneWarp(destinationZoneId);
        }
    }, [destinationZoneId, onZoneWarp, phase]);

    return {
        phase,
        setPhase,
        slot,
        serverOffsetMs,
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
    };
}