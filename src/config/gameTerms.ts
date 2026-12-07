import type { FeedbackTone, GameMode, QuestState, StoryBeat } from '../engine';

// Per-game wording (03/12/2026). The engine (shared with the server) writes battle text with
// "Boss", "HP" and the boss profile's names ("Chúa Tể Ngữ Pháp", its skills). A game that tells
// another story swaps those words here, at display time only: grading, HP and quests are untouched.
// A game without an entry keeps the engine's text. To add a game: one entry in GAME_TERMS.

export interface GameTerms {
  /** Stands for "Boss" and for the boss profile's own names. */
  boss: string;
  /** Stands for 👹. */
  bossEmoji: string;
  /** The boss's HP, as a label ("Sức Cá khủng") and after a damage number ("-12 sức Cá khủng"). */
  bossHp: string;
  /** The player's HP ("Độ bền dây"). */
  heroHp: string;
  /** Replace the boss profile's skills (by position; the last one repeats). */
  bossSkills: string[];
  /** The 50 % milestone beat, the enrage beat and the "boss is enraged" hint line. */
  phaseBeat: string;
  enrageBeat: string;
  enragedHint: string;
  /** Chip shown while the boss is in its second phase. */
  phase2Chip: string;
  /** Side quests by quest id: new title and/or description. */
  quests: Partial<Record<string, { title?: string; description?: string }>>;
  /** Result screen. */
  result: { win: string; winNote: string; done: string; defeat: string; winIcon: string; doneIcon: string; defeatIcon: string };
  /** Full-screen play in steps (Câu Cá Trại Hè, 03/12/2026): the words of each step. */
  steps?: {
    /** Step 1: the lake. */
    castCta: string;
    castHint: string;
    casting: string;
    /** The cast did not reach the server: the turn is kept. */
    castError: string;
    /** Class match: the next point of the schedule has not opened yet. */
    waitNext: string;
    /** Step 3: right, wrong, time-out. */
    hit: string;
    miss: string;
    timeout: string;
    continueCta: string;
    /** Step 4: the fish card. */
    cardTitle: string;
    cardNote: string;
    cardCta: string;
  };
}

export const GAME_TERMS: Partial<Record<GameMode, GameTerms>> = {
  river_fishing: {
    boss: 'Cá khủng',
    bossEmoji: '🐟',
    bossHp: 'sức Cá khủng',
    heroHp: 'độ bền dây',
    bossSkills: ['Cá khủng quẫy đuôi', 'Cá khủng giật dây', 'Cá khủng lặn sâu'],
    phaseBeat: '⚡ Cá khủng chỉ còn một nửa sức! Nó giãy mạnh hơn, giữ chắc cần nhé.',
    enrageBeat: '🔥 Cá khủng vùng vẫy dữ dội! Gợi ý câu sau đã mở khoá.',
    enragedHint: '🔥 Cá khủng đang vùng vẫy: gợi ý đã mở khoá, đọc kỹ nhé!',
    phase2Chip: 'Cá khủng còn nửa sức',
    quests: {
      spirit_beast: { title: 'Ghi Đủ Sổ Câu Cá' },
      lightning: { title: 'Giật Cần Chớp Nhoáng' },
      unbreakable: { title: 'Dây Không Đứt', description: 'Không mất độ bền dây nào cho đến khi Cá khủng còn một nửa sức.' },
    },
    result: {
      win: 'Câu được Cá khủng!',
      winNote: 'Chụp một tấm ảnh rồi thả Cá khủng về hồ.',
      done: 'Cá khủng lặn mất rồi, lần sau nhé!',
      defeat: 'Dây đứt mất rồi! Cá khủng đã thoát.',
      winIcon: '🎣',
      doneIcon: '🌊',
      defeatIcon: '🪢',
    },
    steps: {
      castCta: 'Chạm để quăng câu',
      castHint: 'hoặc nhấn Space / Enter',
      casting: 'Đang quăng câu…',
      castError: 'Mất kết nối, chưa quăng được câu. Lượt này vẫn giữ nguyên, bấm Thử lại.',
      waitNext: 'Chờ cả lớp tới câu tiếp theo…',
      hit: 'Cá cắn câu!',
      miss: 'Cá thoát rồi!',
      timeout: 'Hết giờ, cá bơi mất rồi!',
      continueCta: 'Chạm để tiếp tục',
      cardTitle: 'Bạn câu được',
      cardNote: 'Chỉ để vui, không tính điểm',
      cardCta: 'Chạm để quăng tiếp',
    },
  },
};

export function termsFor(game: GameMode | null | undefined): GameTerms | null {
  return (game && GAME_TERMS[game]) || null;
}

/** What relabel needs to know about this battle. */
export interface RelabelCtx {
  /** The boss profile's names (boss_name, phase2_name). */
  bossNames: string[];
  bossSkills: string[];
  quests: QuestState[];
}


/** Tones whose "-N HP" is damage to the boss (the others hurt the player). */
const HITS: FeedbackTone[] = ['correct', 'critical', 'ultimate'];

/** Engine text → this game's words. `tone`: the feedback tone, when the text is a feedback line. */
export function relabel(text: string, t: GameTerms, ctx: RelabelCtx, tone?: FeedbackTone): string {
  let s = text;
  // Longest first, so "Chúa Tể X" is not half-replaced by a shorter name inside it.
  for (const n of [...ctx.bossNames].filter((x) => x.trim()).sort((a, b) => b.length - a.length)) s = s.split(n).join(t.boss);
  ctx.bossSkills.forEach((k, i) => {
    if (k.trim()) s = s.split(k).join(t.bossSkills[Math.min(i, t.bossSkills.length - 1)] ?? t.boss);
  });
  for (const q of ctx.quests) {
    const o = t.quests[q.id];
    if (o?.title) s = s.split(q.title).join(o.title);
  }
  s = s.replace(/🔥 Boss (đang )?cuồng nộ[^!]*!?/, t.enragedHint);
  s = s.replace(/No HP lost\./g, `Không mất ${t.heroHp}.`);
  // Partial credit on a wrong answer hits the boss a little before the penalty.
  s = s.replace(/trúng nhẹ -(\d+) HP/g, `trúng nhẹ -$1 ${t.bossHp}`);
  const dmg = tone && HITS.includes(tone) ? t.bossHp : t.heroHp;
  s = s.replace(/-(\d+) HP/g, `-$1 ${dmg}`);
  s = s.replace(/\+(\d+) HP/g, `+$1 ${t.heroHp}`);
  s = s.replace(/\(còn 50% HP\)/g, '(còn một nửa sức)');
  s = s.replace(/\bHP\b/g, t.heroHp);
  s = s.replace(/\bBoss\b/g, t.boss).replace(/\bboss\b/g, t.boss);
  s = s.replace(/👹/g, t.bossEmoji);
  return s;
}

/** A story beat in this game's words: the 50 % milestone and the enrage get the game's own line. */
export function relabelBeat(b: StoryBeat, t: GameTerms, ctx: RelabelCtx): string {
  if (b.kind === 'phase') return t.phaseBeat;
  if (b.kind === 'enrage') return t.enrageBeat;
  return relabel(b.text, t, ctx);
}

/** A side quest in this game's words. */
export function relabelQuest(q: QuestState, t: GameTerms, ctx: RelabelCtx): { title: string; description: string } {
  const o = t.quests[q.id];
  return { title: o?.title ?? relabel(q.title, t, ctx), description: o?.description ?? relabel(q.description, t, ctx) };
}
