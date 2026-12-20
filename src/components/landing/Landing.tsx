import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { GAME_MODES, LEVELS, LEVEL_IDS, type GameMode } from '../../engine';
import { BEVEL_CLIP } from '../modes/gfx';
import { QUESTION_TYPES, QUESTION_TYPE_IDS } from '../../engine/questionTypes';
import Tilt from '../Tilt';
import JoinForm from '../JoinForm';
import Scenery from '../scenery/Scenery';
import FishingCardArt from '../games/fishing/FishingCardArt';
import MountainScene from '../games/climb/MountainScene';
import { DEFAULT_CLIMBER } from '../games/climb/climbHero';
import TugCardArt from '../games/tug/TugCardArt';
import KayakCardArt from '../games/kayak/KayakCardArt';
import BossCardArt from '../games/raid/BossCardArt';
import ArenaCardArt from '../games/arena/ArenaCardArt';
import BanhMiCardArt from '../games/banhmi/BanhMiCardArt';
import BanhMiTryCard from '../games/banhmi/BanhMiTryCard';
import FieldClaimCardArt from '../games/chiemo/FieldClaimCardArt';
import FieldClaimTryCard from '../games/chiemo/FieldClaimTryCard';
import CoVuaTryCard from '../games/chess/CoVuaTryCard';
import { playChoicesOn, type PlayChoiceId } from '../../config/playChoices';
import { SLOGAN_LEAD } from '../../config/brand';
import { isGameOn } from '../../config/gameFlags';
import { STUDY_TOOLS, studyHref } from '../../config/studyTools';
import { CurvedSlogan, DoodleBook, DoodleStar, DoodleSwirl, DoodleSword, Wave } from './Shapes';

const INK = '#1b1448';
const CREAM = '#fff6e9';
const SKY = '#d7ecff';

const STEPS = [
  { n: '01', icon: '📝', t: 'Dán bài học', d: 'Gia sư nhập chủ đề, đoạn văn hoặc tải tài liệu lên.', bg: '#fcd34d' },
  { n: '02', icon: '✨', t: 'AI soạn câu hỏi', d: 'Theo mức độ khó bạn chọn, rồi chọn trò chơi: đua thuyền, câu cá, đấu Boss hoặc làm bài thường.', bg: '#fb7185' },
  { n: '03', icon: '🎟️', t: 'Chia sẻ mã lớp', d: 'Học viên nhập mã, vào trận trên điện thoại, không cần tài khoản.', bg: '#7dd3fc' },
];

const CARD_TONES = ['#fcd34d', '#fb7185', '#fdba74', '#c4b5fd', '#6ee7b7'];
const COUNT_WORDS = ['Không', 'Một', 'Hai', 'Ba', 'Bốn', 'Năm', 'Sáu'];
const STAIR_TONES = ['#a5f3fc', '#6ee7b7', '#bef264', '#fcd34d', '#fb923c', '#fb7185'];

export function Hero() {
  return (
    <header id="top" className="relative isolate overflow-hidden bg-[#0b0b2e] text-white">
      <div aria-hidden className="tc-aurora" />
      <div aria-hidden className="tc-grid" />
      <nav aria-label="Điều hướng chính" className="max-w-6xl mx-auto px-4 pt-6 flex items-center justify-between">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-display text-2xl font-extrabold">
          <DoodleSword className="h-9 w-6 text-amber-300" /> TutorCraft<span className="text-amber-300">AI</span>
        </Link>
        <div className="flex items-center gap-6 text-sm">
          <a href="#games" className="hidden md:inline-flex min-h-11 items-center hover:text-amber-300">Kiểu chơi</a>
          {WORLDS_ON.length > 0 && <a href="#worlds" className="hidden md:inline-flex min-h-11 items-center hover:text-amber-300">Trò chơi</a>}
          <a href="#how" className="hidden md:inline-flex min-h-11 items-center hover:text-amber-300">Cách dùng</a>
          <Link href="/tutor/create" className="tc-sticker !py-2 !px-4 !text-sm min-h-11 !shadow-[3px_3px_0_#1b1448]">Gia sư đăng nhập</Link>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-4 pt-12 pb-10 md:pt-16 grid grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-10 items-center">
        <div className="tc-reveal">
          <p className="flex items-center gap-2 text-sm uppercase tracking-[0.2em] text-indigo-200">
            <span aria-hidden className="inline-block h-2 w-2 bg-emerald-400" /> Game học tiếng Anh cho gia sư
          </p>
          <h1 className="mt-5 text-5xl md:text-7xl font-extrabold leading-[1.02]">
            Biến mỗi bài học thành <span className="tc-gold">một cuộc dạo chơi.</span>
          </h1>
          <DoodleSwirl className="mt-1 h-8 w-32 text-amber-300" />
          <p className="mt-4 text-slate-300 max-w-lg text-lg leading-relaxed">TutorCraft AI soạn câu hỏi từ chính bài của bạn, rồi biến thành đua thuyền, câu cá hay đấu Boss. Chơi cùng lớp, theo mức độ từ A1 cho bé 5 tuổi.</p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link href="/tutor/create" className="tc-sticker">🧑‍🏫 Gia sư — Mở Game Studio</Link>
            <Link href="/student" className="tc-sticker tc-sticker--ghost">Chơi thử trận demo →</Link>
          </div>
          <nav aria-label="Tự học" data-study-tools className="mt-6 flex flex-wrap items-center gap-2 text-sm">
            <span className="mr-1 font-bold text-indigo-200">Tự học:</span>
            {STUDY_TOOLS.map((t) => (
              <Link key={t.id} href={studyHref(t, 'home')} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-4 font-bold hover:border-amber-300 hover:text-amber-200">
                <span aria-hidden>{t.icon}</span>
                {t.short}
              </Link>
            ))}
          </nav>
        </div>

        <div className="tc-reveal flex flex-col items-center" style={{ animationDelay: '.15s' }}>
          <div className="relative w-[min(84vw,420px)] aspect-square">
            <svg aria-hidden viewBox="0 0 100 100" className="tc-spin-slow absolute inset-[-4%] h-[108%] w-[108%] text-amber-300/60"><circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" strokeWidth="0.6" strokeDasharray="1.5 3" /></svg>
            <div className="absolute left-0 top-[10%] w-[66%] aspect-square overflow-hidden rounded-full border-[3px] border-amber-300"><Scenery id="boat_race" className="h-full w-full" /></div>
            <div className="absolute right-0 top-0 w-[42%] aspect-square overflow-hidden rounded-full border-[3px] border-fuchsia-300"><Scenery id="homework" className="h-full w-full" /></div>
            <div className="absolute right-[4%] bottom-[2%] w-[40%] aspect-square overflow-hidden rounded-full border-[3px] border-rose-300"><Scenery id="in_class" className="h-full w-full" /></div>
            <DoodleStar className="absolute -left-2 top-0 h-10 w-10 text-amber-300" />
            <DoodleStar className="absolute right-[40%] bottom-[8%] h-6 w-6 text-sky-300" />
          </div>
          <section aria-label="Vào trận" className="tc-ticket relative -mt-10 w-full max-w-sm -rotate-2 px-7 py-5 shadow-[6px_6px_0_rgb(0_0_0/.35)]">
            <p className="text-sm font-extrabold tracking-[0.2em] text-rose-500">🎟 VÉ VÀO TRẬN</p>
            <h2 className="font-display text-2xl font-extrabold leading-tight">Nhập Mã Đấu trường</h2>
            <div className="my-3 border-t-2 border-dashed border-[#1b1448]/30" />
            <JoinForm light />
          </section>
        </div>
      </div>
      <div className="bg-[#0b0b2e]"><Wave fill={CREAM} /></div>
    </header>
  );
}

export function Formats() {
  const items = [...QUESTION_TYPE_IDS, ...QUESTION_TYPE_IDS, ...QUESTION_TYPE_IDS];
  return (
    <section aria-label="Các dạng bài" style={{ background: CREAM }} className="overflow-hidden py-8">
      <div className="tc-band -mx-6 border-y-2 bg-amber-300 py-3" style={{ borderColor: INK }}>
        <div className="tc-marquee whitespace-nowrap">
          {items.map((id, i) => (
            <span key={i} aria-hidden={i >= QUESTION_TYPE_IDS.length} className="mx-5 flex items-center gap-5 font-extrabold text-[#1b1448]">
              <span>{QUESTION_TYPES[id].icon} {QUESTION_TYPES[id].nameVi}</span><span aria-hidden>✦</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The art of each choice (Câu cá: the game's own lotus pond; Leo núi: its mountain; Kéo co: its field; Đua thuyền: its river). */
function ChoiceArt({ id }: { id: PlayChoiceId }) {
  const cls = 'absolute inset-0 h-full w-full transition-transform duration-700 group-hover:scale-110';
  if (id === 'fishing') return <div className={cls}><FishingCardArt safeTop={110} safeBottom={130} /></div>;
  if (id === 'tug') return <div className={cls}><TugCardArt safeTop={110} safeBottom={130} /></div>;
  if (id === 'kayak') return <div className={cls}><KayakCardArt safeTop={110} safeBottom={130} /></div>;
  if (id === 'climb') return <div className={cls}><MountainScene hero={DEFAULT_CLIMBER} steps={6} height={10} stations={[]} best={null} pose="climb" safeTop={60} safeBottom={120} /></div>;
  return <Scenery id={id === 'boss' ? 'in_class' : 'homework'} className={cls} />;
}

export function Games() {
  const choices = playChoicesOn();
  return (
    <section id="games" style={{ background: CREAM, color: INK }} className="relative overflow-hidden px-4 pt-14 pb-24">
      <DoodleStar className="absolute right-[8%] top-10 h-14 w-14 text-rose-400" />
      <DoodleBook className="absolute left-[3%] top-[34%] hidden lg:block h-14 w-16 text-indigo-300" />
      <div className="max-w-6xl mx-auto relative">
        <p className="text-sm tracking-widest text-slate-500">01 / 05</p>
        <h2 className="text-4xl md:text-6xl font-extrabold mt-1 leading-[1.05]">{COUNT_WORDS[choices.length] ?? choices.length} kiểu chơi,<br /><span className="text-orange-500">một</span> <span className="text-rose-500">bài học.</span></h2>
        <p className="mt-3 max-w-xl text-slate-600">Rê chuột để thẻ nghiêng theo. Gia sư chọn kiểu chơi ngay khi tạo trận.</p>
        <div className={`mt-12 grid grid-cols-1 sm:grid-cols-2 ${choices.length > 4 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-x-8 gap-y-14`}>
          {choices.map((c, i) => {
            return (
              <Tilt key={c.id} className={i % 2 ? 'lg:mt-14' : ''}>
                <article data-play-choice={c.id} className="group relative h-[400px] overflow-hidden rounded-t-[999px] border-[3px] bg-[#1b1448] shadow-[8px_8px_0_#1b1448] text-white" style={{ borderColor: INK }}>
                  <ChoiceArt id={c.id} />
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/10" />
                  <span className="absolute left-0 right-0 top-14 text-center text-5xl drop-shadow" aria-hidden>{c.icon}</span>
                  <span className="absolute right-3 top-1/2 text-sm font-bold text-white/80">0{i + 1}</span>
                  <div className="absolute inset-x-0 bottom-0 border-t-[3px] p-4 text-[#1b1448]" style={{ background: CARD_TONES[i % CARD_TONES.length], borderColor: INK }}>
                    <h3 className="font-extrabold text-xl leading-tight">{c.name}</h3>
                    <p className="mt-1 text-base leading-snug">{c.blurb}</p>
                  </div>
                </article>
              </Tilt>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const WORLD_ORDER: GameMode[] = ['kayak_rush', 'river_fishing', 'mountain_climb', 'tug_of_war', 'boss_raid', 'word_arena'];
// Quán Bánh Mì Từ Vựng (PR 3b): after Võ Đài; listed only once its flag is on (WORLDS_ON).
WORLD_ORDER.push('banh_mi_shop');
/** Games switched on in config/gameFlags. */
const WORLDS_ON = WORLD_ORDER.filter(isGameOn);
// Cắm Cờ Đồng Làng (Chiếm Ô PR 3): after Quán Bánh Mì, the last game; listed only once its flag is on.
WORLD_ORDER.push('field_claim');
if (isGameOn('field_claim')) WORLDS_ON.push('field_claim');
// Cờ vua (PR 4c): after Cắm Cờ Đồng Làng, for its try card's colour; listed with the games once its flag is on (PR 5).
WORLD_ORDER.push('chess');
const WORLD_TONES = ['#5eead4', '#86efac', '#fdba74', '#93c5fd', '#c4b5fd'];
/** Drawn art for a game without a screenshot (Đại chiến Boss and Kéo co, 11/12/2026: the game kit's own pictures). */
const WORLD_ART: Partial<Record<GameMode, () => ReactNode>> = { boss_raid: () => <BossCardArt />, tug_of_war: () => <TugCardArt wide />, kayak_rush: () => <KayakCardArt wide />, river_fishing: () => <FishingCardArt wide /> };
// Võ Đài Từ Vựng (PR 3b): its card art, shown only once its flag is on (WORLDS_ON).
WORLD_ART.word_arena = () => <ArenaCardArt />;
// Quán Bánh Mì Từ Vựng (PR 3b): its card art, shown only once its flag is on (WORLDS_ON).
WORLD_ART.banh_mi_shop = () => <BanhMiCardArt />;
// Cắm Cờ Đồng Làng (Chiếm Ô PR 3): its card art, shown only once its flag is on (WORLDS_ON).
WORLD_ART.field_claim = () => <FieldClaimCardArt />;

/** Art for a game without a screenshot: its icon on the game's colour. */
function WorldPending({ icon, tone }: { icon: string; tone: string }) {
  return (
    <div className="absolute inset-0 grid place-items-center" style={{ background: `radial-gradient(circle at 50% 38%, ${tone}55, #0f172a 72%)` }}>
      <span className="text-6xl drop-shadow-[4px_4px_0_rgb(0_0_0/.6)]" aria-hidden>{icon}</span>
    </div>
  );
}

export function Worlds() {
  if (WORLDS_ON.length === 0) return null;
  return (
    <section id="worlds" className="relative overflow-hidden bg-[#120b33] px-4 py-20 text-white">
      <DoodleSwirl className="absolute right-[6%] top-12 hidden h-16 w-24 text-fuchsia-300/60 md:block" />
      <div className="max-w-6xl mx-auto relative">
        <p className="text-sm tracking-widest text-indigo-300">02 / 05</p>
        <h2 className="text-4xl md:text-6xl font-extrabold mt-1 leading-[1.05]">Trò chơi <span className="tc-gold">trên trình duyệt</span>,<br />không cần cài đặt.</h2>
        <p className="mt-3 max-w-xl text-slate-300">Gia sư chọn game khi tạo trận; đáp án và điểm luôn chấm trên máy chủ. Các game khác đang được làm lại và sẽ mở dần.</p>
        <div className="mt-12 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-6">
          {WORLDS_ON.map((id, n) => {
            const m = GAME_MODES[id];
            // Each game keeps its own colour whichever games are switched on.
            const i = WORLD_ORDER.indexOf(id) % WORLD_TONES.length;
            // Three games fill one row; four make two rows of two; otherwise the first two are wide.
            const wide = WORLDS_ON.length === 4 || (WORLDS_ON.length !== 3 && n < 2);
            return (
              <article key={id} className={`group ${wide ? 'lg:col-span-3' : 'lg:col-span-2'}`}>
                <div style={{ filter: 'drop-shadow(6px 6px 0 #000)' }}>
                  <div className="p-[3px]" style={{ clipPath: BEVEL_CLIP, background: WORLD_TONES[i] }}>
                    <div className="relative aspect-[4/3] overflow-hidden bg-slate-900" style={{ clipPath: BEVEL_CLIP }}>
                      {WORLD_ART[id] ? (
                        WORLD_ART[id]()
                      ) : m.preview ? (
                        <Image src={m.preview} alt={`${m.name}: ảnh trong game`} fill sizes="(min-width:1024px) 50vw, (min-width:640px) 50vw, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                      ) : (
                        <WorldPending icon={m.icon} tone={WORLD_TONES[i]} />
                      )}
                      <span className="absolute left-5 top-3 bg-black/65 px-2 py-0.5 text-sm font-extrabold uppercase tracking-widest">{m.status === 'upgraded' ? 'Nâng cấp' : 'Mới'}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-[3px] text-xl" style={{ borderColor: WORLD_TONES[i] }} aria-hidden>{m.icon}</span>
                  <div>
                    <h3 className="text-xl font-extrabold leading-tight">{m.name}</h3>
                    <p className="text-sm font-bold uppercase tracking-wider" style={{ color: WORLD_TONES[i] }}>{m.genre}</p>
                    <p className="mt-1 text-base text-slate-300">{m.blurb}</p>
                  </div>
                </div>
              </article>
            );
          })}
          {/* Quán Bánh Mì Từ Vựng while its flag is off: only with ?thu-banh-mi=1 (PR 3b). */}
          {!isGameOn('banh_mi_shop') && <BanhMiTryCard tone={WORLD_TONES[WORLD_ORDER.indexOf('banh_mi_shop') % WORLD_TONES.length]} />}
          {/* Cắm Cờ Đồng Làng while its flag is off: only with ?thu-chiem-o=1 (Chiếm Ô PR 3). */}
          {!isGameOn('field_claim') && <FieldClaimTryCard tone={WORLD_TONES[WORLD_ORDER.indexOf('field_claim') % WORLD_TONES.length]} />}
          {/* Cờ vua while its flag is off: only with ?thu-co-vua=1 (PR 4c), a try game on the demo battle. */}
          {!isGameOn('chess') && <CoVuaTryCard tone={WORLD_TONES[WORLD_ORDER.indexOf('chess') % WORLD_TONES.length]} />}
        </div>
      </div>
    </section>
  );
}

export function How() {
  return (
    <section id="how" style={{ background: CREAM, color: INK }} className="relative overflow-hidden px-4 pb-28">
      <div className="max-w-6xl mx-auto relative">
        <p className="text-sm tracking-widest text-slate-500">03 / 05</p>
        <h2 className="text-4xl md:text-6xl font-extrabold mt-1">Ba bước là <span className="text-sky-500">có trận.</span></h2>

        <div className="relative mt-14">
          <svg aria-hidden viewBox="0 0 1000 60" preserveAspectRatio="none" className="absolute left-[16%] right-[16%] top-[44px] hidden h-12 w-[68%] md:block">
            <path d="M0,30 C120,-10 200,70 330,30 S560,-10 670,30 S900,70 1000,30" fill="none" stroke={INK} strokeOpacity="0.4" strokeWidth="3" strokeDasharray="2 12" strokeLinecap="round" />
          </svg>
          <ol className="relative grid gap-12 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="flex flex-col items-center text-center">
                <div className="relative grid h-28 w-28 place-items-center rounded-full border-[3px] text-5xl" style={{ background: s.bg, borderColor: INK, boxShadow: `6px 6px 0 ${INK}` }}>
                  <span aria-hidden>{s.icon}</span>
                  <span className="absolute -right-3 -top-2 bg-[#1b1448] px-2 py-0.5 text-sm font-extrabold text-white">{s.n}</span>
                </div>
                <h3 className="mt-6 text-2xl font-extrabold">{s.t}</h3>
                <p className="mt-1 max-w-xs text-slate-600 leading-relaxed">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-24">
          <h3 className="text-3xl md:text-4xl font-extrabold">Từ bé 5 tuổi <span className="text-orange-500">đến người lớn</span></h3>
          <p className="mt-2 text-slate-600">Sáu bậc khó, từ Beginner (toàn tiếng Việt) đến C1 (toàn tiếng Anh), bậc nào cũng đủ 7 dạng bài.</p>
          <ul className="mt-8 flex items-end">
            {LEVEL_IDS.map((lv, i) => (
              <li key={lv} className="tc-stripes relative flex flex-1 flex-col justify-end border-[3px] p-3 -ml-[3px] first:ml-0" style={{ height: 96 + i * 44, background: STAIR_TONES[i], borderColor: INK }}>
                <span className="text-sm font-bold opacity-70">Mức {lv} · {LEVELS[lv].cefr}</span>
                <span className="text-lg font-extrabold leading-tight">{LEVELS[lv].nameVi}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function Numbers() {
  const items = [
    { n: QUESTION_TYPE_IDS.length, l: 'dạng bài', c: '#fb923c' },
    { n: LEVEL_IDS.length, l: 'mức độ khó', c: '#ec4899' },
    { n: playChoicesOn().length, l: 'kiểu chơi', c: '#38bdf8' },
    { n: '5+', l: 'tuổi, bé nào cũng chơi được', c: '#fb7185', hot: true },
  ];
  return (
    <section style={{ background: SKY, color: INK }} className="relative">
      <div style={{ background: CREAM }}><Wave fill={SKY} /></div>
      <div className="relative max-w-6xl mx-auto px-4 pb-6 pt-4 text-center">
        <p className="text-sm tracking-widest text-slate-500">04 / 05</p>
        <h2 className="text-4xl md:text-5xl font-extrabold mt-1">Vài con số <span className="text-pink-500">đáng nhớ</span></h2>
        <ul className="mt-12 flex flex-wrap justify-center gap-10">
          {items.map((it) => (
            <li key={it.l} className="grid h-44 w-44 place-items-center rounded-full border-[12px] text-center" style={{ borderColor: it.c, background: it.hot ? it.c : '#fff', color: it.hot ? '#fff' : INK }}>
              <div>
                <div className="font-display text-5xl font-extrabold leading-none" style={{ color: it.hot ? '#fff' : it.c }}>{it.n}</div>
                <div className="mx-auto mt-1 max-w-[7rem] text-sm font-semibold leading-tight">{it.l}</div>
              </div>
            </li>
          ))}
        </ul>
        <CurvedSlogan className="mx-auto mt-10 w-full max-w-3xl" />
        {/* U0 (02/11): the owner's line, words exactly as written in "Thay game mới.pdf". */}
        <p className="font-display mx-auto mt-2 max-w-2xl text-balance text-center text-lg font-semibold leading-snug sm:text-xl md:text-2xl" style={{ color: INK }}>
          {SLOGAN_LEAD} <span className="font-extrabold text-[#ec4899]">dopamine</span>.
        </p>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="relative text-white" style={{ background: INK }}>
      <div style={{ background: SKY }}><Wave fill={INK} /></div>
      <div className="max-w-6xl mx-auto px-4 pb-10 pt-6">
        <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm tracking-widest text-indigo-300">05 / 05</p>
            <h2 className="mt-1 text-4xl md:text-6xl font-extrabold leading-[1.05]">Sẵn sàng mở<br /><span className="tc-gold">trận đầu tiên?</span></h2>
          </div>
          <Link href="/tutor/create" className="tc-sticker self-start md:self-auto !shadow-[5px_5px_0_#fb7185]">Mở Game Studio →</Link>
        </div>
        <div className="mt-14 grid gap-8 border-t border-white/15 pt-8 text-base sm:grid-cols-3">
          <div><h3 className="font-display text-lg font-extrabold text-amber-300">Gia sư</h3><ul className="mt-2 space-y-0 text-slate-300"><li><Link href="/tutor/create" className="inline-flex min-h-11 items-center hover:text-white">Đăng nhập / Đăng ký</Link></li><li><Link href="/tutor/create" className="inline-flex min-h-11 items-center hover:text-white">Mở Game Studio</Link></li></ul></div>
          <div><h3 className="font-display text-lg font-extrabold text-amber-300">Học sinh</h3><ul className="mt-2 space-y-0 text-slate-300"><li><a href="#top" className="inline-flex min-h-11 items-center hover:text-white">Nhập mã đấu trường</a></li><li><Link href="/student" className="inline-flex min-h-11 items-center hover:text-white">Chơi thử trận demo</Link></li>{STUDY_TOOLS.map((t) => <li key={t.id}><Link href={studyHref(t, 'home')} className="inline-flex min-h-11 items-center hover:text-white">{t.title}</Link></li>)}</ul></div>
          <div><h3 className="font-display text-lg font-extrabold text-amber-300">TutorCraft AI</h3><p className="mt-2 text-slate-300">Game học tiếng Anh cho gia sư, từ bé 5 tuổi.</p></div>
        </div>
        <p className="mt-10 text-sm text-slate-400">© TutorCraft AI · <Link href="/credits" className="inline-flex min-h-11 items-center underline hover:text-white">Ghi công</Link></p>
      </div>
    </footer>
  );
}
