import type { ReactNode } from 'react';
import Link from 'next/link';
import JoinForm from '../JoinForm';
import { tcButtonClasses } from '../ui/TcButton';
import { tcCardClasses } from '../ui/TcCard';
import { isGameOn } from '../../config/gameFlags';
import type { GameMode } from '../../engine';
import FishingCardArt from '../games/fishing/FishingCardArt';
import TugCardArt from '../games/tug/TugCardArt';
import KayakCardArt from '../games/kayak/KayakCardArt';
import BossCardArt from '../games/raid/BossCardArt';
import ArenaCardArt from '../games/arena/ArenaCardArt';
import BanhMiCardArt from '../games/banhmi/BanhMiCardArt';
import FieldClaimCardArt from '../games/chiemo/FieldClaimCardArt';
import BanhMiTryCard from '../games/banhmi/BanhMiTryCard';
import FieldClaimTryCard from '../games/chiemo/FieldClaimTryCard';
import CoVuaTryCard from '../games/chess/CoVuaTryCard';
import { HOME_LEAD, HOME_STEPS, HOME_STUDENT, HOME_TITLE, HOME_TUTOR, homeGames, homeTools } from './homeData';

// Trang bìa (23/12/2026): the first page anyone sees. On the theme tokens like the other pages (light
// or dark with the switch): one message, one straw button per block, the match-code box joined to
// its button, wide calm spacing. Only the games' own drawings keep their colours (data-game-scene).

const SECTION = 'mx-auto w-full max-w-5xl px-4';
const KICKER = 'text-xs font-bold uppercase tracking-[0.18em] text-tc-ash';
const H2 = 'mt-2 text-3xl font-semibold leading-tight text-tc-ink sm:text-4xl';
/** The hero title in Be Vietnam Pro 600 (the h1 rule in globals.css would set the display font). */
const BODY_FONT = { fontFamily: 'var(--font-tc-body)' } as const;

/** The game's own drawing, where it has one (Leo núi and Cờ vua have none yet: their icon instead). */
const GAME_ART: Partial<Record<GameMode, () => ReactNode>> = {
  kayak_rush: () => <KayakCardArt wide />,
  river_fishing: () => <FishingCardArt wide />,
  tug_of_war: () => <TugCardArt wide />,
  boss_raid: () => <BossCardArt />,
  word_arena: () => <ArenaCardArt />,
  banh_mi_shop: () => <BanhMiCardArt />,
  field_claim: () => <FieldClaimCardArt />,
};

/** One thin sea line under the hero. */
export function SeaLine() {
  return (
    <svg aria-hidden="true" focusable="false" data-sea-line viewBox="0 0 480 16" preserveAspectRatio="none" className="block h-4 w-full">
      <path
        d="M0 8 C 30 1, 50 1, 80 8 S 130 15, 160 8 S 210 1, 240 8 S 290 15, 320 8 S 370 1, 400 8 S 450 15, 480 8"
        fill="none"
        stroke="var(--tc-sea-line)"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function HomeHero() {
  return (
    <section aria-labelledby="home-title" className="bg-tc-sea-surface" data-home-hero>
      <div className={`${SECTION} grid gap-10 py-16 sm:py-24 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:items-center`}>
        <div className="min-w-0 space-y-6">
          <h1 id="home-title" style={BODY_FONT} className="text-[40px] font-semibold leading-[1.15] tracking-tight text-tc-ink break-words sm:text-5xl lg:text-[56px]">
            {HOME_TITLE}
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-tc-ink">{HOME_LEAD}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={HOME_TUTOR.href} className={tcButtonClasses({ size: 'student' })} data-home-cta="tutor">
              {HOME_TUTOR.label}
            </Link>
            <Link href={HOME_STUDENT.href} className={tcButtonClasses({ variant: 'secondary', size: 'student', className: 'bg-tc-card' })} data-home-cta="student">
              {HOME_STUDENT.label}
            </Link>
          </div>
        </div>
        <div className={tcCardClasses('default', 'space-y-3')} data-home-join>
          <h2 className="text-xl font-semibold text-tc-ink">Nhập mã trận</h2>
          <p className="text-base text-tc-ash">Mã gồm 6 ký tự, gia sư gửi cho em.</p>
          <JoinForm themed attached secondary />
        </div>
      </div>
      <SeaLine />
    </section>
  );
}

export function HomeGames() {
  const games = homeGames();
  return (
    <section aria-labelledby="home-games" className={`${SECTION} py-16 sm:py-24`}>
      <p className={KICKER}>{games.length} trò chơi</p>
      <h2 id="home-games" className={H2}>
        Chơi gì?
      </h2>
      <p className="mt-3 max-w-2xl text-base text-tc-ash">Chơi ngay trên trình duyệt, không cần cài đặt. Gia sư chọn game khi soạn bài.</p>
      <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Các trò chơi">
        {games.map((g) => {
          const art = GAME_ART[g.game];
          return (
            <li
              key={g.id}
              data-home-game={g.id}
              data-soon={g.on ? undefined : 'true'}
              className={`min-w-0 overflow-hidden rounded-tc-card border bg-tc-card ${g.on ? 'border-tc-line' : 'border-dashed border-tc-line-strong'}`}
            >
              <div data-game-scene className={`relative aspect-[4/3] overflow-hidden ${art ? '' : 'grid place-items-center bg-tc-paper'} ${g.on ? '' : 'opacity-60'}`} aria-hidden="true">
                {art ? art() : <span className="text-6xl leading-none">{g.icon}</span>}
              </div>
              <div className="space-y-1 p-4">
                <h3 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-tc-ink">
                  <span aria-hidden="true">{g.icon}</span>
                  {g.name}
                  {!g.on && <span className="rounded-tc-chip border border-tc-line-strong px-2 py-0.5 text-sm font-semibold text-tc-ink">Sắp có</span>}
                </h3>
                <p className="text-base text-tc-ash">{g.blurb}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {/* Đạt's way to try a game still switched off (?thu-banh-mi=1, ?thu-chiem-o=1, ?thu-co-vua=1):
          each card shows only with its URL switch, never to anyone else. */}
      <div data-game-scene className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 empty:hidden">
        {!isGameOn('banh_mi_shop') && <BanhMiTryCard tone="var(--tc-straw)" />}
        {!isGameOn('field_claim') && <FieldClaimTryCard tone="var(--tc-straw)" />}
        {!isGameOn('chess') && <CoVuaTryCard tone="var(--tc-straw)" />}
      </div>
    </section>
  );
}

export function HomeSteps() {
  return (
    <section aria-labelledby="home-steps" className="border-y border-tc-line bg-tc-card">
      <div className={`${SECTION} py-16 sm:py-24`}>
        <p className={KICKER}>Cho gia sư</p>
        <h2 id="home-steps" className={H2}>
          Ba bước cho một buổi học
        </h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {HOME_STEPS.map((s) => (
            <li key={s.n} className="min-w-0 space-y-2 border-t border-tc-line-strong pt-4">
              <p className="font-mono text-base font-semibold text-tc-sea-text">{s.n}</p>
              <h3 className="text-xl font-semibold text-tc-ink">{s.title}</h3>
              <p className="text-base leading-relaxed text-tc-ash">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function HomeTools() {
  return (
    <section aria-labelledby="home-tools" className={`${SECTION} py-16 sm:py-24`}>
      <p className={KICKER}>Không cần tài khoản</p>
      <h2 id="home-tools" className={H2}>
        Công cụ miễn phí
      </h2>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {homeTools().map((t) => (
          <li key={t.id} className="min-w-0">
            <Link
              href={t.href}
              data-home-tool={t.id}
              className="flex h-full min-h-11 flex-col gap-1 rounded-tc-card border border-tc-line bg-tc-card p-5 text-tc-ink hover:border-tc-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:-translate-y-0.5"
            >
              <span className="text-lg font-semibold">{t.title}</span>
              <span className="text-base text-tc-ash">{t.blurb}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HomeClosing() {
  return (
    <section aria-labelledby="home-closing" className="border-t border-tc-line bg-tc-sea-surface">
      <div className={`${SECTION} flex flex-col items-start gap-6 py-16 sm:py-20 md:flex-row md:items-center md:justify-between`}>
        <h2 id="home-closing" className="text-2xl font-semibold leading-tight text-tc-ink sm:text-3xl">
          Bài học tiếp theo, thử soạn thành trò chơi?
        </h2>
        <Link href={HOME_TUTOR.href} className={tcButtonClasses({ size: 'student' })} data-home-cta="tutor-end">
          {HOME_TUTOR.label}
        </Link>
      </div>
    </section>
  );
}
