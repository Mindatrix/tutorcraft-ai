'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Check,
  Clock,
  Grid2x2,
  Maximize2,
  Minimize2,
  RotateCcw,
} from 'lucide-react';
import { DEMO_STUDENT_ID } from './mock-data';
import {
  createMockFlashcardRepository,
  isCardReadyForStudy,
  type FlashcardRepository,
} from './repository';
import type { Deck, Word } from './types';

const MIN_PAIRS = 3;
const MAX_PAIRS = 6;
const PENALTY_MS_PER_MISTAKE = 1000;

interface MatchTile {
  tileId: string;
  wordId: string;
  side: 'en' | 'vi';
  text: string;
  ipa?: string;
}

function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function formatDurationVi(ms: number): string {
  const sec = Math.max(0, ms) / 1000;
  if (sec < 60) return `${sec.toFixed(1)} giây`;
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(1).padStart(4, '0');
  return `${mins}p ${rem}s`;
}

function formatClockMmSs(ms: number): string {
  const totalTenths = Math.floor(Math.max(0, ms) / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const secs = totalSec % 60;
  const mins = Math.floor(totalSec / 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

/**
 * Lưới ô lấp đều toàn bộ vùng chơi cho cả 3, 4, 5, 6 cặp:
 * - Điện thoại dọc: 2 cột x (3/4/5/6) hàng
 * - Máy tính & điện thoại ngang: 4 cột x 3 hàng (6 cặp), 5x2 (5 cặp), 4x2 (4 cặp), 3x2 (3 cặp)
 */
function gridClassForPairs(pairCount: number): string {
  switch (pairCount) {
    case 3:
      return 'grid-cols-2 grid-rows-3 md:grid-cols-3 md:grid-rows-2 landscape:grid-cols-3 landscape:grid-rows-2';
    case 4:
      return 'grid-cols-2 grid-rows-4 md:grid-cols-4 md:grid-rows-2 landscape:grid-cols-4 landscape:grid-rows-2';
    case 5:
      return 'grid-cols-2 grid-rows-5 md:grid-cols-5 md:grid-rows-2 landscape:grid-cols-5 landscape:grid-rows-2';
    default:
      return 'grid-cols-2 grid-rows-6 md:grid-cols-4 md:grid-rows-3 landscape:grid-cols-4 landscape:grid-rows-3';
  }
}

interface MatchGameViewProps {
  deckId: string;
  assignmentId?: string | null;
}

const subscribeNothing = () => () => {};
const subscribeFullscreen = (onChange: () => void) => {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
};
const fullscreenSupported = () =>
  Boolean(document.fullscreenEnabled) &&
  typeof document.documentElement.requestFullscreen === 'function';

/** Chọn tối đa 6 cặp ngẫu nhiên và xáo các ô. */
function buildRound(words: Word[]): { tiles: MatchTile[]; pairTotal: number } {
  const chosen = shuffleArray(words).slice(0, MAX_PAIRS);
  const builtTiles: MatchTile[] = [];
  for (const w of chosen) {
    builtTiles.push({
      tileId: `en-${w.id}`,
      wordId: w.id,
      side: 'en',
      text: w.english,
      ipa: w.ipa,
    });
    builtTiles.push({
      tileId: `vi-${w.id}`,
      wordId: w.id,
      side: 'vi',
      text: w.vietnamese,
    });
  }
  return { tiles: shuffleArray(builtTiles), pairTotal: chosen.length };
}

/** Mở bàn chơi từ thư viện thẻ (localStorage): chỉ gọi ở trình duyệt, một lần cho mỗi bộ thẻ. */
function openMatchGame(deckId: string) {
  const repo = createMockFlashcardRepository();
  const deck: Deck | null = repo.getDeckById(deckId) ?? null;
  if (!deck) {
    return { repo, deck, readyWords: [] as Word[], best: null, tiles: [] as MatchTile[], pairTotal: 0, startMs: 0 };
  }
  const readyWords = repo
    .getDeckWords(deckId)
    .map((it) => it.word)
    .filter((w) => isCardReadyForStudy(w));
  const best = repo.getBestMatchTimeMs(deckId);
  const round =
    readyWords.length >= MIN_PAIRS ? buildRound(readyWords) : { tiles: [], pairTotal: 0 };
  return { repo, deck, readyWords, best, ...round, startMs: round.pairTotal > 0 ? Date.now() : 0 };
}

export default function MatchGameView(props: MatchGameViewProps) {
  // Thẻ nằm trong localStorage: máy chủ và lần hydrate đầu chỉ hiện dòng "Đang chuẩn bị".
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  if (!hydrated) {
    return (
      <div className="flex h-[100dvh] items-center justify-center bg-white px-4 text-sm text-[#6E6E73]">
        Đang chuẩn bị bàn ghép cặp...
      </div>
    );
  }
  return <MatchGame key={props.deckId} {...props} />;
}

function MatchGame({ deckId, assignmentId = null }: MatchGameViewProps) {
  const [initial] = useState(() => openMatchGame(deckId));
  const repoRef = useRef<FlashcardRepository | null>(initial.repo);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const roundStartMsRef = useRef<number>(initial.startMs);
  const lastActionMsRef = useRef<number>(initial.startMs);
  const mistakesRef = useRef<number>(0);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const deck = initial.deck;
  const readyWords = initial.readyWords;

  // Trạng thái toàn màn hình trình duyệt (ẩn nút nếu thiết bị không hỗ trợ)
  const canFullscreen = useSyncExternalStore(subscribeNothing, fullscreenSupported, () => false);
  const isFullscreen = useSyncExternalStore(
    subscribeFullscreen,
    () => Boolean(document.fullscreenElement),
    () => false,
  );

  // Trạng thái ván chơi
  const [tiles, setTiles] = useState<MatchTile[]>(initial.tiles);
  const [pairTotal, setPairTotal] = useState(initial.pairTotal);
  const [matchedWordIds, setMatchedWordIds] = useState<string[]>([]);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [mismatchPair, setMismatchPair] = useState<[string, string] | null>(
    null,
  );
  const [justMatchedWordId, setJustMatchedWordId] = useState<string | null>(
    null,
  );
  const [mistakes, setMistakes] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [bestTimeMs, setBestTimeMs] = useState<number | null>(initial.best);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string>(
    'Chạm một ô thuật ngữ rồi chạm ô nghĩa tương ứng.',
  );

  const startRound = useCallback(
    (words: Word[], currentBest: number | null) => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      const round = buildRound(words);

      const now = Date.now();
      roundStartMsRef.current = now;
      lastActionMsRef.current = now;
      mistakesRef.current = 0;
      setTiles(round.tiles);
      setPairTotal(round.pairTotal);
      setMatchedWordIds([]);
      setSelectedTileId(null);
      setMismatchPair(null);
      setJustMatchedWordId(null);
      setMistakes(0);
      setElapsedMs(0);
      setIsFinished(false);
      setIsNewRecord(false);
      setBestTimeMs(currentBest);
      setFeedbackMsg('Chạm một ô thuật ngữ rồi chạm ô nghĩa tương ứng.');
    },
    [],
  );

  // Rời bàn chơi: huỷ hẹn giờ hiệu ứng còn chờ.
  useEffect(() => {
    const timer = feedbackTimerRef;
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // Đồng hồ đếm lên trong lúc chơi
  useEffect(() => {
    if (!deck || pairTotal < MIN_PAIRS || isFinished) return;
    const interval = setInterval(() => {
      setElapsedMs(Date.now() - roundStartMsRef.current);
    }, 100);
    return () => clearInterval(interval);
  }, [deck, pairTotal, isFinished]);

  const handleToggleFullscreen = async () => {
    if (!canFullscreen) return;
    try {
      if (!document.fullscreenElement) {
        const target = containerRef.current ?? document.documentElement;
        await target.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Bỏ qua nếu trình duyệt từ chối
    }
  };

  const handleSelectTile = useCallback((tile: MatchTile) => {
    if (isFinished) return;
    if (matchedWordIds.includes(tile.wordId)) return;
    if (mismatchPair || justMatchedWordId) return;

    if (selectedTileId === tile.tileId) {
      setSelectedTileId(null);
      setFeedbackMsg('Đã bỏ chọn. Chạm một ô để bắt đầu ghép.');
      return;
    }

    if (!selectedTileId) {
      setSelectedTileId(tile.tileId);
      setFeedbackMsg(
        tile.side === 'en'
          ? `Đã chọn "${tile.text}" — hãy chọn nghĩa tiếng Việt tương ứng.`
          : `Đã chọn "${tile.text}" — hãy chọn từ tiếng Anh tương ứng.`,
      );
      return;
    }

    const first = tiles.find((t) => t.tileId === selectedTileId);
    if (!first) {
      setSelectedTileId(tile.tileId);
      return;
    }

    if (first.side === tile.side) {
      setSelectedTileId(tile.tileId);
      setFeedbackMsg(
        tile.side === 'en'
          ? `Đổi sang "${tile.text}" — hãy chọn nghĩa tiếng Việt tương ứng.`
          : `Đổi sang "${tile.text}" — hãy chọn từ tiếng Anh tương ứng.`,
      );
      return;
    }

    const now = Date.now();
    const durationMs = Math.max(100, now - lastActionMsRef.current);
    lastActionMsRef.current = now;
    const repo = repoRef.current;

    if (first.wordId === tile.wordId) {
      repo?.recordAnswerEvent({
        studentId: DEMO_STUDENT_ID,
        wordId: tile.wordId,
        source: 'flashcard',
        questionType: 'match',
        isCorrect: true,
        durationMs,
        assignmentId,
      });

      setSelectedTileId(null);
      setJustMatchedWordId(tile.wordId);
      setFeedbackMsg('Khớp chính xác!');

      const nextMatched = [...matchedWordIds, tile.wordId];
      const completedAll = nextMatched.length >= pairTotal;

      feedbackTimerRef.current = setTimeout(() => {
        setJustMatchedWordId(null);
        setMatchedWordIds(nextMatched);
        if (completedAll) {
          const finalPlayMs = Date.now() - roundStartMsRef.current;
          const finalTotalMs =
            finalPlayMs + mistakesRef.current * PENALTY_MS_PER_MISTAKE;
          setElapsedMs(finalPlayMs);
          setIsFinished(true);
          if (repo) {
            const prevBest = repo.getBestMatchTimeMs(deckId);
            const savedBest = repo.saveBestMatchTimeMs(deckId, finalTotalMs);
            setBestTimeMs(savedBest);
            setIsNewRecord(prevBest === null || finalTotalMs < prevBest);
          }
          setFeedbackMsg('Hoàn thành ván ghép cặp!');
        } else {
          setFeedbackMsg(
            `Còn ${pairTotal - nextMatched.length} cặp nữa — tiếp tục nhé.`,
          );
        }
      }, 220);
    } else {
      const targetWordId = first.side === 'en' ? first.wordId : tile.wordId;
      repo?.recordAnswerEvent({
        studentId: DEMO_STUDENT_ID,
        wordId: targetWordId,
        source: 'flashcard',
        questionType: 'match',
        isCorrect: false,
        durationMs,
        assignmentId,
      });

      mistakesRef.current += 1;
      setMistakes(mistakesRef.current);
      setMismatchPair([first.tileId, tile.tileId]);
      setFeedbackMsg('Chưa khớp (+1 giây) — hãy chọn lại nhé.');

      feedbackTimerRef.current = setTimeout(() => {
        setMismatchPair(null);
        setSelectedTileId(null);
      }, 480);
    }
  }, [isFinished, matchedWordIds, mismatchPair, justMatchedWordId, selectedTileId, tiles, pairTotal, deckId, assignmentId]);

  if (!deck) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center bg-white px-4 text-center text-[#1D1D1F]">
        <h1 className="text-2xl font-bold tracking-tight">
          Không tìm thấy bộ thẻ
        </h1>
        <p className="mt-2 text-sm text-[#515154]">
          Bộ thẻ này không tồn tại hoặc đã bị xóa khỏi thư viện.
        </p>
        <Link
          href="/flashcard-demo"
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại Thư viện</span>
        </Link>
      </div>
    );
  }

  const totalDisplayMs = elapsedMs + mistakes * PENALTY_MS_PER_MISTAKE;

  return (
    <div
      ref={containerRef}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
      className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white text-[#1D1D1F] antialiased"
    >
      {/* Full-bleed Top Bar: Chứa Thoát, Đồng hồ/Số cặp/Số sai to rõ, Toàn màn hình, Ván mới */}
      <header className="shrink-0 border-b border-black/12 bg-[#F5F5F7]">
        <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3 py-2 md:px-6 md:py-2.5 landscape:py-1.5">
          {/* Left: Thoát + Tên bộ (ẩn tên ở màn hẹp để nhường chỗ cho chỉ số to) */}
          <div className="flex items-center gap-2.5">
            <Link
              href={`/flashcard-demo/deck/${deck.id}`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-sm font-bold text-[#0071E3] hover:underline md:text-base"
            >
              <ArrowLeft className="h-4 w-4 md:h-5 md:w-5" />
              <span>Thoát</span>
            </Link>
            <span className="hidden max-w-[220px] truncate text-sm font-semibold text-[#515154] lg:inline">
              · {deck.title}
            </span>
          </div>

          {/* Center: Đồng hồ, Số cặp, Số sai to rõ */}
          <div className="flex items-center gap-3 sm:gap-5 md:gap-7">
            <span className="inline-flex items-center gap-1.5 text-base font-extrabold tabular-nums text-[#1D1D1F] sm:text-xl md:text-2xl">
              <Clock className="h-4 w-4 text-[#0071E3] sm:h-5 sm:w-5" />
              <span>{formatClockMmSs(totalDisplayMs)}</span>
              {mismatchPair && (
                <span className="bg-[#D9531E] px-2 py-0.5 text-xs font-extrabold text-white sm:text-sm">
                  +1 giây
                </span>
              )}
            </span>

            <span className="text-sm font-bold text-[#1D1D1F] sm:text-lg md:text-xl">
              <span className="hidden sm:inline">Cặp: </span>
              <span className="tabular-nums text-[#0071E3]">
                {matchedWordIds.length}/{pairTotal}
              </span>
            </span>

            <span className="text-sm font-bold text-[#515154] sm:text-lg md:text-xl">
              Sai:{' '}
              <span
                className={`tabular-nums ${
                  mistakes > 0 ? 'text-[#D9531E]' : 'text-[#1D1D1F]'
                }`}
              >
                {mistakes}
              </span>
            </span>

            {bestTimeMs !== null && (
              <span className="hidden items-center gap-1 text-sm font-bold text-[#168052] lg:inline-flex">
                <Award className="h-4 w-4" />
                <span className="tabular-nums">
                  {formatDurationVi(bestTimeMs)}
                </span>
              </span>
            )}
          </div>

          {/* Right: Nút toàn màn hình (chỉ hiện nếu hỗ trợ) + Ván mới */}
          <div className="flex items-center gap-1.5">
            {canFullscreen && (
              <button
                type="button"
                onClick={() => void handleToggleFullscreen()}
                aria-label={
                  isFullscreen ? 'Thoát toàn màn hình' : 'Mở toàn màn hình'
                }
                title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/15 bg-white text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            )}

            <button
              type="button"
              disabled={readyWords.length < MIN_PAIRS}
              onClick={() => startRound(readyWords, bestTimeMs)}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-full border border-black/15 bg-white px-3 text-xs font-bold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3] disabled:opacity-40 md:px-4 md:text-sm"
            >
              <RotateCcw className="h-3.5 w-3.5 md:h-4 md:w-4" />
              <span className="hidden sm:inline">Ván mới</span>
            </button>
          </div>
        </div>

        {/* Dải trạng thái mỏng ngay dưới thanh trên (báo khớp / sai +1 giây rõ ràng) */}
        {readyWords.length >= MIN_PAIRS && !isFinished && (
          <div
            role="status"
            aria-live="polite"
            className={`flex min-h-[26px] w-full items-center justify-center gap-1.5 border-t border-black/8 px-3 py-1 text-center text-xs font-semibold sm:text-sm ${
              mismatchPair
                ? 'bg-[#D9531E] text-white'
                : justMatchedWordId
                  ? 'bg-[#168052] text-white'
                  : 'bg-white text-[#515154]'
            }`}
          >
            {mismatchPair && (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            )}
            {justMatchedWordId && (
              <Check className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            )}
            <span className="truncate">{feedbackMsg}</span>
          </div>
        )}
      </header>

      {/* Main Play Area: Lấp kín 100% phần còn lại dưới thanh trên, không bó bề ngang, không cuộn */}
      <main className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
        {readyWords.length < MIN_PAIRS ? (
          <div className="m-auto max-w-lg border border-black/10 bg-[#F5F5F7] p-8 text-center">
            <Grid2x2 className="mx-auto h-7 w-7 text-[#6E6E73]" />
            <h1 className="mt-3 text-xl font-bold text-[#1D1D1F]">
              Cần ít nhất {MIN_PAIRS} thẻ đủ hai mặt để chơi Ghép cặp
            </h1>
            <p className="mt-1.5 text-sm text-[#515154]">
              Bộ thẻ hiện mới có <strong>{readyWords.length}</strong> thẻ đủ cả
              mặt tiếng Anh và nghĩa tiếng Việt.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href={`/flashcard-demo/edit/${deck.id}`}
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF]"
              >
                Thêm thẻ trong trình soạn
              </Link>
              <Link
                href={`/flashcard-demo/deck/${deck.id}`}
                className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-5 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                Về trang bộ thẻ
              </Link>
            </div>
          </div>
        ) : isFinished ? (
          <div className="flex flex-1 items-center justify-center overflow-y-auto p-4 md:p-8">
            <section
              aria-label="Kết quả ván ghép cặp"
              className="w-full max-w-3xl border border-black/10 bg-[#F5F5F7] p-6 md:p-10"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#168052]">
                  <Check className="h-4 w-4" />
                  <span>Hoàn thành {pairTotal} cặp</span>
                </span>
                {isNewRecord && (
                  <span className="bg-[#0071E3] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    Kỷ lục mới
                  </span>
                )}
              </div>

              <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#1D1D1F] md:text-3xl">
                Bạn đã ghép xong toàn bộ bàn chơi!
              </h1>
              <p className="mt-1 text-sm text-[#515154]">
                Lịch ôn lặp lại ngắt quãng của các từ không bị thay đổi.
              </p>

              <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-black/10 pt-5 sm:grid-cols-4">
                <div className="border-l-2 border-black/25 pl-3">
                  <dt className="text-xs text-[#6E6E73]">Thời gian chơi</dt>
                  <dd className="mt-0.5 text-xl font-bold tabular-nums text-[#1D1D1F] md:text-2xl">
                    {formatDurationVi(elapsedMs)}
                  </dd>
                </div>
                <div className="border-l-2 border-[#D9531E] pl-3">
                  <dt className="text-xs text-[#6E6E73]">
                    Thời gian phạt ({mistakes} lần sai)
                  </dt>
                  <dd className="mt-0.5 text-xl font-bold tabular-nums text-[#D9531E] md:text-2xl">
                    +{mistakes} giây
                  </dd>
                </div>
                <div className="border-l-2 border-[#0071E3] pl-3">
                  <dt className="text-xs text-[#6E6E73]">Tổng thời gian</dt>
                  <dd className="mt-0.5 text-xl font-bold tabular-nums text-[#0071E3] md:text-2xl">
                    {formatDurationVi(totalDisplayMs)}
                  </dd>
                </div>
                <div className="border-l-2 border-[#168052] pl-3">
                  <dt className="text-xs text-[#6E6E73]">
                    Thành tích tốt nhất (theo tổng)
                  </dt>
                  <dd className="mt-0.5 text-xl font-bold tabular-nums text-[#168052] md:text-2xl">
                    {bestTimeMs !== null ? formatDurationVi(bestTimeMs) : '—'}
                  </dd>
                </div>
              </dl>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => startRound(readyWords, bestTimeMs)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#0071E3] px-6 text-sm font-semibold text-white hover:bg-[#0076DF]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Chơi lại</span>
                </button>
                <Link
                  href={`/flashcard-demo/deck/${deck.id}`}
                  className="inline-flex min-h-[46px] items-center rounded-full border border-black/20 bg-white px-6 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                >
                  Về trang bộ thẻ
                </Link>
                <Link
                  href="/flashcard-demo"
                  className="inline-flex min-h-[46px] items-center rounded-full bg-white px-6 text-sm font-semibold text-[#515154] hover:text-[#1D1D1F]"
                >
                  Về Thư viện
                </Link>
              </div>
            </section>
          </div>
        ) : (
          /* Lưới toàn màn hình: lấp kín 100% chiều rộng & chiều cao còn lại */
          <div
            className={`grid h-full w-full flex-1 gap-2 p-2 md:gap-3 md:p-3 landscape:gap-2 landscape:p-2 ${gridClassForPairs(
              pairTotal,
            )}`}
          >
            {tiles.map((tile) => {
              const isMatched = matchedWordIds.includes(tile.wordId);
              const isJustMatched = justMatchedWordId === tile.wordId;
              const isSelected = selectedTileId === tile.tileId;
              const isMismatched =
                mismatchPair !== null &&
                (mismatchPair[0] === tile.tileId ||
                  mismatchPair[1] === tile.tileId);

              if (isMatched) {
                return (
                  <div
                    key={tile.tileId}
                    aria-hidden="true"
                    className="h-full min-h-0 w-full border border-dashed border-black/8 bg-[#F5F5F7]/35"
                  />
                );
              }

              let stateClasses =
                tile.side === 'en'
                  ? 'border-2 border-black/15 bg-white text-[#1D1D1F] hover:border-[#0071E3]'
                  : 'border-2 border-black/15 bg-[#F5F5F7] text-[#1D1D1F] hover:border-[#0071E3]';

              if (isSelected) {
                stateClasses =
                  'border-[3px] border-[#005BB5] bg-[#0071E3] text-white shadow-inner';
              }
              if (isJustMatched) {
                stateClasses =
                  'border-[3px] border-[#0F5D3B] bg-[#168052] text-white';
              }
              if (isMismatched) {
                stateClasses =
                  'border-[3px] border-[#A63608] bg-[#D9531E] text-white';
              }

              return (
                <button
                  key={tile.tileId}
                  type="button"
                  onClick={() => handleSelectTile(tile)}
                  aria-pressed={isSelected}
                  className={`flex h-full min-h-0 w-full touch-manipulation flex-col items-center justify-center overflow-hidden px-2.5 py-2 text-center transition-colors focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-[#0071E3] md:px-5 ${stateClasses}`}
                >
                  <span
                    className={`mb-1 text-[10px] font-bold uppercase tracking-[0.08em] md:text-xs ${
                      isSelected || isJustMatched || isMismatched
                        ? 'text-white/90'
                        : 'text-[#6E6E73]'
                    }`}
                  >
                    {tile.side === 'en' ? 'Tiếng Anh' : 'Nghĩa Việt'}
                  </span>

                  <span
                    style={{
                      fontSize:
                        tile.side === 'en'
                          ? 'clamp(18px, min(2.8vw, 4.6dvh), 40px)'
                          : 'clamp(15px, min(2.3vw, 3.8dvh), 32px)',
                    }}
                    className={`w-full whitespace-normal break-words leading-[1.18] ${
                      tile.side === 'en' ? 'font-extrabold' : 'font-semibold'
                    }`}
                  >
                    {tile.text}
                  </span>

                  {tile.side === 'en' && tile.ipa && (
                    <span
                      style={{
                        fontFamily:
                          "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                      }}
                      className={`mt-1 hidden text-sm md:block landscape:hidden lg:landscape:block ${
                        isSelected || isJustMatched || isMismatched
                          ? 'text-white/90'
                          : 'text-[#0071E3]'
                      }`}
                    >
                      {tile.ipa}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
