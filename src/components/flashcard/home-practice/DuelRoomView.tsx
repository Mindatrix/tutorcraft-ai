'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  Clock,
  Info,
  Loader2,
  LogIn,
  RotateCcw,
  Swords,
  Trophy,
  User,
  X,
} from 'lucide-react';
import {
  createHomePracticeDataSource,
  resolveHomePracticeSourceMode,
  type HomePracticeDataError,
} from './data-source';
import { FIXTURE_LESSONS, FIXTURE_PROGRESS_BY_LESSON } from './fixtures';
import {
  applyAttemptToProgress,
  buildQuickPracticeQuestions,
  loadDemoHomeProgress,
  saveDemoHomeProgress,
  scoreQuickPractice,
  type QuickPracticeQuestion,
} from './quick-practice';
import {
  computeDuelQuestionCount,
  computeNextProgressPollDelayMs,
  computeNextQueuePollDelayMs,
  computeNextReadyPollDelayMs,
  computeNextResultPollDelayMs,
  computeQueueRemainingSec,
  createRoomDataSource,
  isRoomReadyToPlay,
  type RoomDataSource,
} from './room-data-source';
import { roomGameSceneOn } from '../../../config/gameFlags';
import {
  DUEL_GAME_OPTIONS,
  DUEL_MAX_DURATION_SEC,
  DUEL_MAX_QUESTIONS,
  getDuelGameLabel,
  getRoomCancelReasonMessage,
  QUEUE_WAIT_BOT_SEC,
  READY_COUNTDOWN_SEC,
  resolveDuelInitialSelection,
  type DuelGameId,
  type RoomApiError,
  type RoomCancelReason,
  type RoomResult,
  type RoomState,
} from './room-types';
import type { LessonSnapshot, LessonWordSnapshot } from './types';

// S2-D PR 2: the game scene of the room, loaded only when roomGameSceneOn says so (another game, or
// the flag off: never).
const RoomGameHost = dynamic(() => import('./RoomGameHost'), { ssr: false });
// S2-D PR 3: Đua thuyền's scene, the same way.
const RoomKayakHost = dynamic(() => import('./RoomKayakHost'), { ssr: false });

type ScreenPhase = 'pick' | 'queue' | 'ready' | 'playing' | 'result' | 'cancelled';
type DemoPreset = 'bot_3s' | 'bot_20s' | 'human_3s';

function makeSeededRng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function formatClockMmSs(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export default function DuelRoomView() {
  const searchParams = useSearchParams();
  const initialLessonId = searchParams.get('lessonId') ?? '';
  const initialGameParam = searchParams.get('game');
  const sourceMode = resolveHomePracticeSourceMode(searchParams.get('source'));
  const isApiMode = sourceMode === 'api';
  const backHomeHref = isApiMode
    ? '/flashcard-demo/bai-cua-toi?source=api'
    : '/flashcard-demo/bai-cua-toi';
  const classRoomsHref = isApiMode
    ? '/flashcard-demo/phong-cua-lop?source=api'
    : '/flashcard-demo/phong-cua-lop';

  const [lessons, setLessons] = useState<readonly LessonSnapshot[]>(
    isApiMode ? [] : FIXTURE_LESSONS,
  );
  const [lessonsLoading, setLessonsLoading] = useState<boolean>(isApiMode);
  const [lessonsError, setLessonsError] =
    useState<HomePracticeDataError | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const initialSelection = resolveDuelInitialSelection(
    isApiMode ? [] : FIXTURE_LESSONS,
    { lessonId: initialLessonId, game: initialGameParam },
  );
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    initialSelection.lessonId,
  );
  const [selectedGame, setSelectedGame] = useState<DuelGameId>(
    initialSelection.game,
  );
  const [demoPreset, setDemoPreset] = useState<DemoPreset>('bot_3s');
  const [simulateClassMatch, setSimulateClassMatch] = useState(false);

  const [phase, setPhase] = useState<ScreenPhase>('pick');
  const [roomError, setRoomError] = useState<RoomApiError | null>(null);
  const [cancelReason, setCancelReason] = useState<RoomCancelReason | null>(null);
  const [waitingForRoomStart, setWaitingForRoomStart] = useState(false);
  const [waitedSec, setWaitedSec] = useState(0);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  // S2-D: Kéo co and Đua thuyền play the game scene (ROOM_FLAGS.roomGameScene, on since PR 4b);
  // any other game keeps the cards below.
  const gameScene = roomGameSceneOn(room?.game);
  const SceneHost = room?.game === 'kayak_rush' ? RoomKayakHost : RoomGameHost;

  // Nạp bài thật khi ?source=api
  useEffect(() => {
    if (!isApiMode) return;
    let cancelled = false;
    const studentDs = createHomePracticeDataSource('api');
    queueMicrotask(() => {
      if (cancelled) return;
      setLessonsLoading(true);
      setLessonsError(null);
      void studentDs.loadLessons().then((res) => {
        if (cancelled) return;
        setLessonsLoading(false);
        if (!res.ok) {
          setLessonsError(res.error);
          setLessons([]);
          return;
        }
        setLessons(res.lessons);
        const resolved = resolveDuelInitialSelection(res.lessons, {
          lessonId: initialLessonId,
          game: initialGameParam,
        });
        setSelectedLessonId((prev) => {
          if (prev && res.lessons.some((l) => l.id === prev)) return prev;
          return resolved.lessonId;
        });
        setSelectedGame(resolved.game);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isApiMode, reloadTick, initialLessonId, initialGameParam]);

  // Trong trận đơn giản
  const [questions, setQuestions] = useState<QuickPracticeQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersByQid, setAnswersByQid] = useState<Record<string, string>>({});
  const [oppProgress, setOppProgress] = useState({
    answered: 0,
    correct: 0,
    finished: false,
  });
  const [remainingMatchSec, setRemainingMatchSec] = useState(
    DUEL_MAX_DURATION_SEC,
  );
  const [result, setResult] = useState<RoomResult | null>(null);

  const dsRef = useRef<RoomDataSource | null>(null);
  const roomRef = useRef<RoomState | null>(null);
  const myStatsRef = useRef({ answered: 0, correct: 0 });

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const selectedLesson = useMemo(
    () => lessons.find((l) => l.id === selectedLessonId) ?? null,
    [lessons, selectedLessonId],
  );

  const wordById = useMemo(() => {
    const map = new Map<string, LessonWordSnapshot>();
    const source = room?.words.length ? room.words : (selectedLesson?.words ?? []);
    for (const w of source) {
      map.set(w.id, w);
    }
    return map;
  }, [room, selectedLesson]);

  const buildDataSource = (): RoomDataSource => {
    if (isApiMode) {
      return createRoomDataSource('api');
    }
    const matchDelaySec = demoPreset === 'bot_20s' ? QUEUE_WAIT_BOT_SEC : 3;
    const opponentKind = demoPreset === 'human_3s' ? 'human' : 'bot';
    return createRoomDataSource('demo', {
      matchDelaySec,
      opponentKind,
      simulateClassMatchOpen: simulateClassMatch,
      lessons,
      onResultSaved: (lessonId, payload) => {
        const loaded = loadDemoHomeProgress(FIXTURE_PROGRESS_BY_LESSON);
        const next = applyAttemptToProgress(
          loaded.byLessonId[lessonId],
          lessonId,
          {
            correct: payload.correct,
            total: payload.total,
            wrongWordIds: payload.wrongWordIds,
          },
          payload.completed,
          new Date(),
        );
        saveDemoHomeProgress({ ...loaded.byLessonId, [lessonId]: next });
      },
    });
  };

  const handleJoinQueue = async () => {
    setRoomError(null);
    const ds = buildDataSource();
    dsRef.current = ds;
    const res = await ds.joinQueue({
      lessonId: selectedLessonId,
      game: selectedGame,
    });
    if (!res.ok) {
      setRoomError(res.error);
      return;
    }
    if (res.data.state === 'matched') {
      const rRes = await ds.getRoom(res.data.roomId);
      if (!rRes.ok) {
        setRoomError(rRes.error);
        return;
      }
      if (rRes.data.status === 'cancelled' || rRes.data.status === 'expired') {
        setRoom(rRes.data);
        setCancelReason(rRes.data.cancelReason ?? null);
        setPhase('cancelled');
        return;
      }
      setRoom(rRes.data);
      setWaitingForRoomStart(false);
      setCountdownSec(null);
      setPhase('ready');
      return;
    }
    setWaitedSec(0);
    setPhase('queue');
  };

  const handleCancelQueue = async () => {
    await dsRef.current?.cancelQueue();
    setPhase('pick');
    setWaitedSec(0);
  };

  // Polling hàng chờ mỗi 2 giây (tối đa 20 giây) với dọn dẹp timer khi rời màn hình
  useEffect(() => {
    if (phase !== 'queue') return;
    let cancelled = false;
    let timerId: number | null = null;
    let localWaited = 0;

    const scheduleNext = (delayMs: number | null) => {
      if (cancelled || delayMs === null) return;
      timerId = window.setTimeout(() => {
        const ds = dsRef.current;
        if (cancelled || !ds) return;
        void ds.getQueue().then(async (qRes) => {
          if (cancelled) return;
          if (!qRes.ok) {
            setRoomError(qRes.error);
            setPhase('pick');
            return;
          }
          if (qRes.data.state === 'waiting') {
            localWaited = qRes.data.waitedSec;
            setWaitedSec(localWaited);
            scheduleNext(computeNextQueuePollDelayMs('waiting', localWaited));
            return;
          }
          if (qRes.data.state === 'matched') {
            const rRes = await ds.getRoom(qRes.data.roomId);
            if (cancelled) return;
            if (!rRes.ok) {
              setRoomError(rRes.error);
              setPhase('pick');
              return;
            }
            if (
              rRes.data.status === 'cancelled' ||
              rRes.data.status === 'expired'
            ) {
              setRoom(rRes.data);
              setCancelReason(rRes.data.cancelReason ?? null);
              setPhase('cancelled');
              return;
            }
            setRoom(rRes.data);
            setWaitingForRoomStart(false);
            setCountdownSec(null);
            setPhase('ready');
            return;
          }
          setPhase('pick');
        });
      }, delayMs);
    };

    scheduleNext(computeNextQueuePollDelayMs('waiting', 0));
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [phase]);

  const handleReadyClick = async () => {
    if (!room || !dsRef.current) return;
    setRoomError(null);
    const res = await dsRef.current.ready(room.id);
    if (!res.ok) {
      setRoomError(res.error);
      setPhase('pick');
      setRoom(null);
      return;
    }
    const nextRoom = res.data;
    setRoom(nextRoom);
    if (nextRoom.status === 'cancelled' || nextRoom.status === 'expired') {
      setCancelReason(nextRoom.cancelReason ?? null);
      setWaitingForRoomStart(false);
      setCountdownSec(null);
      setPhase('cancelled');
      return;
    }
    if (isRoomReadyToPlay(nextRoom)) {
      setWaitingForRoomStart(false);
      setCountdownSec(READY_COUNTDOWN_SEC);
    } else {
      // Server chỉ trả words + seed khi cả hai đã sẵn sàng -> tiếp tục hỏi GET room
      setWaitingForRoomStart(true);
      setCountdownSec(null);
    }
  };

  const handleRefreshReadyRoom = async () => {
    const ds = dsRef.current;
    const activeRoom = roomRef.current;
    if (!ds || !activeRoom) return;
    setRoomError(null);
    const rRes = await ds.getRoom(activeRoom.id);
    if (!rRes.ok) {
      setRoomError(rRes.error);
      return;
    }
    const nextRoom = rRes.data;
    setRoom(nextRoom);
    if (nextRoom.status === 'cancelled' || nextRoom.status === 'expired') {
      setCancelReason(nextRoom.cancelReason ?? null);
      setWaitingForRoomStart(false);
      setCountdownSec(null);
      setPhase('cancelled');
      return;
    }
    if (isRoomReadyToPlay(nextRoom)) {
      setWaitingForRoomStart(false);
      setCountdownSec(READY_COUNTDOWN_SEC);
    }
  };

  // Sau khi bấm Sẵn sàng, nếu server chưa phát words + seed (hoặc đối thủ chưa sẵn sàng),
  // hỏi lại GET /api/student/rooms/[rid] mỗi 1,8 giây cho tới khi có đủ words + seed
  useEffect(() => {
    if (phase !== 'ready' || !waitingForRoomStart) return;
    const activeRoom = roomRef.current;
    if (!activeRoom) return;
    const delayMs = computeNextReadyPollDelayMs(
      activeRoom.status,
      isRoomReadyToPlay(activeRoom),
    );
    if (delayMs === null) return;

    let cancelled = false;
    let timerId: number | null = null;

    const scheduleNext = (ms: number | null) => {
      if (cancelled || ms === null) return;
      timerId = window.setTimeout(() => {
        const ds = dsRef.current;
        const cur = roomRef.current;
        if (cancelled || !ds || !cur) return;
        void ds.getRoom(cur.id).then((rRes) => {
          if (cancelled) return;
          if (!rRes.ok) {
            setRoomError(rRes.error);
            return;
          }
          const nextRoom = rRes.data;
          setRoom(nextRoom);
          if (
            nextRoom.status === 'cancelled' ||
            nextRoom.status === 'expired'
          ) {
            setCancelReason(nextRoom.cancelReason ?? null);
            setWaitingForRoomStart(false);
            setCountdownSec(null);
            setPhase('cancelled');
            return;
          }
          if (isRoomReadyToPlay(nextRoom)) {
            setWaitingForRoomStart(false);
            setCountdownSec(READY_COUNTDOWN_SEC);
            return;
          }
          scheduleNext(
            computeNextReadyPollDelayMs(nextRoom.status, false),
          );
        });
      }, ms);
    };

    scheduleNext(delayMs);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [phase, waitingForRoomStart]);

  // Đếm ngược 3 giây ở màn Sẵn sàng rồi vào trận (chỉ khi có đủ words + seed thật)
  useEffect(() => {
    if (phase !== 'ready' || countdownSec === null) return;
    if (countdownSec <= 0) {
      const activeRoom = roomRef.current;
      if (!activeRoom || !selectedLesson) return;
      if (!isRoomReadyToPlay(activeRoom) || activeRoom.seed === null) {
        queueMicrotask(() => {
          setCountdownSec(null);
          setWaitingForRoomStart(true);
        });
        return;
      }
      const qs = buildQuickPracticeQuestions(
        { ...selectedLesson, words: activeRoom.words },
        makeSeededRng(activeRoom.seed),
        { maxQuestions: DUEL_MAX_QUESTIONS },
      );
      queueMicrotask(() => {
        setQuestions(qs);
        setCurrentIdx(0);
        setAnswersByQid({});
        myStatsRef.current = { answered: 0, correct: 0 };
        setOppProgress({ answered: 0, correct: 0, finished: false });
        setRemainingMatchSec(DUEL_MAX_DURATION_SEC);
        setPhase('playing');
      });
      return;
    }
    const t = window.setTimeout(() => {
      setCountdownSec((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [phase, countdownSec, selectedLesson]);

  // Trong trận: cập nhật đồng hồ & hỏi tiến độ đối thủ mỗi 1,8 giây (dọn sạch khi rời màn)
  useEffect(() => {
    if (phase !== 'playing' || gameScene) return;
    let cancelled = false;
    const clockTimer = window.setInterval(() => {
      setRemainingMatchSec((s) => Math.max(0, s - 1));
    }, 1000);

    const pollDelay = computeNextProgressPollDelayMs('playing');
    const pollTimer =
      pollDelay !== null
        ? window.setInterval(() => {
            const ds = dsRef.current;
            const activeRoom = roomRef.current;
            if (!ds || !activeRoom) return;
            void ds
              .sendProgress(activeRoom.id, myStatsRef.current)
              .then((res) => {
                if (cancelled || !res.ok) return;
                setOppProgress(res.data.opponent);
              });
          }, pollDelay)
        : null;

    return () => {
      cancelled = true;
      window.clearInterval(clockTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [phase, gameScene]);

  const finishMatch = async (
    finalAnswers: Readonly<Record<string, string>>,
    completed: boolean,
  ) => {
    const ds = dsRef.current;
    const activeRoom = roomRef.current;
    if (!ds || !activeRoom) return;
    const answeredQs = completed
      ? questions
      : questions.filter((q) => finalAnswers[q.id] !== undefined);
    const score = scoreQuickPractice(
      answeredQs.length > 0 ? answeredQs : questions.slice(0, 1),
      finalAnswers,
    );
    const res = await ds.sendResult(activeRoom.id, {
      correct: score.correct,
      total: score.total,
      wrongWordIds: score.wrongWordIds,
      completed,
    });
    if (!res.ok) {
      setRoomError(res.error);
      setPhase('pick');
      return;
    }
    setResult(res.data);
    setPhase('result');
  };

  // Khi đối thủ (hoặc Bạn Máy) chưa nộp xong (pending: true / outcome: null):
  // hỏi lại GET /api/student/rooms/[rid] mỗi 1,8 giây cho tới khi status = 'finished'
  const isResultPending = Boolean(
    phase === 'result' && result && (result.pending || result.outcome === null),
  );
  useEffect(() => {
    if (!isResultPending) return;
    const activeRoom = roomRef.current;
    if (!activeRoom) return;
    const initialDelay = computeNextResultPollDelayMs(true, activeRoom.status);
    if (initialDelay === null) return;

    let cancelled = false;
    let timerId: number | null = null;

    const scheduleNext = (ms: number | null) => {
      if (cancelled || ms === null) return;
      timerId = window.setTimeout(() => {
        const ds = dsRef.current;
        const cur = roomRef.current;
        if (cancelled || !ds || !cur) return;
        void ds.getRoom(cur.id).then((rRes) => {
          if (cancelled) return;
          if (!rRes.ok) {
            scheduleNext(computeNextResultPollDelayMs(true, cur.status));
            return;
          }
          const nextRoom = rRes.data;
          setRoom(nextRoom);
          if (
            nextRoom.status === 'cancelled' ||
            nextRoom.status === 'expired'
          ) {
            setCancelReason(nextRoom.cancelReason ?? null);
            setPhase('cancelled');
            return;
          }
          if (nextRoom.status === 'finished' && nextRoom.outcome) {
            const opp = nextRoom.players[1];
            const finalOutcome = nextRoom.outcome;
            setResult((prev) =>
              prev
                ? {
                    ...prev,
                    outcome: finalOutcome,
                    pending: false,
                    winnerSeat: nextRoom.winnerSeat ?? null,
                    endReason: nextRoom.endReason ?? null,
                    opponent: {
                      ...prev.opponent,
                      nickname: opp?.nickname ?? prev.opponent.nickname,
                      isBot: opp?.isBot ?? prev.opponent.isBot,
                      correct: opp?.correct ?? prev.opponent.correct,
                    },
                    finishedAt: nextRoom.endsAt ?? prev.finishedAt,
                  }
                : prev,
            );
            return;
          }
          scheduleNext(computeNextResultPollDelayMs(true, nextRoom.status));
        });
      }, ms);
    };

    scheduleNext(initialDelay);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [isResultPending]);

  const currentQuestion = questions[currentIdx] ?? null;
  const pickedWordId = currentQuestion
    ? answersByQid[currentQuestion.id]
    : undefined;
  const hasAnswered = pickedWordId !== undefined;

  const handlePickChoice = (wordId: string) => {
    if (!currentQuestion || hasAnswered) return;
    const nextAnswers = { ...answersByQid, [currentQuestion.id]: wordId };
    setAnswersByQid(nextAnswers);
    const isRight = wordId === currentQuestion.wordId;
    myStatsRef.current = {
      answered: myStatsRef.current.answered + 1,
      correct: myStatsRef.current.correct + (isRight ? 1 : 0),
    };
    if (dsRef.current && room) {
      void dsRef.current
        .sendProgress(room.id, myStatsRef.current)
        .then((res) => {
          if (res.ok) setOppProgress(res.data.opponent);
        });
    }
  };

  const handleNextQuestion = () => {
    if (!hasAnswered) return;
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((i) => i + 1);
      return;
    }
    void finishMatch(answersByQid, true);
  };

  const handleLeaveRoom = async () => {
    if (room && dsRef.current) {
      await dsRef.current.leave(room.id);
    }
    setRoom(null);
    setResult(null);
    setCancelReason(null);
    setWaitingForRoomStart(false);
    setCountdownSec(null);
    setPhase('pick');
  };

  const mePlayer = room?.players[0] ?? null;
  const oppPlayer = room?.players[1] ?? null;
  const totalQ = questions.length || room?.questionCount || 1;
  const myAnsweredCount = Object.keys(answersByQid).length;
  const myCorrectCount = questions.reduce(
    (acc, q) => acc + (answersByQid[q.id] === q.wordId ? 1 : 0),
    0,
  );

  return (
    <div className="min-h-[100dvh] bg-tc-paper text-tc-ink antialiased">
      {/* Header cố định nền sáng */}
      <header className="sticky top-0 z-30 border-b border-tc-line bg-tc-card">
        <div className="mx-auto flex min-h-[56px] max-w-[880px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={backHomeHref}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Bài của tôi</span>
            </Link>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold uppercase tracking-wider text-tc-sea-text">
                Đấu 1-1
              </p>
              <p className="truncate text-sm font-bold text-tc-ink">
                Đấu với bạn
              </p>
            </div>
          </div>

          <Link
            href={classRoomsHref}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-tc-line-strong bg-tc-paper px-3 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
          >
            <span className="hidden sm:inline">Phòng của lớp (Gia sư)</span>
            <span className="sm:hidden">Phòng lớp</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[880px] space-y-5 px-3 py-5 sm:px-6 sm:py-7">
        {/* Nhãn rõ dữ liệu mẫu (chỉ khi không có ?source=api) */}
        {!isApiMode && (
          <div
            role="status"
            className="flex items-start gap-2.5 border border-tc-sea-line bg-tc-sea-surface px-4 py-3 text-xs font-semibold text-tc-ink sm:text-sm"
          >
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-tc-sea-text"
              aria-hidden="true"
            />
            <p className="break-words">
              <strong className="text-tc-sea-text">
                Dữ liệu mẫu — chưa nối máy chủ.
              </strong>{' '}
              Trận 1-1 cố định tối đa 10 câu (khoảng 2,5 phút), chờ ghép tối đa
              20 giây rồi tự ghép với <strong>Bạn Máy</strong>.
            </p>
          </div>
        )}

        {/* Lỗi 401/403/404/409/429/503/mạng kèm nút Thử lại */}
        {roomError && (
          <div
            role="alert"
            className="space-y-2.5 border border-tc-danger bg-tc-danger-surface px-4 py-3 text-xs font-semibold text-tc-danger sm:text-sm"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span className="break-words">{roomError.message}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {roomError.code === 'unauthorized' ? (
                <Link
                  href="/student/login"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-4 text-xs font-bold text-tc-on-accent hover:bg-tc-accent"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Đăng nhập học sinh</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRoomError(null);
                    void handleJoinQueue();
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-4 text-xs font-bold text-tc-on-accent hover:opacity-95"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Trạng thái tải / 401 / lỗi nạp bài ở chế độ API */}
        {isApiMode && lessonsLoading ? (
          <section
            role="status"
            className="border border-tc-line bg-tc-card p-6 text-center text-sm font-semibold text-tc-ash"
          >
            Đang tải danh sách bài học của em...
          </section>
        ) : isApiMode && lessonsError?.code === 'unauthorized' ? (
          <section
            role="alert"
            className="space-y-4 border border-tc-sea-line bg-tc-card p-6 text-center"
          >
            <LogIn
              className="mx-auto h-8 w-8 text-tc-sea-text"
              aria-hidden="true"
            />
            <h1 className="text-lg font-bold text-tc-ink">
              Đăng nhập bằng mã lớp trước
            </h1>
            <p className="text-sm text-tc-ash">{lessonsError.message}</p>
            <Link
              href="/student/login"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-tc-accent px-5 text-sm font-bold text-tc-on-accent hover:bg-tc-accent"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Đăng nhập học sinh</span>
            </Link>
          </section>
        ) : isApiMode && lessonsError ? (
          <section
            role="alert"
            className="space-y-3 border border-tc-danger bg-tc-danger-surface p-5 text-center"
          >
            <p className="text-sm font-bold text-tc-danger">
              {lessonsError.message}
            </p>
            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </section>
        ) : isApiMode && lessons.length === 0 ? (
          <section className="space-y-3 border border-tc-line bg-tc-card p-6 text-center">
            <h1 className="text-lg font-bold text-tc-ink">
              Gia sư chưa bật Luyện ở nhà hoặc chưa giao bài
            </h1>
            <Link
              href={backHomeHref}
              className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong bg-tc-card px-5 text-xs font-bold text-tc-ink"
            >
              Về Bài của tôi
            </Link>
          </section>
        ) : null}

        {/* MÀN 1: CHỌN BÀI & CHỌN GAME */}
        {phase === 'pick' && lessons.length > 0 && (
          <section className="space-y-5 border border-tc-line bg-tc-card p-4 sm:p-6">
            <div>
              <h1 className="flex items-center gap-2 text-lg font-bold text-tc-ink sm:text-xl">
                <Swords className="h-5 w-5 text-tc-sea-text" aria-hidden="true" />
                <span>Chọn bài và trò chơi Đấu với bạn</span>
              </h1>
              <p className="mt-1 text-xs text-tc-ash">
                Chỉ ghép các bạn cùng lớp và cùng bài học.
              </p>
            </div>

            <div>
              <label
                htmlFor="duel-lesson-select"
                className="mb-1 block text-xs font-bold text-tc-ink"
              >
                Bài học
              </label>
              <select
                id="duel-lesson-select"
                value={selectedLessonId}
                onChange={(e) => {
                  setSelectedLessonId(e.target.value);
                  setRoomError(null);
                }}
                className="min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink focus:border-tc-focus focus:outline-none"
              >
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title} ({l.topicName} ·{' '}
                    {computeDuelQuestionCount(l.words.length)} câu)
                  </option>
                ))}
              </select>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-xs font-bold text-tc-ink">
                Chọn trò chơi 1-1
              </legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {DUEL_GAME_OPTIONS.map((g) => {
                  const active = selectedGame === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedGame(g.id)}
                      className={`min-h-[64px] border p-3.5 text-left transition ${
                        active
                          ? 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text'
                          : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                      }`}
                    >
                      <span className="block text-sm font-bold">{g.label}</span>
                      <span className="mt-0.5 block text-xs text-tc-ash">
                        {g.shortDesc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Tùy chọn giả lập demo (chỉ hiện ở chế độ demo) */}
            {!isApiMode && (
              <div className="space-y-3 border border-dashed border-tc-line-strong bg-tc-paper p-3.5 text-xs">
                <p className="font-bold uppercase tracking-wider text-tc-ash">
                  Tùy chọn thử bản mẫu
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="duel-demo-preset"
                      className="mb-1 block font-semibold text-tc-ink"
                    >
                      Kịch bản ghép cặp
                    </label>
                    <select
                      id="duel-demo-preset"
                      value={demoPreset}
                      onChange={(e) =>
                        setDemoPreset(e.target.value as DemoPreset)
                      }
                      className="min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink"
                    >
                      <option value="bot_3s">
                        Ghép nhanh 3 giây → Bạn Máy
                      </option>
                      <option value="bot_20s">
                        Chờ đủ 20 giây → Bạn Máy
                      </option>
                      <option value="human_3s">
                        Gặp bạn cùng lớp (Em B, 3 giây)
                      </option>
                    </select>
                  </div>

                  <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 self-end border border-tc-line bg-tc-card px-3 py-2 font-semibold text-tc-ink">
                    <input
                      type="checkbox"
                      checked={simulateClassMatch}
                      onChange={(e) => {
                        setSimulateClassMatch(e.target.checked);
                        setRoomError(null);
                      }}
                      className="h-5 w-5 shrink-0 accent-tc-danger"
                    />
                    <span>Giả lập lớp đang có trận cả lớp (lỗi 409)</span>
                  </label>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleJoinQueue()}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-tc-accent px-6 text-sm font-bold text-tc-on-accent hover:bg-tc-accent"
              >
                <Swords className="h-4 w-4" aria-hidden="true" />
                <span>Tìm bạn đấu</span>
              </button>
            </div>
          </section>
        )}

        {/* MÀN 2: HÀNG CHỜ (ĐẾM 20 GIÂY) */}
        {phase === 'queue' && (
          <section
            aria-label="Hàng chờ ghép trận"
            className="space-y-4 border border-tc-line bg-tc-card p-6 text-center"
          >
            <Loader2
              className="mx-auto h-9 w-9 animate-spin text-tc-sea-text"
              aria-hidden="true"
            />
            <h1
              role="status"
              aria-live="polite"
              className="text-lg font-bold text-tc-ink"
            >
              Đang tìm bạn cùng lớp...
            </h1>
            <p className="break-words text-sm text-tc-ash">
              Bài: <strong>{selectedLesson?.title}</strong> · Trò chơi:{' '}
              <strong>{getDuelGameLabel(selectedGame)}</strong>
            </p>
            <p className="text-2xl font-extrabold tabular-nums text-tc-sea-text">
              Còn {computeQueueRemainingSec(waitedSec)} giây
            </p>
            <p className="text-xs text-tc-ash">
              Sau {QUEUE_WAIT_BOT_SEC} giây nếu chưa có bạn cùng lớp, hệ thống sẽ
              ghép với <strong>Bạn Máy</strong>.
            </p>
            <div>
              <button
                type="button"
                onClick={() => void handleCancelQueue()}
                className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong bg-tc-card px-6 text-xs font-bold text-tc-ink hover:bg-tc-paper"
              >
                Hủy tìm
              </button>
            </div>
          </section>
        )}

        {/* MÀN 3: PHÒNG / SẴN SÀNG + ĐẾM NGƯỢC 3 GIÂY */}
        {phase === 'ready' && room && mePlayer && oppPlayer && (
          <section
            aria-label="Phòng chờ sẵn sàng"
            className="space-y-5 border border-tc-line bg-tc-card p-4 sm:p-6"
          >
            <div className="text-center">
              <span className="inline-flex items-center rounded-full border border-tc-sea-line bg-tc-sea-surface px-3 py-1 text-xs font-bold text-tc-sea-text">
                {getDuelGameLabel(room.game)} · {room.questionCount} câu
              </span>
              <h1 className="mt-2 break-words text-lg font-bold text-tc-ink">
                {room.lessonTitle}
              </h1>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[mePlayer, oppPlayer].map((p) => (
                <div
                  key={p.seat}
                  className="flex flex-wrap items-center justify-between gap-2.5 border border-tc-line bg-tc-paper p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                        p.isBot
                          ? 'bg-tc-sea-surface text-tc-sea-text'
                          : 'bg-tc-accent text-tc-on-accent'
                      }`}
                    >
                      {p.isBot ? (
                        <Bot className="h-6 w-6" aria-hidden="true" />
                      ) : (
                        <User className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-tc-ink">
                        {p.nickname}
                        {p.isMe ? ' (Em)' : ''}
                      </p>
                      <p className="text-xs text-tc-ash">
                        {p.isBot ? 'Đối thủ máy (Bot)' : 'Bạn cùng lớp'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.away && !p.isMe && (
                      <span className="rounded-full border border-tc-sea-line bg-tc-sea-surface px-2.5 py-1 text-xs font-bold text-tc-sea-text">
                        Mất kết nối
                      </span>
                    )}
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold ${
                        p.ready
                          ? 'border-tc-success bg-tc-success-surface text-tc-success'
                          : 'border-tc-line-strong bg-tc-card text-tc-ash'
                      }`}
                    >
                      {p.ready ? 'Đã sẵn sàng' : 'Chưa sẵn sàng'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {countdownSec !== null ? (
              <div className="py-3 text-center">
                <p className="text-xs font-bold uppercase tracking-wider text-tc-ash">
                  Trận đấu bắt đầu sau
                </p>
                <p className="mt-1 text-4xl font-extrabold tabular-nums text-tc-sea-text">
                  {countdownSec}
                </p>
              </div>
            ) : waitingForRoomStart ? (
              <div className="space-y-3 py-3 text-center">
                <Loader2
                  className="mx-auto h-7 w-7 animate-spin text-tc-sea-text"
                  aria-hidden="true"
                />
                <p
                  role="status"
                  aria-live="polite"
                  className="text-sm font-bold text-tc-ink"
                >
                  {room.status === 'waiting'
                    ? 'Đang chờ bạn bấm Sẵn sàng...'
                    : 'Đang chuẩn bị câu hỏi...'}
                </p>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleRefreshReadyRoom()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-sea-line bg-tc-sea-surface px-5 text-xs font-bold text-tc-sea-text hover:bg-tc-sea-surface"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Thử lại</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLeaveRoom()}
                    className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong bg-tc-card px-5 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                  >
                    Rời phòng
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleLeaveRoom()}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong bg-tc-card px-5 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                >
                  Rời phòng
                </button>
                <button
                  type="button"
                  onClick={() => void handleReadyClick()}
                  className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-tc-success-surface px-6 text-sm font-bold text-tc-success hover:opacity-95"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Sẵn sàng</span>
                </button>
              </div>
            )}
          </section>
        )}

        {/* MÀN 4: TRONG TRẬN (ĐƠN GIẢN, KHÔNG ĐỤNG CẢNH GAME THẬT) */}
        {phase === 'playing' && gameScene && room && (
          <SceneHost
            room={room}
            dataSource={() => dsRef.current}
            onFinished={(res) => {
              setResult(res);
              setPhase('result');
            }}
            onCancelled={(r) => {
              setRoom(r);
              setCancelReason(r.cancelReason ?? null);
              setPhase('cancelled');
            }}
            onError={(err) => {
              setRoomError(err);
              setPhase('pick');
            }}
            onLeave={() => void handleLeaveRoom()}
          />
        )}

        {phase === 'playing' && !gameScene && room && mePlayer && oppPlayer && currentQuestion && (
          <section
            aria-label="Đang đấu 1-1"
            className="space-y-4 border border-tc-line bg-tc-card p-4 sm:p-6"
          >
            {/* Thanh 2 người chơi + đồng hồ */}
            <div className="space-y-3 border-b border-tc-line pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-tc-sea-text">
                  {getDuelGameLabel(room.game)} · Câu {currentIdx + 1}/{totalQ}
                </span>
                <span className="inline-flex items-center gap-1 font-bold tabular-nums text-tc-ink">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{formatClockMmSs(remainingMatchSec)}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Tiến độ của mình */}
                <div className="space-y-1.5 border border-tc-line bg-tc-paper p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-bold">
                    <span className="flex min-w-0 items-center gap-1.5 text-tc-ink">
                      <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="break-words">{mePlayer.nickname} (Em)</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-tc-success">
                      {myCorrectCount}/{totalQ} đúng
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-tc-paper">
                    <div
                      className="h-full bg-tc-accent transition-all"
                      style={{
                        width: `${Math.round((myAnsweredCount / totalQ) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Tiến độ đối thủ (hiện rõ Bạn Máy + robot ngay trong trận) */}
                <div className="space-y-1.5 border border-tc-line bg-tc-paper p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-bold">
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-tc-ink">
                      {oppPlayer.isBot ? (
                        <Bot
                          className="h-4 w-4 shrink-0 text-tc-sea-text"
                          aria-hidden="true"
                        />
                      ) : (
                        <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span className="break-words">
                        {oppPlayer.nickname}
                        {oppPlayer.isBot ? ' (Máy)' : ''}
                      </span>
                      {oppPlayer.away && (
                        <span className="rounded-full border border-tc-sea-line bg-tc-sea-surface px-2 py-0.5 text-[11px] font-bold text-tc-sea-text">
                          Mất kết nối
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 tabular-nums text-tc-ash">
                      {oppProgress.correct}/{totalQ} đúng
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-tc-paper">
                    <div
                      className="h-full bg-tc-accent transition-all"
                      style={{
                        width: `${Math.round((oppProgress.answered / totalQ) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Câu hỏi trắc nghiệm */}
            <div className="py-2 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-tc-ash">
                Chọn nghĩa tiếng Việt đúng
              </p>
              <h2 className="mt-1.5 break-words text-2xl font-extrabold text-tc-ink">
                {currentQuestion.prompt}
              </h2>
              {currentQuestion.promptIpa && (
                <p className="mt-1 text-sm font-medium text-tc-sea-text">
                  {currentQuestion.promptIpa}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {currentQuestion.choices.map((c) => {
                const isPicked = pickedWordId === c.wordId;
                let cls =
                  'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper';
                if (hasAnswered) {
                  if (c.isCorrect) {
                    cls = 'border-tc-success bg-tc-success-surface text-tc-success';
                  } else if (isPicked) {
                    cls = 'border-tc-danger bg-tc-danger-surface text-tc-danger';
                  } else {
                    cls = 'border-tc-line bg-tc-paper text-tc-ash';
                  }
                }
                return (
                  <button
                    key={c.wordId}
                    type="button"
                    disabled={hasAnswered}
                    onClick={() => handlePickChoice(c.wordId)}
                    className={`flex min-h-[52px] min-w-0 w-full items-center justify-between gap-2 border px-4 py-3 text-left text-sm font-bold ${cls}`}
                  >
                    <span className="break-words">{c.text}</span>
                    {hasAnswered && c.isCorrect && (
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    {hasAnswered && isPicked && !c.isCorrect && (
                      <X className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>

            {hasAnswered && (
              <div className="flex flex-wrap items-center justify-between gap-3 border border-tc-line bg-tc-paper p-3.5">
                <p className="text-xs font-semibold text-tc-ink">
                  {pickedWordId === currentQuestion.wordId
                    ? 'Chính xác!'
                    : `Đáp án đúng: ${currentQuestion.wordEn} — ${currentQuestion.wordVi}`}
                </p>
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:opacity-95"
                >
                  <span>
                    {currentIdx + 1 < questions.length
                      ? 'Câu tiếp'
                      : 'Xem kết quả'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </section>
        )}

        {/* MÀN PHÒNG BỊ HỦY (cancelReason: not-ready | left | class-match-open) */}
        {phase === 'cancelled' && (
          <section
            role="status"
            aria-label="Phòng đã bị hủy"
            className="space-y-4 border border-tc-danger bg-tc-card p-6 text-center"
          >
            <AlertTriangle
              className="mx-auto h-10 w-10 text-tc-danger"
              aria-hidden="true"
            />
            <h1 className="text-lg font-extrabold text-tc-ink">
              Phòng chơi đã kết thúc
            </h1>
            <p className="text-sm font-semibold text-tc-ash">
              {getRoomCancelReasonMessage(cancelReason)}
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRoom(null);
                  setResult(null);
                  setCancelReason(null);
                  setWaitingForRoomStart(false);
                  setCountdownSec(null);
                  setPhase('pick');
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:bg-tc-accent"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Chọn bài khác</span>
              </button>
              <Link
                href={backHomeHref}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-5 text-xs font-bold text-tc-ink hover:bg-tc-paper"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Về bài</span>
              </Link>
            </div>
          </section>
        )}

        {/* MÀN 5: KẾT QUẢ TRẬN ĐẤU (hoặc CHỜ ĐỐI THỦ / BẠN MÁY NỘP BÀI) */}
        {phase === 'result' && result && (
          <section
            aria-label="Kết quả đấu 1-1"
            className="space-y-5 border border-tc-line bg-tc-card p-5 sm:p-7"
          >
            {result.pending || result.outcome === null ? (
              <div
                role="status"
                aria-live="polite"
                className="space-y-3 text-center"
              >
                <Loader2
                  className="mx-auto h-10 w-10 animate-spin text-tc-sea-text"
                  aria-hidden="true"
                />
                <h1 className="break-words text-xl font-extrabold text-tc-ink">
                  {result.opponent.isBot || room?.hasBot
                    ? 'Bạn Máy đang làm nốt...'
                    : 'Đang chờ bạn nộp bài...'}
                </h1>
                <p className="break-words text-xs font-semibold text-tc-ash">
                  {result.opponent.isBot || room?.hasBot
                    ? 'Bạn Máy sẽ hoàn thành theo nhịp riêng (tối đa khoảng 2,5 phút). Em có thể chờ xem kết quả hoặc rời phòng ngay mà không bị phạt.'
                    : 'Hệ thống sẽ tự cập nhật thắng/thua ngay khi bạn nộp bài xong.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2 text-center">
                <Trophy
                  className="mx-auto h-10 w-10 text-tc-sea-text"
                  aria-hidden="true"
                />
                <h1 className="text-2xl font-extrabold text-tc-ink">
                  {result.outcome === 'win'
                    ? 'Em đã thắng!'
                    : result.outcome === 'lose'
                      ? 'Em thua sát nút — cố lên nhé!'
                      : 'Hai bên hòa nhau!'}
                </h1>
                <p className="text-xs font-semibold text-tc-success">
                  Kết quả đã được tính vào tiến độ Bài đã học của em.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="border border-tc-line bg-tc-paper p-4">
                <p className="text-xs font-bold text-tc-ash">
                  {result.me.nickname} (Em)
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-tc-sea-text">
                  {result.me.correct}/{result.me.total}
                </p>
              </div>
              <div className="border border-tc-line bg-tc-paper p-4">
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-tc-ash">
                  {result.opponent.isBot && (
                    <Bot className="h-4 w-4 text-tc-sea-text" aria-hidden="true" />
                  )}
                  <span>{result.opponent.nickname}</span>
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-tc-ink">
                  {result.pending || result.outcome === null
                    ? 'Đang làm...'
                    : `${result.opponent.correct}/${result.opponent.total}`}
                </p>
              </div>
            </div>

            {result.me.wrongWordIds.length > 0 ? (
              <div className="space-y-2 border border-tc-danger bg-tc-danger-surface p-4">
                <h2 className="text-sm font-bold text-tc-danger">
                  Từ sai của em để ôn lại ({result.me.wrongWordIds.length} từ):
                </h2>
                <ul className="divide-y divide-tc-danger">
                  {result.me.wrongWordIds.map((wid) => {
                    const w = wordById.get(wid);
                    if (!w) return null;
                    return (
                      <li
                        key={wid}
                        className="flex flex-wrap justify-between gap-2 py-2 text-sm"
                      >
                        <strong className="font-bold text-tc-ink">
                          {w.en}
                        </strong>
                        <span className="text-tc-ash">{w.vi}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="border border-tc-success bg-tc-success-surface p-4 text-center text-sm font-bold text-tc-success">
                Xuất sắc! Em không sai từ nào trong trận này.
              </p>
            )}

            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              {result.pending || result.outcome === null ? (
                <button
                  type="button"
                  onClick={() => void handleLeaveRoom()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-5 py-2 text-center text-xs font-bold text-tc-ink hover:bg-tc-paper"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Rời phòng (không bị phạt)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setRoom(null);
                    setCancelReason(null);
                    setWaitingForRoomStart(false);
                    setPhase('pick');
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:bg-tc-accent"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Đấu lại</span>
                </button>
              )}
              {result.me.wrongWordIds.length > 0 && (
                <Link
                  href={`/flashcard-demo/luyen-nhanh?lessonId=${encodeURIComponent(selectedLessonId)}&mode=weak${isApiMode ? '&source=api' : ''}`}
                  className="inline-flex min-h-[44px] items-center rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:bg-tc-accent"
                >
                  Ôn từ sai
                </Link>
              )}
              <Link
                href={backHomeHref}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-5 text-xs font-bold text-tc-ink hover:bg-tc-paper"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Về bài</span>
              </Link>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
