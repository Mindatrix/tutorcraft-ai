'use client';

// Cờ vua: màn thử trên trang thử của bộ kit (PR 3a → 3b). Sảnh: chọn 1 trong 4 nhân vật của kit (máy
// lấy nhân vật kế tiếp, Q7), chọn mức máy 1..5, tắt/bật tiếng (khoá tc:muted), vào ván (ChessMatch:
// câu hỏi mỗi lượt, cảnh sân đình, nhạc, hiệu ứng). Chưa có máy chủ, chưa có cờ bật.
// Máy đi sau một độ trễ CỐ ĐỊNH (BOT_DELAY_MS), không ngẫu nhiên. Kèm "tấm xem quân" để Đạt duyệt hình.

import { useState, useSyncExternalStore } from 'react';
import { initAudio, setSfxEnabled } from '../../../client/audio';
import type { ChessBotLevel } from '../../../engine/chessBot';
import { HeroPortrait } from '../kit/fight/heroes';
import { HERO_IDS, heroById, type HeroId } from '../kit/fight/heroes/heroData';
import { CHESS_CSS } from './ChessEffects';
import ChessMatch from './ChessMatch';
import { CHESS_PIECE_CODES, ChessPieceSvg } from './ChessPieces';
import ChessScene from './ChessScene';
import { CHESS_COLORS, pieceNameVi } from './chessBoardLogic';
import { matchConfig, type MatchConfig } from './chessMatchState';
import { CHESS_GAME_MINUTES, CHESS_MOVE_SECONDS, CHESS_QUESTION_SECONDS } from './chessPlay';
import { readChessMuted } from './chessSound';

/** Máy nghĩ bao lâu trước khi đi (ms), cố định. */
export const BOT_DELAY_MS = 450;
const LEVELS: ChessBotLevel[] = [1, 2, 3, 4, 5];

function subscribeResize(cb: () => void) {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
}

/** Máy lấy nhân vật kế tiếp nhân vật của em (luôn khác). */
export function botHeroFor(id: HeroId): HeroId {
  return HERO_IDS[(HERO_IDS.indexOf(id) + 1) % HERO_IDS.length];
}

const RULES = [
  `Mỗi lượt trả lời một câu (${CHESS_QUESTION_SECONDS} giây). Đúng thì được đi một nước.`,
  'Sai hoặc hết giờ thì mất lượt, không mất quân.',
  'Đang bị chiếu mà mất lượt: đối phương trả lời đúng là được bắt Vua và thắng.',
  `Mỗi nước nghĩ tối đa ${CHESS_MOVE_SECONDS} giây; cả ván ${CHESS_GAME_MINUTES} phút.`,
  'Hết giờ cả ván: bên nhiều điểm quân hơn thắng (Tốt 1, Tượng 2, Mã 3, Xe 4, Hậu 5).',
];

export default function ChessBoardDemo({ onExit }: { onExit: () => void }) {
  const width = useSyncExternalStore(subscribeResize, () => window.innerWidth, () => 360);
  const [heroId, setHeroId] = useState<HeroId>(HERO_IDS[0]);
  const [level, setLevel] = useState<ChessBotLevel>(2);
  const [muted, setMuted] = useState(() => readChessMuted((k) => window.localStorage.getItem(k)));
  const [match, setMatch] = useState<{ cfg: MatchConfig; startAt: number; key: number } | null>(null);
  const [gallery, setGallery] = useState(false);
  const [games, setGames] = useState(0);

  const start = () => {
    initAudio();
    const no = games + 1;
    setGames(no);
    setMatch({ cfg: matchConfig(level, `thu-co-vua-${no}`, BOT_DELAY_MS), startAt: performance.now(), key: no });
  };

  const toggleMute = () => {
    initAudio();
    setSfxEnabled(muted);
    setMuted(!muted);
  };

  if (match) {
    return (
      <ChessMatch
        key={match.key}
        cfg={match.cfg}
        startAt={match.startAt}
        width={width}
        heroId={heroId}
        botHeroId={botHeroFor(heroId)}
        muted={muted}
        onToggleMute={() => setMuted((v) => !v)}
        onAgain={start}
        onExit={() => setMatch(null)}
      />
    );
  }

  return (
    <div className="cv-root relative min-h-dvh overflow-x-hidden pb-8 text-white" data-chess-demo>
      <style>{CHESS_CSS}</style>
      <ChessScene />
      <div className="relative z-10 mx-auto max-w-xl px-2">
        <header className="flex items-center justify-between gap-2 py-2">
          <h1 className="rounded-xl bg-slate-950/85 px-2 py-1 text-lg font-black">Cờ vua · chơi thử</h1>
          <button
            type="button"
            onClick={onExit}
            className="min-h-11 rounded-2xl bg-slate-950/85 px-4 text-base font-bold text-white outline-none ring-2 ring-white/15 focus-visible:ring-white"
            data-chess-exit
          >
            Thoát
          </button>
        </header>

        <section className="space-y-3 rounded-3xl bg-slate-950/85 p-3 ring-1 ring-white/10">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-100">
            {RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>

          <div>
            <p className="mb-1 text-sm font-bold text-slate-200">Chọn nhân vật</p>
            <div className="grid grid-cols-4 gap-2" role="group" aria-label="Chọn nhân vật">
              {HERO_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setHeroId(id)}
                  aria-pressed={heroId === id}
                  className={`flex min-h-11 flex-col items-center rounded-2xl p-1 text-xs font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-sky-300 ${heroId === id ? 'bg-slate-700 ring-2 ring-amber-300' : 'bg-slate-800'}`}
                  data-chess-hero={id}
                >
                  <HeroPortrait id={id} size={56} />
                  <span className="mt-1 text-center">{heroById(id)!.name}</span>
                </button>
              ))}
            </div>
            <p className="mt-1 text-sm text-slate-300">Máy chơi với nhân vật {heroById(botHeroFor(heroId))!.name}.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-slate-200">Mức máy:</span>
            <div className="flex gap-1" role="group" aria-label="Mức máy">
              {LEVELS.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLevel(l)}
                  aria-pressed={level === l}
                  className={`min-h-11 min-w-11 rounded-xl px-2 text-base font-black outline-none focus-visible:ring-4 focus-visible:ring-sky-300 ${level === l ? 'bg-amber-300 text-slate-950' : 'bg-slate-800 text-white'}`}
                  data-chess-level={l}
                >
                  {l}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={muted}
              className="min-h-11 rounded-xl bg-slate-800 px-3 text-base font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-sky-300"
              data-chess-mute
            >
              {muted ? 'Bật tiếng' : 'Tắt tiếng'}
            </button>
          </div>

          <button
            type="button"
            onClick={start}
            className="min-h-12 w-full rounded-2xl bg-lime-300 px-3 text-lg font-black text-slate-950 outline-none focus-visible:ring-4 focus-visible:ring-white"
            data-chess-start
          >
            Vào ván
          </button>
          <button
            type="button"
            onClick={() => setGallery(!gallery)}
            aria-expanded={gallery}
            className="min-h-11 w-full rounded-2xl bg-slate-800 px-3 text-base font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-sky-300"
            data-chess-gallery-toggle
          >
            {gallery ? 'Ẩn tấm xem quân' : 'Xem tấm quân cờ'}
          </button>
        </section>

        {gallery ? (
          <section className="mt-3 rounded-3xl bg-slate-950/85 p-3" aria-label="Tấm xem quân" data-chess-gallery>
            <h2 className="mb-2 text-base font-black">Tấm xem quân</h2>
            <p className="mb-3 text-sm text-slate-300">Hình lớn để duyệt nét vẽ; hàng dưới là cỡ thật 44 px trên ô sáng và ô tối.</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {CHESS_PIECE_CODES.map((p, i) => (
                <figure key={p} className="flex flex-col items-center rounded-xl p-2" style={{ background: i % 2 ? CHESS_COLORS.dark : CHESS_COLORS.light }}>
                  <ChessPieceSvg piece={p} size={88} title={pieceNameVi(p)} />
                  <figcaption className="mt-1 rounded bg-slate-950/80 px-1 text-xs font-bold text-white">{pieceNameVi(p)}</figcaption>
                </figure>
              ))}
            </div>
            {[CHESS_COLORS.light, CHESS_COLORS.dark].map((bg) => (
              <div key={bg} className="mt-3 flex flex-wrap">
                {CHESS_PIECE_CODES.map((p) => (
                  <span key={p} className="flex items-center justify-center" style={{ width: 44, height: 44, background: bg }}>
                    <ChessPieceSvg piece={p} size={40} />
                  </span>
                ))}
              </div>
            ))}
          </section>
        ) : null}
      </div>
    </div>
  );
}
