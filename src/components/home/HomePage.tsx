import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { tcButtonClasses } from '../ui/TcButton';
import { isGameOn } from '../../config/gameFlags';
import type { GameMode } from '../../engine';
import TugCardArt from '../games/tug/TugCardArt';
import ArenaCardArt from '../games/arena/ArenaCardArt';
import BanhMiCardArt from '../games/banhmi/BanhMiCardArt';
import FieldClaimCardArt from '../games/chiemo/FieldClaimCardArt';
import BanhMiTryCard from '../games/banhmi/BanhMiTryCard';
import FieldClaimTryCard from '../games/chiemo/FieldClaimTryCard';
import CoVuaTryCard from '../games/chess/CoVuaTryCard';
import HomeHeroVideo from './HomeHeroVideo';
import HomeMagneticLink from './HomeMagneticLink';
import HomeGamesStage from './HomeGamesStage';
import HomeFaqList from './HomeFaqList';
import { ChessArt, ClimbArt } from './HomeArt';
import {
  HOME_DISPLAY_FONT,
  HOME_GAMES_ANCHOR,
  HOME_GAME_IMAGES,
  HOME_HERO_POSTER,
  HOME_LEAD,
  HOME_PLAY_HREF,
  HOME_START_CTA,
  HOME_START_STEPS,
  HOME_START_TITLE,
  HOME_STEPS,
  HOME_STUDENT,
  HOME_TITLE,
  HOME_TOOLS_LEAD,
  HOME_TOOLS_TITLE,
  HOME_TUTOR,
  homeFaq,
  homeGames,
  homeTools,
  type HomeGame,
} from './homeData';

// Trang bìa v2 (23/12/2026), Đạt's design (My Design: HomeClientPage, LivingCinemaHeroBackdrop,
// MagneticFramelessCta, SculptedGamePortal). A full-screen hero on the living picture (the title and
// two buttons only, no boxes), then full-width bands taking turns between tc-paper and
// tc-air, one big title each, joined by a light wave. Colours, lines and buttons stay on the tc-*
// tokens (light or dark with the switch) so the whole site matches.
// Hướng 1 (22/12/2026, DESIGN.md; the page has data-tc-h1 and data-tc-zone="tutor"): the main buttons
// take the tutor green (tc-accent, a 3px bottom edge), the other buttons are outlines; only what can be
// pressed is framed; the steps are a hairline timeline; game scenes are 16:9; badges are pills.

const WRAP = 'mx-auto w-full max-w-6xl px-4 sm:px-6';
const BAND = 'py-16 sm:py-24';
const TITLE = 'text-balance text-[34px] font-bold leading-[1.12] tracking-tight text-tc-ink sm:text-5xl';
const LEAD = 'mx-auto mt-4 max-w-2xl text-pretty text-lg leading-relaxed text-tc-ash';
/** Pill buttons (Đạt's design): the tc-* button, fully round. */
const PILL = 'rounded-full!';

/** A picture drawn wider than its box and pinned left: the tool's mark in its corner stays out. */
function Overscan({ kind, children }: { kind: 'hero' | 'game'; children: ReactNode }) {
  return <div className={`absolute inset-y-0 left-0 ${kind === 'hero' ? 'w-[112%]' : 'w-[118%]'}`}>{children}</div>;
}

export function HomeHero() {
  return (
    // data-theme="dark" on the hero: its tc-* tokens are the dark ones in both themes (white words,
    // dark outline button), as the hero is always the night sea. The page's theme starts below it.
    <section aria-labelledby="home-title" data-theme="dark" className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-tc-paper" data-home-hero>
      <div className="absolute inset-0 -z-20" data-home-hero-media>
        {/* The poster shows at once (no black flash) and stays if the video cannot play. */}
        <Overscan kind="hero">
          <Image src={HOME_HERO_POSTER.src} alt={HOME_HERO_POSTER.alt} fill priority sizes="112vw" className="object-cover object-left" />
          <HomeHeroVideo />
        </Overscan>
      </div>
      {/* The one scrim of the site: flat, the dark page colour at 64 % (HOME_HERO_SCRIM), enough for
          light words on the brightest frame (≈ 5.15 : 1), light enough to keep the sea clear. */}
      <div aria-hidden="true" data-home-scrim className="absolute inset-0 -z-10 bg-tc-paper/64" />

      <div className={`${WRAP} flex flex-1 flex-col items-center pt-28 text-center sm:pt-32 lg:pt-36`}>
        <h1 id="home-title" style={HOME_DISPLAY_FONT} className="max-w-4xl text-balance break-words text-[40px] font-bold leading-[1.15] tracking-tight text-tc-ink sm:text-6xl lg:text-[64px]">
          {HOME_TITLE}
        </h1>
        <p className="mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-tc-ink sm:text-xl">{HOME_LEAD}</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <HomeMagneticLink href={HOME_TUTOR.href} className={tcButtonClasses({ size: 'student', className: `${PILL} px-7 text-lg` })} data-home-cta="tutor">
            {HOME_TUTOR.label}
          </HomeMagneticLink>
          <HomeMagneticLink href={HOME_STUDENT.href} className={tcButtonClasses({ variant: 'secondary', size: 'student', className: `${PILL} px-7 text-lg` })} data-home-cta="student">
            {HOME_STUDENT.label}
          </HomeMagneticLink>
        </div>
      </div>

      {/* A thin line down to the games (My Design's scroll thread), still with "reduce motion". */}
      <div className="flex justify-center pb-6 pt-10">
        <a href={`#${HOME_GAMES_ANCHOR}`} aria-label="Cuộn xuống xem trò chơi" className="flex min-h-12 min-w-12 items-end justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus" data-home-scroll-thread>
          <span className="relative block h-11 w-px overflow-hidden bg-tc-sea-line">
            <span className="block h-5 w-full bg-tc-sea-text motion-safe:animate-[home-thread_1800ms_ease-in-out_infinite]" />
          </span>
        </a>
      </div>
    </section>
  );
}

/**
 * The light wave between two bands (Hướng 1): a 2 KB SVG, the next band's colour over the one above.
 * Flat fills only (no gradient, no shade); hidden from screen readers.
 */
const WAVE_GROUND = { paper: 'bg-tc-paper', air: 'bg-tc-air' } as const;
const WAVE_FILL = { paper: 'text-tc-paper', air: 'text-tc-air' } as const;
export function HomeWave({ from, to }: { from: keyof typeof WAVE_GROUND; to: keyof typeof WAVE_FILL }) {
  return (
    <div aria-hidden="true" data-home-wave className={WAVE_GROUND[from]}>
      <svg viewBox="0 0 1440 48" preserveAspectRatio="none" className={`block h-6 w-full sm:h-10 ${WAVE_FILL[to]}`} focusable="false">
        <path fill="currentColor" d="M0 30c120-16 240-24 360-18s240 26 360 26 240-20 360-26 240 2 360 14v22H0z" />
      </svg>
    </div>
  );
}

/** The games' own drawings, for those with no painted picture. */
const GAME_ART: Partial<Record<GameMode, () => ReactNode>> = {
  tug_of_war: () => <TugCardArt wide />,
  word_arena: () => <ArenaCardArt />,
  banh_mi_shop: () => <BanhMiCardArt />,
  field_claim: () => <FieldClaimCardArt />,
  mountain_climb: () => <ClimbArt />,
  chess: () => <ChessArt />,
};

/** My Design's three portal outlines, in turn: an arch, a cut-corner tile, a tile with an offset frame. */
const PORTAL = [
  'rounded-t-[999px] rounded-b-tc-card',
  '[clip-path:polygon(24px_0,100%_0,100%_calc(100%-24px),calc(100%-24px)_100%,0_100%,0_24px)]',
  'rounded-tc-card',
] as const;

function GamePicture({ game }: { game: GameMode }) {
  const img = HOME_GAME_IMAGES[game];
  if (img) {
    return (
      <Overscan kind="game">
        <Image src={img.src} alt={img.alt} fill sizes="(min-width: 768px) 400px, 118vw" className="object-cover object-left" />
      </Overscan>
    );
  }
  const art = GAME_ART[game];
  return <div className="absolute inset-0">{art ? art() : null}</div>;
}

function GameCard({ g, i }: { g: HomeGame; i: number }) {
  const shape = PORTAL[i % 3];
  const body = (
    <>
      <div className="relative">
        {i % 3 === 2 && <span aria-hidden="true" className="pointer-events-none absolute inset-0 translate-x-2 translate-y-2 rounded-tc-card border border-tc-sea-line" />}
        {/* The stage: 16:9 (Hướng 1). */}
        <div data-game-scene className={`relative aspect-video overflow-hidden bg-tc-air ${shape} ${g.on ? '' : 'opacity-60'}`}>
          <GamePicture game={g.game} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 px-1 pb-1 pt-4">
        <h3 style={HOME_DISPLAY_FONT} className="flex flex-wrap items-center gap-2 text-2xl font-bold text-tc-ink">
          {g.name}
          {!g.on && <span className="rounded-full bg-tc-card px-3 py-0.5 font-tc-body text-base font-semibold text-tc-ink">Sắp có</span>}
        </h3>
        <p className="line-clamp-3 text-base leading-relaxed text-tc-ash">{g.blurb}</p>
      </div>
    </>
  );
  return g.on ? (
    <Link
      href={HOME_PLAY_HREF}
      aria-label={`${g.name}: chơi thử ở Góc học sinh`}
      className="flex w-full flex-col rounded-tc-card border border-tc-line-strong bg-tc-card p-4 text-tc-ink hover:bg-tc-air focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
    >
      {body}
    </Link>
  ) : (
    // Not a link: no frame, on the air colour (only what can be pressed is framed).
    <div data-home-game-off className="flex w-full flex-col rounded-tc-card bg-tc-air p-4">{body}</div>
  );
}

export function HomeGames() {
  const games = homeGames();
  const open = games.filter((g) => g.on).length;
  const heading = (
    <div className="text-center">
      <h2 id="home-games" style={HOME_DISPLAY_FONT} className={TITLE}>
        Trò chơi
      </h2>
      <p className={LEAD}>
        {games.length} trò chơi, {open} chơi được ngay trên trình duyệt. Gia sư chọn trò chơi khi soạn bài.
      </p>
    </div>
  );
  return (
    <>
      <HomeGamesStage id={HOME_GAMES_ANCHOR} labelledBy="home-games" heading={heading} cards={games.map((g, i) => ({ id: g.id, on: g.on, node: <GameCard g={g} i={i} /> }))} />
      {/* Đạt's way to try a game still switched off (?thu-banh-mi=1, ?thu-chiem-o=1, ?thu-co-vua=1):
          each card shows only with its URL switch, never to anyone else. */}
      <div data-game-scene className={`${WRAP} grid gap-3 bg-tc-paper sm:grid-cols-2 xl:grid-cols-3 empty:hidden`}>
        {!isGameOn('banh_mi_shop') && <BanhMiTryCard tone="var(--tc-straw)" />}
        {!isGameOn('field_claim') && <FieldClaimTryCard tone="var(--tc-straw)" />}
        {!isGameOn('chess') && <CoVuaTryCard tone="var(--tc-straw)" />}
      </div>
    </>
  );
}

function NumberedSteps({ steps }: { steps: readonly { n: string; title: string; text: string }[] }) {
  return (
    // A timeline on a hairline, not boxes (they cannot be pressed); the number is a pill badge.
    <ol className="mt-12 grid gap-8 md:grid-cols-3 md:gap-6">
      {steps.map((s) => (
        <li key={s.n} className="flex min-w-0 flex-col gap-2 border-t border-tc-sea-line pt-5">
          <p className="w-fit rounded-full bg-tc-card px-3 py-0.5 text-base font-semibold tabular-nums text-tc-sea-text">{s.n}</p>
          <h3 className="text-xl font-semibold text-tc-ink">{s.title}</h3>
          <p className="text-base leading-relaxed text-tc-ash">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

export function HomeSteps() {
  return (
    <section aria-labelledby="home-steps" className={`bg-tc-air ${BAND}`} data-home-band="steps">
      <div className={WRAP}>
        <div className="text-center">
          <h2 id="home-steps" style={HOME_DISPLAY_FONT} className={TITLE}>
            Cho gia sư
          </h2>
          <p className={LEAD}>Ba bước cho một buổi học, từ bài trên lớp đến bài luyện ở nhà.</p>
        </div>
        <NumberedSteps steps={HOME_STEPS} />
      </div>
    </section>
  );
}

export function HomeTools() {
  return (
    <section aria-labelledby="home-tools" className={`bg-tc-paper ${BAND}`} data-home-band="tools">
      <div className={WRAP}>
        <div className="text-center">
          <h2 id="home-tools" style={HOME_DISPLAY_FONT} className={TITLE}>
            {HOME_TOOLS_TITLE}
          </h2>
          <p className={LEAD}>{HOME_TOOLS_LEAD}</p>
        </div>
        {/* Six cards: two even rows of three on a computer, two columns of three on a tablet, one on a phone. */}
        <ul className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-home-tools>
          {homeTools().map((t) => (
            <li key={t.id} className="flex min-w-0">
              <Link
                href={t.href}
                data-home-tool={t.id}
                className="flex w-full min-h-11 flex-col gap-1 rounded-tc-card border border-tc-line-strong bg-tc-card p-6 text-tc-ink hover:bg-tc-air focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:-translate-y-0.5"
              >
                <span className="text-xl font-semibold">{t.title}</span>
                <span className="text-base text-tc-ash">{t.blurb}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function HomeStart() {
  return (
    <section aria-labelledby="home-start" className={`bg-tc-air ${BAND}`} data-home-band="start">
      <div className={WRAP}>
        <div className="text-center">
          <h2 id="home-start" style={HOME_DISPLAY_FONT} className={TITLE}>
            {HOME_START_TITLE}
          </h2>
          <p className={LEAD}>Ba bước là có buổi học đầu tiên.</p>
        </div>
        <NumberedSteps steps={HOME_START_STEPS} />
        <div className="mt-10 flex justify-center">
          <Link href={HOME_START_CTA.href} className={tcButtonClasses({ size: 'student', className: `${PILL} px-7 text-lg` })} data-home-cta="signup">
            {HOME_START_CTA.label}
          </Link>
        </div>
      </div>
    </section>
  );
}

export function HomeFaq() {
  return (
    <section aria-labelledby="home-faq" className={`bg-tc-paper ${BAND}`} data-home-band="faq">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        <h2 id="home-faq" style={HOME_DISPLAY_FONT} className={`${TITLE} text-center`}>
          Câu hỏi thường gặp
        </h2>
        <div className="mt-10">
          <HomeFaqList items={homeFaq()} />
        </div>
      </div>
    </section>
  );
}
