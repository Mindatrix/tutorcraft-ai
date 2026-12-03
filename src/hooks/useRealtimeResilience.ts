// src/hooks/useRealtimeResilience.ts
'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type { PortalResonancePayload, SquadRole } from '../components/3D/usePortalQuestState';

export type ConnectionHealth = 'connecting' | 'connected' | 'reconnecting' | 'degraded' | 'offline';

export interface SequencedPortalResonancePayload extends PortalResonancePayload {
    seq?: number;
}

export interface AggregatedPortalResonanceState {
    portalId: string;
    currentResonancePercent: number;
    isLocked: boolean;
    destinationZoneId: string;
    renderTargetActive: boolean;
    passedActors: Record<
        string,
        {
            studentId: string;
            role: SquadRole;
            squadId: string;
            phonemeAccuracyScore: number;
            timestamp: number;
            seq: number;
        }
    >;
    lastServerSyncAt: number;
    droppedOutOfOrderPackets: number;
}

export interface UseRealtimeResilienceOptions {
    wsUrl: string;
    matchStateEndpoint?: string;
    sessionToken: string;
    portalId: string;
    destinationZoneId: string;
    totalCohortSize?: number;
    quorumRatio?: number;
    passScoreThreshold?: number;
    baseBackoffMs?: number;
    maxBackoffMs?: number;
    maxRetryAttempts?: number;
    heartbeatIntervalMs?: number;
    onPortalUnlocked?: (state: AggregatedPortalResonanceState) => void;
    onResonanceStateChange?: (state: AggregatedPortalResonanceState) => void;
}

export function useRealtimeResilience(options: UseRealtimeResilienceOptions) {
    const {
        wsUrl,
        matchStateEndpoint = '/api/match/state',
        sessionToken,
        portalId,
        destinationZoneId,
        totalCohortSize = 50,
        quorumRatio = 0.6,
        passScoreThreshold = 0.75,
        baseBackoffMs = 500,
        maxBackoffMs = 15000,
        maxRetryAttempts = 12,
        heartbeatIntervalMs = 20000,
        onPortalUnlocked,
        onResonanceStateChange,
    } = options;

    const requiredQuorum = Math.max(1, Math.ceil(totalCohortSize * quorumRatio));

    const [connectionHealth, setConnectionHealth] = useState<ConnectionHealth>('connecting');
    const [reconnectAttempt, setReconnectAttempt] = useState<number>(0);
    const [resonanceState, setResonanceState] = useState<AggregatedPortalResonanceState>(() => ({
        portalId,
        currentResonancePercent: 0,
        isLocked: true,
        destinationZoneId,
        renderTargetActive: false,
        passedActors: {},
        lastServerSyncAt: 0,
        droppedOutOfOrderPackets: 0,
    }));

    const wsRef = useRef<WebSocket | null>(null);
    const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const unmountedRef = useRef<boolean>(false);
    const outboundQueueRef = useRef<string[]>([]);
    const localSeqRef = useRef<number>(0);

    // Per-student high-water mark to reject out-of-order or replay packets
    const actorWatermarkRef = useRef<Map<string, { timestamp: number; seq: number }>>(new Map());
    const unlockedNotifiedRef = useRef<boolean>(false);

    /**
     * Reconciles an incoming `PORTAL_RESONANCE_UPDATE` payload while strictly rejecting
     * out-of-order packets per actor and ensuring monotonic resonance progression.
     */
    const ingestResonancePacket = useCallback(
        (packet: SequencedPortalResonancePayload) => {
            if (
                !packet ||
                packet.eventName !== 'PORTAL_RESONANCE_UPDATE' ||
                packet.portalId !== portalId
            ) {
                return;
            }

            const actorId = packet.sourceActor?.studentId;
            if (!actorId) return;

            const incomingTs = Number(packet.timestamp) || 0;
            const incomingSeq = typeof packet.seq === 'number' ? packet.seq : 0;

            const previousWatermark = actorWatermarkRef.current.get(actorId);
            if (previousWatermark) {
                const isOlderTimestamp = incomingTs < previousWatermark.timestamp;
                const isOlderSequence =
                    incomingTs === previousWatermark.timestamp &&
                    incomingSeq > 0 &&
                    incomingSeq <= previousWatermark.seq;

                if (isOlderTimestamp || isOlderSequence) {
                    // Out-of-order packet detected: drop gracefully without regressing state
                    setResonanceState((prev) => ({
                        ...prev,
                        droppedOutOfOrderPackets: prev.droppedOutOfOrderPackets + 1,
                    }));
                    return;
                }
            }

            actorWatermarkRef.current.set(actorId, {
                timestamp: incomingTs,
                seq: incomingSeq,
            });

            setResonanceState((prev) => {
                const nextActors = { ...prev.passedActors };
                const accuracy = Number(packet.metrics?.phonemeAccuracyScore) || 0;

                if (accuracy >= passScoreThreshold) {
                    const existingActor = nextActors[actorId];
                    nextActors[actorId] = {
                        studentId: actorId,
                        role: packet.sourceActor.role,
                        squadId: packet.sourceActor.squadId,
                        phonemeAccuracyScore: existingActor
                            ? Math.max(existingActor.phonemeAccuracyScore, accuracy)
                            : accuracy,
                        timestamp: incomingTs,
                        seq: incomingSeq,
                    };
                }

                const passedCount = Object.keys(nextActors).length;
                const computedResonance = Math.min(100, (passedCount / requiredQuorum) * 100);
                // Monotonic guard: resonance never drops due to delayed network frames
                const monotonicResonance = Math.max(
                    prev.currentResonancePercent,
                    Number(packet.metrics?.currentResonancePercent) || 0,
                    computedResonance
                );

                const isUnlocked =
                    !prev.isLocked ||
                    monotonicResonance >= 100 ||
                    passedCount >= requiredQuorum ||
                    packet.metrics?.isLocked === false;

                const nextState: AggregatedPortalResonanceState = {
                    portalId,
                    currentResonancePercent: isUnlocked ? 100 : monotonicResonance,
                    isLocked: !isUnlocked,
                    destinationZoneId:
                        packet.renderTargetDirectives?.destinationZoneId || prev.destinationZoneId,
                    renderTargetActive: Boolean(
                        isUnlocked || packet.renderTargetDirectives?.active
                    ),
                    passedActors: nextActors,
                    lastServerSyncAt: Date.now(),
                    droppedOutOfOrderPackets: prev.droppedOutOfOrderPackets,
                };

                if (isUnlocked && !unlockedNotifiedRef.current) {
                    unlockedNotifiedRef.current = true;
                    onPortalUnlocked?.(nextState);
                }
                onResonanceStateChange?.(nextState);

                return nextState;
            });
        },
        [
            destinationZoneId,
            onPortalUnlocked,
            onResonanceStateChange,
            passScoreThreshold,
            portalId,
            requiredQuorum,
        ]
    );

    /**
     * HTTP Fallback State Re-Synchronization (`GET /api/match/state`)
     * Executed immediately upon WebSocket recovery, browser `online` event, and every 20s.
     */
    const syncAuthoritativeMatchState = useCallback(async () => {
        if (!sessionToken || typeof window === 'undefined') return;
        try {
            const res = await fetch(matchStateEndpoint, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'x-battle-session': sessionToken,
                },
                cache: 'no-store',
            });
            if (!res.ok) return;

            const snapshot = await res.json();
            if (Array.isArray(snapshot?.resonanceEvents)) {
                // Sort snapshot events chronologically before ingesting
                const ordered = [...snapshot.resonanceEvents].sort(
                    (a, b) => (a.timestamp || 0) - (b.timestamp || 0)
                );
                for (const ev of ordered) {
                    ingestResonancePacket(ev);
                }
            }

            setResonanceState((prev) => ({
                ...prev,
                lastServerSyncAt: Date.now(),
            }));
        } catch {
            // Silent catch during transient Wi-Fi drop
        }
    }, [ingestResonancePacket, matchStateEndpoint, sessionToken]);

    /**
     * Connects to the WebSocket channel with Exponential Backoff + Full Jitter on failure.
     */
    const connectWebSocket = useCallback(
        function initiateSocket(attemptIndex: number) {
            if (unmountedRef.current || typeof window === 'undefined' || !wsUrl) return;

            if (wsRef.current) {
                try {
                    wsRef.current.onopen = null;
                    wsRef.current.onmessage = null;
                    wsRef.current.onerror = null;
                    wsRef.current.onclose = null;
                    wsRef.current.close();
                } catch {
                    // Ignore close error on stale socket
                }
            }

            setConnectionHealth(attemptIndex === 0 ? 'connecting' : 'reconnecting');

            let socket: WebSocket;
            try {
                socket = new WebSocket(wsUrl);
                wsRef.current = socket;
            } catch {
                setConnectionHealth('degraded');
                return;
            }

            socket.onopen = () => {
                if (unmountedRef.current) return;
                setConnectionHealth('connected');
                setReconnectAttempt(0);

                // Flush any queued outbound packets accumulated during brief disconnect
                while (outboundQueueRef.current.length > 0 && socket.readyState === WebSocket.OPEN) {
                    const queuedFrame = outboundQueueRef.current.shift();
                    if (queuedFrame) socket.send(queuedFrame);
                }

                // Re-synchronize authoritative match state on reconnect
                void syncAuthoritativeMatchState();
            };

            socket.onmessage = (event: MessageEvent) => {
                if (unmountedRef.current) return;
                try {
                    const parsed =
                        typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
                    if (parsed?.eventName === 'PORTAL_RESONANCE_UPDATE') {
                        ingestResonancePacket(parsed as SequencedPortalResonancePayload);
                    }
                } catch {
                    // Ignore malformed frame
                }
            };

            socket.onerror = () => {
                // Handled by onclose for unified backoff scheduling
            };

            socket.onclose = () => {
                if (unmountedRef.current) return;

                if (attemptIndex >= maxRetryAttempts) {
                    setConnectionHealth('degraded');
                    return;
                }

                setConnectionHealth('reconnecting');
                const nextAttempt = attemptIndex + 1;
                setReconnectAttempt(nextAttempt);

                // Exponential backoff with full jitter to avoid 50-student thundering herd on Wi-Fi recovery
                const exponentialCap = Math.min(
                    maxBackoffMs,
                    baseBackoffMs * Math.pow(2, attemptIndex)
                );
                const jitteredDelayMs = Math.round(
                    exponentialCap * 0.5 + Math.random() * exponentialCap * 0.5
                );

                if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
                retryTimerRef.current = setTimeout(() => {
                    initiateSocket(nextAttempt);
                }, jitteredDelayMs);
            };
        },
        [
            baseBackoffMs,
            ingestResonancePacket,
            maxBackoffMs,
            maxRetryAttempts,
            syncAuthoritativeMatchState,
            wsUrl,
        ]
    );

    // Broadcast helper with automatic sequence tagging and offline buffering
    const broadcastResonanceUpdate = useCallback(
        (payload: PortalResonancePayload) => {
            localSeqRef.current += 1;
            const sequencedPayload: SequencedPortalResonancePayload = {
                ...payload,
                timestamp: payload.timestamp || Date.now(),
                seq: localSeqRef.current,
            };

            // Optimistically apply locally through monotonic watermark engine
            ingestResonancePacket(sequencedPayload);

            const serialized = JSON.stringify(sequencedPayload);
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(serialized);
            } else {
                // Keep last 16 frames in buffer during micro-stutters
                if (outboundQueueRef.current.length >= 16) {
                    outboundQueueRef.current.shift();
                }
                outboundQueueRef.current.push(serialized);
            }
        },
        [ingestResonancePacket]
    );

    useEffect(() => {
        unmountedRef.current = false;
        connectWebSocket(0);

        // 20-second periodic state reconciliation (`operations.md` §Trận chung cả lớp)
        heartbeatTimerRef.current = setInterval(() => {
            void syncAuthoritativeMatchState();
        }, heartbeatIntervalMs);

        const handleOnline = () => {
            setReconnectAttempt(0);
            connectWebSocket(0);
            void syncAuthoritativeMatchState();
        };

        const handleOffline = () => {
            setConnectionHealth('offline');
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            unmountedRef.current = true;
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
            if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
            if (wsRef.current) {
                try {
                    wsRef.current.close();
                } catch {
                    // Ignore close error on unmount
                }
                wsRef.current = null;
            }
        };
    }, [connectWebSocket, heartbeatIntervalMs, syncAuthoritativeMatchState]);

    return {
        connectionHealth,
        reconnectAttempt,
        resonanceState,
        requiredQuorum,
        broadcastResonanceUpdate,
        ingestResonancePacket,
        forceStateSync: syncAuthoritativeMatchState,
    };
}