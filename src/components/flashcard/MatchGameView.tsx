'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Check,
  Clock,
  Grid2x2,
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

export default function MatchGameView({
  deckId,
  assignmentId = null,
}: {
  deckId: string;
  assignmentId?: string | null;
}) {
  const repoRef = useRef<FlashcardRepository | null>(null);
  const roundStartMsRef = useRef<number>(0);
  const lastActionMsRef = useRef<number>(0);
  const mistakesRef = useRef<number>(0);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [readyWords, setReadyWords] = useState<Word[]>([]);

  // Trạng thái ván chơi
  const [tiles, setTiles] = useState<MatchTile[]>([]);
  const [pairTotal, setPairTotal] = useState(0);
  const [matchedWordIds, setMatchedWordIds] = useState<string[]>([]);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [mismatchPair, setMismatchPair] = useState<[string, string] | null>(null);
  const [justMatchedWordId, setJustMatchedWordId] = useState<string | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [bestTimeMs, setBestTimeMs] = useState<number | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string>(
    'Chạm một ô thuật ngữ rồi chạm ô nghĩa tương ứng.',
  );

  const startRound = useCallback((words: Word[], currentBest: number | null) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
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

    const now = Date.now();
    roundStartMsRef.current = now;
    lastActionMsRef.current = now;
    mistakesRef.current = 0;
    setTiles(shuffleArray(builtTiles));
    setPairTotal(chosen.length);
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
  }, []);

  useEffect(() => {
    const repo = createMockFlashcardRepository();
    repoRef.current = repo;
    const found = repo.getDeckById(deckId);
    if (!found) {
      setDeck(null);
      setLoaded(true);
      return;
    }

    const items = repo.getDeckWords(deckId);
    const validWords = items
      .map((it) => it.word)
      .filter((w) => isCardReadyForStudy(w));
    const best = repo.getBestMatchTimeMs(deckId);

    setDeck(found);
    setReadyWords(validWords);
    setBestTimeMs(best);
    if (validWords.length >= MIN_PAIRS) {
      startRound(validWords, best);
    }
    setLoaded(true);

    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, [deckId, startRound]);

  // Đồng hồ đếm lên trong lúc chơi
  useEffect(() => {
    if (!loaded || !deck || pairTotal < MIN_PAIRS || isFinished) return;
    const interval = setInterval(() => {
      setElapsedMs(Date.now() - roundStartMsRef.current);
    }, 100);
    return () => clearInterval(interval);
  }, [loaded, deck, pairTotal, isFinished]);

  const handleSelectTile = (tile: MatchTile) => {
    if (isFinished) return;
    if (matchedWordIds.includes(tile.wordId)) return;
    if (mismatchPair || justMatchedWordId) return;

    // Bấm lại ô đang chọn -> bỏ chọn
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

    // Chọn 2 ô cùng loại (cùng tiếng Anh hoặc cùng tiếng Việt) -> đổi ô đang chọn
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
      // Ghép ĐÚNG — ghi answer_events (nguồn flashcard, kiểu match), KHÔNG đổi lịch ôn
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
      // Ghép SAI — ghi answer_events (isCorrect = false), KHÔNG đổi lịch ôn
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
  };

  if (!loaded) {
    return (
      <div className="min-h-screen bg-white px-4 py-16 text-center text-sm text-[#6E6E73]">
        Đang chuẩn bị bàn ghép cặp...
      </div>
    );
  }

  if (!deck) {
    return (
      <div className="min-h-screen bg-white px-4 py-16 text-center text-[#1D1D1F]">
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

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1D1D1F] antialiased">
      {/* Compact Sticky Apple Header (48px để 375px không phải cuộn) */}
      <header className="sticky top-0 z-40 h-12 border-b border-black/10 bg-[#FBFBFD]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1040px] items-center justify-between gap-2 px-3 md:px-8">
          <Link
            href={`/flashcard-demo/deck/${deck.id}`}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 text-sm font-semibold text-[#0071E3] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Thoát</span>
          </Link>

          <p className="truncate text-sm font-bold text-[#1D1D1F]">
            Ghép cặp · {deck.title}
          </p>

          <button
            type="button"
            disabled={readyWords.length < MIN_PAIRS}
            onClick={() => startRound(readyWords, bestTimeMs)}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3] disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Ván mới</span>
          </button>
        </div>
      </header>

      {/* Compact Metrics Strip (44px) */}
      <section className="border-b border-black/10 bg-[#F5F5F7]">
        <div className="mx-auto flex max-w-[1040px] items-center justify-between gap-2 px-3 py-2 text-xs md:px-8">
          <div className="flex items-center gap-3 md:gap-5">
            <span className="inline-flex items-center gap-1 font-bold text-[#1D1D1F]">
              <Clock className="h-3.5 w-3.5 text-[#0071E3]" />
              <span className="tabular-nums">
                {formatClockMmSs(elapsedMs + mistakes * PENALTY_MS_PER_MISTAKE)}
              </span>
              {mismatchPair && (
                <span className="ml-1 bg-[#D9531E] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  +1 giây
                </span>
              )}
            </span>

            <span className="font-semibold text-[#1D1D1F]">
              Đã ghép:{' '}
              <strong className="text-[#0071E3]">
                {matchedWordIds.length}/{pairTotal}
              </strong>
            </span>

            <span className="font-semibold text-[#515154]">
              Sai:{' '}
              <strong
                className={mistakes > 0 ? 'text-[#D9531E]' : 'text-[#1D1D1F]'}
              >
                {mistakes}
              </strong>
            </span>
          </div>

          {bestTimeMs !== null && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#168052]">
              <Award className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Kỷ lục:</span>
              <span className="tabular-nums">{formatDurationVi(bestTimeMs)}</span>
            </span>
          )}
        </div>
      </section>

      {/* Main Stage */}
      <main className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col px-3 py-3 md:px-8 md:py-6">
        {readyWords.length < MIN_PAIRS ? (
          /* Dưới 3 thẻ đủ hai mặt -> báo rõ */
          <div className="my-auto border border-black/10 bg-[#F5F5F7] p-8 text-center">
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
          /* Cuối ván: thời gian, số lần sai, thành tích tốt nhất, chơi lại */
          <section
            aria-label="Kết quả ván ghép cặp"
            className="my-auto border border-black/10 bg-[#F5F5F7] p-6 md:p-10"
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
                  {formatDurationVi(
                    elapsedMs + mistakes * PENALTY_MS_PER_MISTAKE,
                  )}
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
        ) : (
          /* Bàn ghép cặp: 2 cột × 6 hàng gọn vừa 375×812 không cần cuộn; 4 cột × 3 hàng trên 1440px */
          <div className="flex flex-1 flex-col">
            {/* Fixed-height status line so board never shifts */}
            <div
              role="status"
              aria-live="polite"
              className={`mb-2.5 flex min-h-[24px] items-center gap-1.5 text-xs font-medium ${
                mismatchPair
                  ? 'text-[#D9531E]'
                  : justMatchedWordId
                    ? 'text-[#168052]'
                    : 'text-[#515154]'
              }`}
            >
              {mismatchPair && (
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              )}
              {justMatchedWordId && <Check className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{feedbackMsg}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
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
                      className="h-[88px] border border-dashed border-black/8 bg-[#F5F5F7]/40 md:h-[136px]"
                    />
                  );
                }

                let stateClasses =
                  tile.side === 'en'
                    ? 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#0071E3]'
                    : 'border-black/15 bg-[#F5F5F7] text-[#1D1D1F] hover:border-[#0071E3]';

                if (isSelected) {
                  stateClasses =
                    'border-2 border-[#0071E3] bg-[#EDF5FF] text-[#005BB5]';
                }
                if (isJustMatched) {
                  stateClasses =
                    'border-2 border-[#168052] bg-[#EBF7F1] text-[#0F5D3B]';
                }
                if (isMismatched) {
                  stateClasses =
                    'border-2 border-[#D9531E] bg-[#FDF1EB] text-[#A63608]';
                }

                return (
                  <button
                    key={tile.tileId}
                    type="button"
                    onClick={() => handleSelectTile(tile)}
                    aria-pressed={isSelected}
                    className={`flex h-[88px] flex-col items-center justify-center border px-2.5 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] md:h-[136px] md:px-4 ${stateClasses}`}
                  >
                    <span className="mb-1 text-[10px] font-bold uppercase tracking-[0.06em] opacity-60">
                      {tile.side === 'en' ? 'Tiếng Anh' : 'Nghĩa Việt'}
                    </span>
                    <span
                      className={`line-clamp-2 leading-snug ${
                        tile.side === 'en'
                          ? 'text-[15px] font-bold md:text-lg'
                          : 'text-[13px] font-medium md:text-base'
                      }`}
                    >
                      {tile.text}
                    </span>
                    {tile.side === 'en' && tile.ipa && (
                      <span
                        className="mt-0.5 hidden text-xs text-[#0071E3] sm:inline"
                        style={{
                          fontFamily:
                            "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                        }}
                      >
                        {tile.ipa}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
