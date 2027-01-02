'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Zap, Shield, Snowflake, Eye, Timer, Volume2, VolumeX, Music, RotateCcw, Trophy, Gift, WifiOff, Lock, ScrollText, AlertTriangle, Loader2, LogOut } from 'lucide-react';
import {
  FEEDBACK_MS,
  TAP_MIN_MS,
  MAX_MP,
  SCENARIOS,
  SKILLS,
  SKILL_IDS,
  TEAM_NAMES,
  botPlan,
  botPosition,
  botStepTimes,
  computeScaling,
  isDemoBattleId,
  matchMinutesOf,
  nextPointWait,
  questionCountdown,
  nameProblem,
  KICKED_MESSAGE,
  classStandings,
  classTeamOutcome,
  meanText,
  bigFishOf,
  bigFishText,
  lakeTeams,
  showLootChest,
  climbBestKey,
  isNewClimbBest,
  mountainHeight,
  tugSoloLine,
  raidSoloHp,
  correctLine,
  nextClimbBest,
  readClimbBest,
  type ClimbBest,
  showRetry,
  type MatchView,
  raceSeed,
  rollGacha,
  QUESTION_TYPES,
  GAME_MODES,
  questionTimeLimit,
  resolveGameMode,
  type AnswerReveal,
  type BattleConfig,
  type BattleState,
  type FeedbackTone,
  type BossProfile,
  type LootItem,
  type PublicQuestion,
  type SkillId,
  type StoryBeat,
  type TeamRace,
  levelLabel,
  stageForProgress,
  type SubtitleLine,
} from '../engine';
import { dropResult, load, queueResult, remove, save, studentKey } from '../client/storage';
import { initSfx, play, setMuted } from '../client/sfx';
import { holdDuck, initAudio, setMoodSignals, setMusicEnabled, setSfxEnabled, setSoundPlace, stopSound } from '../client/audio';
import { ApiError, sessionApi, type ActResponse, type FinalizeResponse, type SessionView } from '../client/sessionApi';
import AnswerPanel, { type AnswerPayload } from './AnswerPanel';
import BattleCanvas from './BattleCanvas';
import { useRouter } from 'next/navigation';
import RaceTrack from './RaceTrack';
import Scenery from './scenery/Scenery';
import GameScenePreview from './games/GameScenePreview';
import ModeStage from './modes/ModeStage';
import { useMatchLive } from '../client/useMatchLive';
import { INSECURE_CLASS_MESSAGE, secureChannelReady } from '../client/matchChannel';
import { joinClass, switchStudent, useClassOpen } from '../client/classJoin';
import ClassLobby, { ClassStatusBar } from './classroom/ClassLobby';
import ClassStandingsPanel, { standingRowsOf } from './classroom/ClassStandingsPanel';
import { useCastFlow } from '../client/useCastFlow';
import { readTier } from './modes/gfxTier';
import SubtitleBar from './modes/SubtitleBar';
import { useContentGuard, useWindowFocused, Watermark } from './ContentGuard';
import FishingFight from './games/fishing/FishingFight';
import { FishingBackdrop, FishingLobby, FishingResult, endPoses } from './games/fishing/FishingScreens';
import { FISH_RESULT } from './games/fishing/fishWords';
import { gradedEnd } from './games/fishing/fishLayout';
import KayakRace from './games/kayak/KayakRace';
import { KayakBackdrop, KayakLobby, KayakResult } from './games/kayak/KayakScreens';
import { KAYAK_RESULT, KAYAK_WORDS } from './games/kayak/kayakWords';
import ClimbFight from './games/climb/ClimbFight';
import { ClimbBackdrop, ClimbLobby, ClimbResult } from './games/climb/ClimbScreens';
import { CLIMB_RESULT, CLIMB_WORDS } from './games/climb/climbWords';
import ClimbClassPanel, { climbMarks } from './games/climb/ClimbClassBoard';
import TugFight from './games/tug/TugFight';
import { TugBackdrop, TugLobby, TugResult } from './games/tug/TugScreens';
import TugClassPanel, { classLean } from './games/tug/TugClassBoard';
import { TUG_RESULT, TUG_WORDS } from './games/tug/tugWords';
import BossFight from './games/raid/BossFight';
import ArenaBattle from './games/arena/ArenaBattle';
import { ARENA_END_ICON, ARENA_END_TITLE, ArenaLobby, ArenaResultCard } from './games/arena/ArenaScreens';
import { arenaResult } from '../engine/arena';
import BanhMiBattle from './games/banhmi/BanhMiBattle';
import { BanhMiLobby, BanhMiResultCard } from './games/banhmi/BanhMiScreens';
import { BANH_MI_WORDS } from './games/banhmi/banhMiWords';
// Cắm Cờ Đồng Làng (Chiếm Ô PR 3): its own lines, added only.
import FieldClaimBattle from './games/chiemo/FieldClaimBattle';
import { FieldClaimLobby, FieldClaimResultCard } from './games/chiemo/FieldClaimScreens';
import { FIELD_WORDS } from './games/chiemo/fieldClaimWords';
import { FIELD_CLAIM_TRY_PARAM, fieldClaimTryAsked } from '../config/gameFlags';
// Cờ vua (PR 4c): its own lines, added only.
import { CHESS_TRY_PARAM, chessTryAsked } from '../config/gameFlags';
import { GameMode as ChessGameMode } from '../engine';
import ChessServerMatch from './games/chess/ChessServerMatch';
import { FIELD_TRY_MINUTES, fieldClaimMinutes, fieldClaimResult } from '../engine/fieldclaim';
import { BossLobby, BossResult, StormBackdrop } from './games/raid/BossScreens';
import { heroById, pickFoeHero, readLastHero, saveLastHero, type HeroId } from './games/kit/fight/heroes/heroData';
import RaidStage from './games/raid/RaidStage';
import RaidClassPanel, { classHeroes, raidPose } from './games/raid/RaidClassBoard';
import { KIT_RESULT, RAID_WORDS, RESULT_TEXT as RAID_RESULT } from './games/raid/raidWords';
import { flatLookFor } from './games/kit/hero/flatLook';
import { teamLegs, type TeamId } from './games/kayak/raceView';
import { catches as fishCatches } from './games/fishingRules';
import ReviewLaterList from './games/kit/ReviewLaterList';
import { STUDENT_HOME_LABEL } from './games/kit/fight/FlowOverlays';
import { LeaveDialog } from './games/kit/GameFrame';
import { playableGame } from '../config/gameFlags';
import { ARENA_TRY_PARAM, arenaTryAsked } from '../config/gameFlags';
import { BANH_MI_TRY_PARAM, banhMiTryAsked } from '../config/gameFlags';
import { trackQuestionStart, type QuestionStart } from './games/fishCatalog';
import { reviewList, toggleIn, type ReviewItem } from './games/kit/studyTools';
import { relabel, relabelBeat, relabelQuest, termsFor, type RelabelCtx } from '../config/gameTerms';

/** Wall clock for event handlers (kept out of render). */
const wallClock = () => Date.now();
/** How long a story beat floats over the stage. */
const BEAT_MS = 4500;
/** Tốc độ trả lời (01/01/2027): the tap's "tách" (sfx tick, 70 ms) ends before the verdict shows. */
const PRESS_TICK_MS = 80;
const RARITY_VI: Record<'common' | 'rare' | 'epic' | 'legendary', string> = { common: 'thường', rare: 'hiếm', epic: 'sử thi', legendary: 'huyền thoại' };

const PETS = ['🐣', '🦊', '🐼', '🐸', '🐙', '🦄', '🐲', '🐧', '🐯', '🦉'];
const SKILL_ICONS: Record<SkillId, typeof Shield> = { shield: Shield, freeze: Snowflake, eye_of_truth: Eye };

export interface Prefs {
  muted: boolean;
  profile: { nickname: string; avatar: string; anonymous: boolean } | null;
  online: boolean;
}

/** Public battle info only — the arena never receives the answer key. */
export interface ArenaBattle {
  id: string;
  topic: string;
  config: BattleConfig;
  boss: BossProfile;
  tutorName: string;
  classCode: string;
  totalQuestions: number;
  /** Boss HP weighted by question format (from the server). */
  bossMaxHp?: number;
  /** Story subtitles of the battle's scenario, by stage (1..8). */
  subtitles?: Record<number, SubtitleLine[]>;
}

interface Leaderboard {
  leaderboard: { nickname: string; avatar: string; gems: number; accuracy: number }[];
  participants?: number;
  teams?: TeamRace | null;
  totalDamage?: number;
}

interface Feedback {
  state: BattleState;
  reveal: AnswerReveal | null;
  question: PublicQuestion;
}

/** Demo entry (U6): the player already chose a name and a character, so the arena starts at once. */
export interface ArenaAutostart {
  nickname: string;
  avatar: string;
  /** Picture of the chosen character (/characters/thumbs/…), shown on the race boat. */
  thumb?: string;
  /** The thumb is a standing person: the race zooms on head to waist. */
  thumbBust?: boolean;
  /** Back to the demo picker. */
  onLeave?: () => void;
  /**
   * Chơi một mình từ Bài (01/01/2027): the words of the way back ("Về Bài của em"). Given, the
   * Võ Đài result keeps its corner buttons and X, and the full result gets a button back.
   */
  leaveLabel?: string;
}

/** Nút quay về (02/01/2027): leaving an ordinary test (not a full-screen game) while answering. */
export const QUIZ_LEAVE_TITLE = 'Dừng làm bài?';
/** The session token stays on this device (resumed on return while the server still knows it). */
export const QUIZ_LEAVE_BODY = 'Câu đã trả lời vẫn được giữ. Em có thể vào lại trên máy này để làm tiếp khi phiên còn hiệu lực.';

/** secureChannelReady() never changes while the page is open. */
const noSubscribe = () => () => undefined;

export default function BattleArena({ battle, variant, prefs, autostart }: { battle: ArenaBattle; variant: number | null; prefs: Prefs; autostart?: ArenaAutostart }) {
  const { config, boss } = battle;
  const baseScaling = useMemo(() => computeScaling(config, battle.totalQuestions), [config, battle.totalQuestions]);
  const tokenKey = `tc:session:${battle.id}:${variant ?? 0}`;
  const gamified = config.mode === 'gamified';
  const scenario = SCENARIOS[config.scenario];
  const isRace = config.scenario === 'boat_race';
  // Game world (visual only; null = classic 2D canvas for battles saved before worlds existed).
  // A game that is switched off (config/gameFlags) plays as the classic Boss battle; the server
  // already sends such battles without it, this is the same rule on this side.
  const world = playableGame(resolveGameMode(config));
  const plan = useMemo(() => botPlan(raceSeed(battle.id, variant, config.level), battle.totalQuestions, config.level), [battle.id, variant, config.level, battle.totalQuestions]);
  // Effects tier picked in Settings (session): weak devices get the light sound ambience.
  const [renderTier] = useState(readTier);
  const [limits, setLimits] = useState<number[]>([]); // per-question time limits seen so far (drives the bot's pace)

  const [phase, setPhase] = useState<'lobby' | 'playing' | 'result'>('lobby');
  const [token, setToken] = useState<string | null>(null);
  const [view, setView] = useState<SessionView | null>(null);
  // Boss HP is weighted by format on the server (essay ×3 …); the lobby value comes from /api/battles.
  const bossMaxHp = view?.bossMaxHp ?? battle.bossMaxHp ?? baseScaling.bossHp;
  const scaling = useMemo(() => ({ ...baseScaling, bossHp: bossMaxHp }), [baseScaling, bossMaxHp]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pending, setPending] = useState(false);
  const [netError, setNetError] = useState<string | null>(null);
  // network = lost connection (auto re-send with backoff); otherwise only the "Thử lại" button re-sends.
  const [retry, setRetry] = useState<{ questionId: number; payload: AnswerPayload; network: boolean; attempts: number } | null>(null);
  // The session is gone for good (expired token, battle deleted): no more automatic requests.
  const [halted, setHalted] = useState<string | null>(null);
  const [charge, setCharge] = useState(0);
  const [advance, setAdvance] = useState(0);
  const [deadline, setDeadline] = useState(0);
  // The timer ring's 100%: the question's own time, or less when the class point closes sooner.
  const [ringTotal, setRingTotal] = useState(0);
  // The server's clock as estimated by the class channel (Date.now() until it is connected): class
  // timing must not depend on this device's clock being right (owner, 05/12/2026).
  const serverNow = useRef<() => number>(() => Date.now());
  const [frozenUntil, setFrozenUntil] = useState(0);
  const [clock, setClock] = useState(0);
  const [beats, setBeats] = useState<StoryBeat[]>([]);
  // A new beat shows over the stage for a few seconds, then fades (tap to close sooner).
  const [beatsShown, setBeatsShown] = useState(false);
  useEffect(() => {
    if (!beatsShown) return;
    const t = setTimeout(() => setBeatsShown(false), BEAT_MS);
    return () => clearTimeout(t);
  }, [beats, beatsShown]);
  const [final, setFinal] = useState<FinalizeResponse | null>(null);
  const [finalError, setFinalError] = useState<string | null>(null);
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [loot, setLoot] = useState<LootItem | null>(null);
  const [guardToast, setGuardToast] = useState(false);
  const [starting, setStarting] = useState(false);
  // Câu Cá Trại Hè full screen (03/12/2026). Solo / demo sessions use the cast flow (useCastFlow):
  // the server serves each question when the student casts (view.cast), so the reveal, the fish card
  // and the lake are not answer time.
  const fishGame = world === 'river_fishing' && gamified;
  // Đua thuyền Kayak full screen (04/12/2026), the same steps; solo / demo use the cast flow too
  // ("Chạm để chèo"), a class match races two team boats.
  const kayakGame = world === 'kayak_rush' && gamified && isRace;
  // Leo núi (owner, 07/12/2026): played alone, full screen, "Chạm để leo" (cast flow too).
  const climbGame = world === 'mountain_climb' && gamified;
  // Kéo co (owner, 09/12/2026): alone against the computer ("Chạm để kéo", cast flow), or two teams.
  const tugGame = world === 'tug_of_war' && gamified;
  // Đại chiến Boss (owner, 09/12/2026): a small Bông Sấm alone ("Chạm để đánh", cast flow), or the
  // whole class against one big Bông Sấm.
  const raidGame = world === 'boss_raid' && gamified;
  // Võ Đài Từ Vựng (owner, 18/12/2026, PR 3): alone against the computer, 3 rounds. Switched off by
  // default (config/gameFlags); "?thu-vo-dai=1" plays this one session as Võ Đài while it is off.
  const arenaTry = useSyncExternalStore(noSubscribe, () => arenaTryAsked(new URLSearchParams(window.location.search).get(ARENA_TRY_PARAM)) && !isRace, () => false);
  const arenaGame = (world === 'word_arena' && gamified) || arenaTry;
  // Quán Bánh Mì Từ Vựng (PR 3, 18/12/2026): alone, 12 items. Switched off by default (config/gameFlags);
  // "?thu-banh-mi=1" plays this one session as Quán Bánh Mì while it is off (never a race, Đua thuyền or Câu cá).
  const banhMiTry = useSyncExternalStore(noSubscribe, () => banhMiTryAsked(new URLSearchParams(window.location.search).get(BANH_MI_TRY_PARAM)) && !isRace && !arenaTry && world !== 'kayak_rush' && world !== 'river_fishing', () => false);
  const banhMiGame = (world === 'banh_mi_shop' && gamified) || banhMiTry;
  // Cắm Cờ Đồng Làng (Chiếm Ô PR 3): alone against Bạn Máy, the server keeps the field and the clock.
  // Switched off by default; "?thu-chiem-o=1" plays this one session as the game while it is off
  // (always 5 minutes; never a race, Đua thuyền or Câu cá, nor with another game's try switch).
  const fieldTry = useSyncExternalStore(noSubscribe, () => fieldClaimTryAsked(new URLSearchParams(window.location.search).get(FIELD_CLAIM_TRY_PARAM)) && !isRace && !arenaTry && !banhMiTry && world !== 'kayak_rush' && world !== 'river_fishing', () => false);
  const fieldGame = (world === 'field_claim' && gamified) || fieldTry;
  // Cờ vua (PR 4c): alone against the bot, the server keeps the board and the clocks. Switched off by
  // default; "?thu-co-vua=1" plays this one session as Cờ vua while it is off (10 minutes, bot level 2;
  // never a race, Đua thuyền or Câu cá, nor with another game's try switch).
  const chessTry = useSyncExternalStore(noSubscribe, () => chessTryAsked(new URLSearchParams(window.location.search).get(CHESS_TRY_PARAM)) && !isRace && !arenaTry && !banhMiTry && !fieldTry && world !== 'kayak_rush' && world !== 'river_fishing', () => false);
  const chessGame = (world === ChessGameMode.CHESS && gamified) || chessTry;
  /** A game played full screen in steps: "Ôn lại sau" is kept for its result screen. */
  const stepGame = fishGame || kayakGame || climbGame || tugGame || raidGame || arenaGame || banhMiGame || fieldGame;
  // Leo núi: the student's best climb of this mountain, on this device only (no account). Read again
  // at each start; written once the server has given the result (the effect below).
  const climbKey = climbBestKey(battle.id, variant);
  const [climbBest, setClimbBest] = useState<ClimbBest | null>(() => (climbGame ? readClimbBest(load<unknown>(climbKey, null)) : null));
  // Leo núi cả lớp: the class mountain is not this device's mountain, so a class match keeps no best.
  const climbInClass = view?.slot !== undefined;
  useEffect(() => {
    if (!climbGame || climbInClass || !final || final.flagged || !final.climb) return;
    save(climbKey, nextClimbBest(climbBest, final.climb));
  }, [climbGame, climbInClass, final, climbBest, climbKey]);
  // "Ôn lại sau" (04/12/2026): the questions marked in this game, and what each answer's reveal showed,
  // for the list on the result screen. This game only: memory, not saved, not sent.
  const [reviewMarks, setReviewMarks] = useState<number[]>([]);
  const [reviewLog, setReviewLog] = useState<Record<number, ReviewItem>>({});
  // The state each question started from: the reveal's "-N sức Cá khủng" counts the whole question
  // (a matching question takes strength with every right pair before the last one locks it in).
  const [qStart, setQStart] = useState<QuestionStart | null>(null);
  if (fishGame && view && view.state.idx !== qStart?.idx) setQStart(trackQuestionStart(qStart, view.state));

  const [muted, setMutedState] = useState(prefs.muted);
  const [musicOn, setMusicOn] = useState(() => load<boolean>('tc:music', true));
  // Đại chiến Boss and Kéo co on the game kit (11/12/2026): the student's character (one of the kit's
  // four), kept on this device; the picture only (the session and its grading do not know it).
  const storedHero = useSyncExternalStore(noSubscribe, () => readLastHero(window.localStorage), () => null);
  const [pickedHero, setPickedHero] = useState<HeroId | null>(null);
  const raidHero: HeroId = pickedHero ?? storedHero ?? 'kiem-cham';
  const pickRaidHero = (id: HeroId) => {
    setPickedHero(id);
    saveLastHero(window.localStorage, id);
  };
  // Kéo co: the computer's (or the other team's) character, never the student's own; one per level.
  const tugFoe: HeroId = pickFoeHero(raidHero, config.level ?? 0);
  // The kit's result card over the full result ("Xem chi tiết" closes it); open again at each start.
  const [kitCard, setKitCard] = useState(true);
  const [nickname, setNickname] = useState(() => autostart?.nickname || prefs.profile?.nickname || `Hero${Math.floor(1000 + Math.random() * 9000)}`);
  const [avatar, setAvatar] = useState(autostart?.avatar ?? prefs.profile?.avatar ?? PETS[0]);
  const [anonymous, setAnonymous] = useState(autostart ? false : (prefs.profile?.anonymous ?? false));
  const [online, setOnline] = useState(prefs.online);
  const [sid] = useState(() => studentKey());
  // Class match (owner, 04/12/2026, step 2): is one open for this battle? Then "Vào phòng chờ"
  // joins it; else the student practises alone (with the bot in Đua thuyền).
  const classInfo = useClassOpen(battle.id, phase === 'lobby' && !autostart && !isDemoBattleId(battle.id));
  const classOpen = !!classInfo?.open && classInfo.status !== 'ended';
  const [classNote, setClassNote] = useState<string | null>(null);
  const [joined, setJoined] = useState<{ view: MatchView | null; meId: string | null } | null>(null);
  // The tutor asked this student to leave the class match (owner, 06/12/2026).
  const [kickedOut, setKickedOut] = useState(false);
  const [switching, setSwitching] = useState(false);
  // Signed in with a class account of this tutor: the server plays them under that name.
  const account = classOpen ? (classInfo?.account ?? null) : null;
  const nameHint = classOpen && !account ? nameProblem(nickname) : null;
  // http://<LAN address> has no WebCrypto: the class channel cannot run, say so (owner, 05/12/2026).
  const secure = useSyncExternalStore(noSubscribe, secureChannelReady, () => true);

  const focused = useWindowFocused();
  const flashGuard = useCallback(() => {
    setGuardToast(true);
    setTimeout(() => setGuardToast(false), 2000);
  }, []);
  useContentGuard(phase !== 'lobby', flashGuard);

  const display = feedback?.state ?? view?.state ?? null;
  const question = feedback?.question ?? view?.question ?? null;
  // Story stage from question progress (the server match clock takes over in phase B).
  const stage = stageForProgress(question?.index ?? display?.idx ?? 0, view?.totalQuestions ?? battle.totalQuestions);
  const subtitleLines = battle.subtitles?.[stage] ?? [];
  // A class match shows every name to the tutor: no anonymous seat there.
  const playerName = account ? account.nickname : anonymous && !classOpen ? 'Anonymous' : nickname || 'Hero';
  const timeLeft = Math.max(0, Math.ceil((deadline - clock) / 1000));
  const freezeLeft = Math.max(0, Math.ceil((frozenUntil - clock) / 1000));

  // Boat Race: the bot runs on a local race clock = time already spent answering + time spent on this question.
  const race = useMemo(() => {
    if (!isRace) return null;
    const answers = display?.answers ?? [];
    const spent = answers.reduce((n, a) => n + a.timeMs, 0);
    const live = phase === 'playing' && !feedback && display ? Math.max(0, display.questionTime * 1000 - (deadline - clock)) : 0;
    const elapsed = phase === 'result' ? Number.MAX_SAFE_INTEGER : spent + live;
    const stepMs = botStepTimes(plan, plan.map((_, i) => limits[i] ?? 45));
    const total = Math.max(1, battle.totalQuestions);
    const botDist = botPosition(plan, stepMs, elapsed);
    const playerCorrect = display?.correct ?? 0;
    return { botCorrect: Math.floor(botDist + 1e-9), botPos: botDist / total, playerPos: playerCorrect / total, playerCorrect, total };
  }, [isRace, display, phase, feedback, deadline, clock, plan, limits, battle.totalQuestions]);

  // Đua thuyền: the bot's distance at the end, its whole plan (race.ts raceOutcome counts it so).
  const botFinal = useMemo(() => plan.reduce((n, s) => n + (s.correct ? 1 : 0), 0), [plan]);

  /** Show a new server view and restart the local countdown for its question. */
  const applyView = useCallback((v: SessionView) => {
    setView(v);
    const q = v.question;
    if (q) setLimits((l) => { const n = [...l]; n[q.index] = questionTimeLimit(q, config.level); return n; });
    setCharge(0);
    setAdvance(0);
    const t = Date.now();
    setClock(t);
    // Cast flow: after a reload the question may have been served a while ago (server's own count).
    // Class match: the countdown also ends when the server closes the point (its slot.closesAt).
    const cd = questionCountdown({ localNow: t, serverNow: serverNow.current(), questionTimeMs: v.state.questionTime * 1000, elapsedMs: v.cast?.elapsedMs, opensAt: v.question ? v.slot?.opensAt : null, closesAt: v.question ? v.slot?.closesAt : null });
    setDeadline(cd.deadline);
    setRingTotal(cd.totalSec);
    setFrozenUntil(0);
  }, [config.level]);

  const finish = useCallback(
    async (tok: string) => {
      setPhase('result');
      try {
        const res = await sessionApi.finalize(tok);
        setFinal(res);
        remove(tokenKey);
        // Not written to the database yet: keep the token so ResultOutbox re-sends it.
        if (res.pending) queueResult(tok, battle.id);
        else dropResult(tok);
        if (!res.flagged && scenario.showLeaderboard) {
          const r = await fetch(`/api/battle-result?battleId=${encodeURIComponent(battle.id)}`).catch(() => null);
          if (r?.ok) setBoard(await r.json());
        }
      } catch (e) {
        const transient = e instanceof ApiError && (e.status === 0 || e.status === 408 || e.status === 429 || e.status >= 500);
        if (transient) queueResult(tok, battle.id);
        setFinalError(transient ? 'Chưa gửi được kết quả (mất kết nối hoặc máy chủ bận). Kết quả đã được giữ lại trên máy này và sẽ tự gửi khi có mạng — bạn cũng có thể bấm “Nộp lại”.' : (e as Error).message);
      }
    },
    [tokenKey, scenario.showLeaderboard, battle.id],
  );

  // Resume an unfinished session after a reload.
  useEffect(() => {
    setMuted(prefs.muted);
    const saved = load<string | null>(tokenKey, null);
    if (saved) {
      sessionApi
        .current(saved)
        .then(({ view: v }) => {
          if (v.status !== 'active') return remove(tokenKey);
          setToken(saved);
          initSfx(prefs.muted);
          initAudio();
          if (v.state.phase === 'playing') {
            applyView(v);
            setPhase('playing');
          } else {
            setView(v);
            void finish(saved);
          }
        })
        .catch(() => remove(tokenKey));
    }
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** The server no longer knows this session (expired / battle removed): stop and offer a fresh start. */
  const haltSession = useCallback(
    (message: string) => {
      remove(tokenKey);
      setRetry(null);
      setHalted(message || 'Phiên đấu không còn hiệu lực.');
    },
    [tokenKey],
  );

  /**
   * The tutor asked this student to leave: stop this game for good (the server refuses its answers
   * and a rejoin) and forget the session here; the panel says so and goes back to the code entry.
   */
  const kickOut = useCallback(() => {
    remove(tokenKey);
    setRetry(null);
    setHalted(KICKED_MESSAGE);
    setKickedOut(true);
  }, [tokenKey]);

  // Cast flow: the next view waits for the student's tap (reveal → card → scene).
  const clearReveal = useCallback(() => setFeedback(null), []);
  const { casting, castError, castLine, holdForTap, continueAfterReveal } = useCastFlow({ token, view, halted, clearReveal, applyView, finish, haltSession });

  // Cắm Cờ Đồng Làng: the time is up on the device's copy of the server's clock (or the server said
  // the match is over): ask the server, which ends it by its own clock; then the result as usual.
  const fieldTimeUp = useCallback(async () => {
    if (!token) return;
    // Not over on the server yet (the device ran a little ahead): ask again shortly, a few times.
    for (let i = 0; i < 6; i++) {
      const cur = await sessionApi.current(token).catch(() => null);
      if (cur && cur.view.state.phase === 'result') {
        setFeedback(null);
        setView(cur.view);
        void finish(token);
        return;
      }
      if (i === 5) {
        if (cur) applyView(cur.view);
        return;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
  }, [token, applyView, finish]);

  // Đấu Boss (owner, 06/12/2026): the student may tap past the feedback ("Câu tiếp"). The server
  // records the tap (sessionApi.next) and starts the next question's clock then; not tapping keeps
  // the usual feedback time. Anything sent to the server after a tap waits for the tap to be
  // recorded (tapGate), or, if it was not, until the usual feedback time is over: an answer never
  // reaches the server before its question opened there.
  const bossTap = gamified && !world && !isRace;
  const tapRef = useRef<{ timer: ReturnType<typeof setTimeout>; advance: () => void; qid: number; shownAt: number } | null>(null);
  const tapGate = useRef<Promise<void> | null>(null);
  const [tapShown, setTapShown] = useState(false);

  /** A response locked the question in: show the server's verdict, then move on. */
  const afterLockIn = useCallback(
    (res: ActResponse, q: PublicQuestion, tok: string) => {
      if (res.afterAnswer) {
        setFeedback({ state: res.afterAnswer, reveal: res.reveal, question: q });
        if (stepGame) setReviewLog((log) => ({ ...log, [q.index]: { question: q, reveal: res.reveal } }));
        const newBeats = res.afterAnswer.event?.beats ?? [];
        if (newBeats.length) {
          setBeats((b) => [...newBeats, ...b].slice(0, 4));
          setBeatsShown(true);
        }
      }
      // Cast flow: the student taps on through the reveal and the fish card (continueAfterReveal).
      if (holdForTap(res, tok)) return;
      // Written answers get longer to read the AI's feedback before the next question.
      const hold = !res.afterAnswer ? 0 : q.type === 'mcq' ? FEEDBACK_MS : FEEDBACK_MS + 2600;
      const advance = () => {
        setFeedback(null);
        applyView(res.view);
        if (res.view.state.phase === 'result') void finish(tok);
      };
      const next = res.view.question;
      const canTap = bossTap && hold > 0 && !!next && res.view.state.phase === 'playing' && res.view.slot === undefined && !res.view.cast;
      const timer = setTimeout(() => {
        if (tapRef.current?.timer === timer) tapRef.current = null;
        setTapShown(false);
        advance();
      }, hold);
      if (canTap && next) {
        const entry = { timer, advance, qid: next.id, shownAt: performance.now() };
        tapRef.current = entry;
        // The button shows a moment after the verdict (the server's minimum, so a tap is never early).
        setTimeout(() => {
          if (tapRef.current === entry) setTapShown(true);
        }, TAP_MIN_MS);
      }
    },
    [applyView, finish, stepGame, holdForTap, bossTap],
  );

  /** Đấu Boss: "Câu tiếp" — show the next question now and tell the server when it opened. */
  const tapNext = useCallback(() => {
    const t = tapRef.current;
    if (!t || !token) return;
    tapRef.current = null;
    clearTimeout(t.timer);
    setTapShown(false);
    t.advance();
    // Not recorded (lost reply, refused): wait until the usual feedback time is over before sending.
    const usual = t.shownAt + FEEDBACK_MS;
    const waitUsual = () => new Promise<void>((r) => setTimeout(r, Math.max(0, usual - performance.now())));
    const gate = sessionApi.next(token, t.qid).then((r) => (r.open ? undefined : waitUsual()), waitUsual);
    tapGate.current = gate;
    void gate.then(() => {
      if (tapGate.current === gate) tapGate.current = null;
    });
  }, [token]);

  const submit = useCallback(
    async (payload: AnswerPayload, questionId?: number) => {
      const q = view?.question;
      if (!token || !q || pending || feedback || halted) return;
      const qid = questionId ?? q.id;
      setPending(true);
      setNetError(null);
      // Tốc độ trả lời (01/01/2027): a short "tách" the moment the answer is sent (the games, not
      // Cắm Cờ / Cờ vua). Right or wrong still waits for the server; its sound never overlaps the tick.
      const pressedAt = performance.now();
      const pressFx = gamified && !fieldGame && !chessGame;
      if (pressFx) play('tick');
      try {
        if (tapGate.current) await tapGate.current;
        const res = await sessionApi.answer(token, qid, payload);
        const wait = pressFx ? PRESS_TICK_MS - (performance.now() - pressedAt) : 0;
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        setRetry(null);
        afterLockIn(res, q, token);
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) {
          setRetry((r) => ({ questionId: qid, payload, network: true, attempts: (r?.attempts ?? 0) + 1 }));
          setNetError('Mất kết nối — câu trả lời chưa được gửi.');
        } else if (e instanceof ApiError && e.status === 409) {
          // Out of sync (e.g. double tap): reload the server's truth.
          const cur = await sessionApi.current(token).catch(() => null);
          if (cur) applyView(cur.view);
        } else if (e instanceof ApiError && (e.status === 401 || e.status === 404)) {
          haltSession(e.message);
        } else if (e instanceof ApiError && e.status === 403) {
          kickOut();
        } else {
          // Any other refusal (429, 5xx…): never loop — the student re-sends with "Thử lại".
          setRetry({ questionId: qid, payload, network: false, attempts: 1 });
          setNetError((e as Error).message);
        }
      } finally {
        setPending(false);
      }
    },
    [token, view, pending, feedback, halted, applyView, afterLockIn, haltSession, kickOut, gamified, fieldGame, chessGame],
  );

  /** Matching: each pair is checked by the server; only the last one locks the question in. */
  const tryPair = useCallback(
    async (left: number, right: number) => {
      const q = view?.question;
      if (!token || !q || pending || feedback || halted) return;
      setPending(true);
      setNetError(null);
      try {
        if (tapGate.current) await tapGate.current;
        const res = await sessionApi.pair(token, q.id, left, right);
        if (res.afterAnswer) afterLockIn(res, q, token);
        else setView(res.view); // keep the timer running
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          const cur = await sessionApi.current(token).catch(() => null);
          if (cur) setView(cur.view);
        } else if (e instanceof ApiError && (e.status === 401 || e.status === 404)) haltSession(e.message);
        else if (e instanceof ApiError && e.status === 403) kickOut();
        else setNetError((e as Error).message);
      } finally {
        setPending(false);
      }
    },
    [token, view, pending, feedback, halted, afterLockIn, haltSession, kickOut],
  );

  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  });

  // Local countdown display; the server keeps its own clock and has the final say on timeouts.
  useEffect(() => {
    if (phase !== 'playing' || feedback || !view?.question || halted) return;
    const t = setInterval(() => {
      const n = Date.now();
      setClock(n);
      if (n >= deadline && !pending && !retry) void submitRef.current({ chosenIdx: -1 });
    }, 250);
    return () => clearInterval(t);
  }, [phase, feedback, view, deadline, pending, retry, halted]);

  // Auto-retry a lost answer once online, backing off 1 s, 2 s, 4 s … 30 s (server down ≠ hammer it).
  useEffect(() => {
    if (!online || !retry?.network || pending || halted) return;
    const t = setTimeout(() => void submitRef.current(retry.payload, retry.questionId), Math.min(30_000, 1000 * 2 ** Math.max(0, retry.attempts - 1)));
    return () => clearTimeout(t);
  }, [online, retry, pending, halted]);

  // One sound per event.
  const lastSfx = useRef<number | null>(null);
  useEffect(() => {
    const ev = display?.event;
    if (!ev || ev.n === lastSfx.current) return;
    lastSfx.current = ev.n;
    play(ev.kind === 'blocked' || ev.kind === 'buff' ? 'skill' : ev.kind === 'ultimate' ? 'critical' : ev.kind === 'miss' ? 'wrong' : ev.kind);
  }, [display?.event]);

  const start = async () => {
    const toClass = classOpen && !autostart;
    if (toClass && !secure) {
      setNetError(INSECURE_CLASS_MESSAGE);
      return;
    }
    if (toClass && nameHint) {
      setNetError(nameHint);
      return;
    }
    initSfx(muted);
    initAudio();
    save('tc:profile', { nickname, avatar, anonymous });
    setStarting(true);
    setNetError(null);
    setClassNote(null);
    try {
      const res = await sessionApi.start({ battleId: battle.id, variant, nickname: playerName, avatar, studentKey: sid, castFlow: stepGame, tryArena: arenaTry && !toClass, tryBanhMi: banhMiTry && !toClass, ...{ tryFieldClaim: fieldTry && !toClass } });
      let first = res.view;
      if (toClass) {
        const j = await joinClass(res.token, playerName);
        if (j.ok) {
          setJoined({ view: j.view, meId: j.meId });
          // Now linked to the match: the server serves the class schedule (no question before the start).
          first = (await sessionApi.current(res.token)).view;
        } else if (j.status === 403) {
          // Asked to leave this match before: no way back in (the unused session just expires).
          setKickedOut(true);
          return;
        } else if (j.status === 404 || j.status === 409) {
          // Closed, ended or full meanwhile: play on alone, and say so.
          setClassNote(`${j.message} Em đang chơi luyện tập${isRace ? ' với bot' : ''}, điểm không tính vào trận lớp.`);
        } else {
          // A refused name, or no network: stay here (the unused session just expires).
          setNetError(j.message);
          return;
        }
      }
      save(tokenKey, res.token);
      setToken(res.token);
      setFinal(null);
      setFinalError(null);
      setBoard(null);
      setLoot(null);
      if (climbGame) setClimbBest(readClimbBest(load<unknown>(climbKey, null)));
      setBeats([]);
      setReviewMarks([]);
      setReviewLog({});
      setKitCard(true);
      applyView(first);
      setPhase('playing');
    } catch (e) {
      setNetError((e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  // U6 demo: no lobby, start right away (a timer, so React's dev double-mount cancels the first one).
  useEffect(() => {
    if (!autostart) return;
    const t = setTimeout(() => void start(), 0);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cast = async (skill: SkillId) => {
    if (!token || pending || feedback || halted) return;
    setPending(true);
    try {
      if (tapGate.current) await tapGate.current;
      const res = await sessionApi.cast(token, skill);
      setView(res.view);
      if (skill === 'freeze') {
        setFrozenUntil(wallClock() + 30_000);
        setDeadline((d) => d + 30_000);
      }
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 404)) haltSession(e.message);
      else if (e instanceof ApiError && e.status === 403) kickOut();
      else setNetError((e as Error).message);
    } finally {
      setPending(false);
    }
  };

  const toggleMute = () => {
    const m = !muted;
    setMutedState(m);
    setMuted(m);
    setSfxEnabled(!m);
  };

  const toggleMusic = () => {
    const on = !musicOn;
    setMusicOn(on);
    setMusicEnabled(on);
  };

  // Sound (WP2): the world's music and ambience while playing (weak phones: synthesized ambience),
  // music layers by mood (kayak: leading or 3 right in a row), music 8 dB down while a question is open.
  // Đua thuyền (12/12/2026) and Câu cá (13/12/2026) on the game kit play their own synthesized tunes
  // (kayak/kayakMusic.ts, fishing/fishMusic.ts): no world track under them, so two tunes never play at once.
  // Kéo co too (tug/tugMusic.ts, 14/12/2026): its world track (LofiLoop) played under the kit's tune.
  // Leo núi on the game kit (climb/climbMusic.ts, 15/12/2026): the same.
  useEffect(() => {
    if (phase !== 'playing' || !gamified || kayakGame || fishGame || tugGame || climbGame) return;
    setSoundPlace(world ?? 'menu', { lowPower: renderTier !== 'high' });
    return () => stopSound();
  }, [phase, gamified, world, renderTier, kayakGame, fishGame, tugGame, climbGame]);
  const moodRef = useRef({ leading: false, streak: 0 });
  const leading = !!race && race.playerPos > race.botPos;
  const streak = display?.combo ?? 0;
  useEffect(() => {
    moodRef.current = { leading, streak };
  }, [leading, streak]);
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => setMoodSignals(moodRef.current), 1000);
    return () => clearInterval(id);
  }, [phase]);
  const questionOpen = phase === 'playing' && !!question && !feedback;
  const router = useRouter();
  // Demo (U6): /student is the demo entry itself, so leaving goes back to its picker.
  const leave = () => (autostart?.onLeave ? autostart.onLeave() : router.push('/student'));
  /** Nút quay về (02/01/2027): an ordinary test asks first (LeaveDialog) while a question is open. */
  const [askLeave, setAskLeave] = useState(false);
  const classSession = view?.slot !== undefined;
  // A class game (step 2): the class room — waiting room, start, pause, end; in Đua thuyền its
  // scores (at most every ~2 s) also move the team boats.
  const classLive = useMatchLive(token, classSession && !kickedOut);
  const roomView = classLive?.snap?.view ?? joined?.view ?? null;
  const roomStatus = roomView?.status ?? null;
  const roomMeId = classLive?.snap?.me?.id ?? joined?.meId ?? null;
  const roomOffline = classLive?.snap?.link === 'offline';
  const liveNow = classLive?.now;
  // Asked to leave while playing: the roster says so (live, or at the next poll).
  const meKicked = !!roomMeId && !!roomView?.roster.some((p) => p.id === roomMeId && p.kicked);
  useEffect(() => {
    if (!meKicked || kickedOut) return;
    const t = setTimeout(kickOut, 0);
    return () => clearTimeout(t);
  }, [meKicked, kickedOut, kickOut]);
  useEffect(() => {
    serverNow.current = liveNow ?? (() => Date.now());
  });
  // The room changed (started, paused, resumed, "Thêm giờ"): fetch this student's question again.
  const roomKey = roomView ? `${roomView.status}:${roomView.time.startedAt ?? ''}:${roomView.time.extended}` : '';
  useEffect(() => {
    if (!token || !roomKey || phase !== 'playing' || !classSession) return;
    sessionApi.current(token).then((r) => applyView(r.view), () => undefined);
  }, [token, roomKey, phase, classSession, applyView]);
  // The tutor ended the match (or its time ran out): this student's game ends with it.
  useEffect(() => {
    if (!token || phase !== 'playing' || !classSession || kickedOut || !(roomStatus === 'ended' || view?.state.phase === 'result')) return;
    const t = setTimeout(() => void finish(token), 0);
    return () => clearTimeout(t);
  }, [token, phase, classSession, kickedOut, roomStatus, view?.state.phase, finish]);
  // Between two points of the class schedule the server serves no question: ask again when the next
  // point opens (and every few seconds while the match is paused or waits for the start).
  // On the server's clock (classTiming.nextPointWait): no fixed 1.5 s wait, so the 2nd and 3rd chốt
  // questions follow the reveal at once; "not yet" answers back off 0, 0.4, 1, 2, 3 s.
  const nextPointAt = classSession && phase === 'playing' && view && !view.question && !view.cast?.awaitingCast && !feedback && !halted ? (view.slot?.opensAt ?? 0) : null;
  const pointTries = useRef<{ at: number; n: number }>({ at: -1, n: 0 });
  const [pointRetry, setPointRetry] = useState(0);
  useEffect(() => {
    if (nextPointAt === null || !token) return;
    const tries = pointTries.current.at === nextPointAt ? pointTries.current.n : 0;
    const t = setTimeout(
      () =>
        sessionApi.current(token).then(
          (r) => {
            pointTries.current = { at: nextPointAt, n: r.view.question ? 0 : tries + 1 };
            applyView(r.view);
          },
          () => {
            // No answer (network): try again, backing off like a "not yet".
            pointTries.current = { at: nextPointAt, n: tries + 1 };
            setPointRetry((x) => x + 1);
          },
        ),
      nextPointWait(nextPointAt, serverNow.current(), tries),
    );
    return () => clearTimeout(t);
  }, [nextPointAt, token, view, applyView, pointRetry]);
  useEffect(() => (questionOpen ? holdDuck() : undefined), [questionOpen]);
  // U7: while playing, pulling down at the top of the page must not reload it (Chrome / Android).
  useEffect(() => {
    if (phase !== 'playing') return;
    const root = document.documentElement;
    const before = root.style.overscrollBehaviorY;
    root.style.overscrollBehaviorY = 'contain';
    return () => {
      root.style.overscrollBehaviorY = before;
    };
  }, [phase]);

  const openChest = () => {
    const item = rollGacha(Math.random());
    setLoot(item);
    save('tc:inventory', [...load<string[]>('tc:inventory', []), item.id]);
    play('loot');
  };

  // ---------- RENDER ----------
  const shell = gamified ? 'bg-slate-950 text-white' : 'bg-white text-slate-900';
  const card = gamified ? '!border-0 !border-l-4 !border-amber-300/70 bg-slate-900/85 backdrop-blur' : 'bg-slate-50 border-slate-200';
  const muted2 = gamified ? 'text-slate-400' : 'text-slate-500';
  const spiritBeast = !!display?.quests.find((q) => q.id === 'spirit_beast' && q.status === 'done');
  const score = final?.score ?? null;
  // Per-game wording (config/gameTerms): a game with its own story swaps "Boss", "HP" and the boss
  // profile's names in everything shown here. Display only: the engine text is not changed.
  const terms = termsFor(world);
  const termCtx: RelabelCtx = { bossNames: [boss.boss_name, boss.phase2_name], bossSkills: boss.boss_skills, quests: display?.quests ?? [] };
  const say = (text: string, tone?: FeedbackTone) => (terms ? relabel(text, terms, termCtx, tone) : text);
  const capFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  // Câu cá plays full screen on the game kit (games/fishing/FishingFight, 13/12/2026).
  const fishFull = fishGame && !!terms?.steps && phase === 'playing' && !!display;
  const kayakFull = kayakGame && phase === 'playing' && !!display;
  const climbFull = climbGame && phase === 'playing' && !!display;
  const tugFull = tugGame && phase === 'playing' && !!display;
  const raidFull = raidGame && phase === 'playing' && !!display;
  const arenaFull = arenaGame && phase === 'playing' && !!display;
  const banhMiFull = banhMiGame && phase === 'playing' && !!display;
  const fieldFull = fieldGame && phase === 'playing' && !!display;
  const fullScreen = fishFull || kayakFull || climbFull || tugFull || raidFull || arenaFull || banhMiFull || fieldFull;
  // The old mode stage brings its own "Rời trận" (ArenaHUD): no second way out on the top bar then.
  const modeHud = !isRace && gamified && !!world && world !== 'kayak_rush' && !(world === 'river_fishing' && terms?.steps) && !fishFull && !climbGame && !tugGame && !raidGame && !arenaGame && !banhMiGame && !fieldGame;
  const quizLeaveShown = phase === 'playing' && !fullScreen && !modeHud;
  // Leo núi: the server's climb, and whether it beat the best kept on this device.
  const climbDone = climbGame && final && !final.flagged ? (final.climb ?? null) : null;
  const climbRecord = !!climbDone && !classSession && isNewClimbBest(climbBest, climbDone);
  // Leo núi cả lớp: the class's mountain (aggregate only) and the student's rope team.
  const roomClimb = climbGame && classSession ? (roomView?.scores.climb ?? null) : null;
  const roomGroup = roomView?.roster.find((p) => p.id === roomMeId)?.grp ?? classLive?.snap?.me?.grp ?? null;
  const climbResult = climbGame && classSession && roomView?.result?.kind === 'class' ? (roomView.result.climb ?? null) : null;
  // The session stores the team for Đua thuyền only; Câu cá cả lớp: the class room's roster says it.
  const roomTeam = roomView?.roster.find((p) => p.id === roomMeId)?.team ?? null;
  const myTeam: TeamId | null = view?.team === 'A' || view?.team === 'B' ? view.team : roomTeam === 'A' || roomTeam === 'B' ? roomTeam : null;
  // Kéo co: the solo result (the server's), the class's rope (aggregate only) and the verdict.
  const tugDone = tugGame && final && !final.flagged && !classSession ? (final.tug ?? null) : null;
  const roomTug = tugGame && classSession ? (roomView?.scores.tug ?? null) : null;
  const tugResult = tugGame && classSession && roomView?.result?.kind === 'class' ? (roomView.result.tug ?? null) : null;
  const tugClassEnd = tugGame && classSession && roomStatus === 'ended' && tugResult
    ? tugResult.winner === 'draw'
      ? { icon: '🤝', title: 'Hai đội hoà nhau!' }
      : tugResult.winner === myTeam
        ? { icon: '🏆', title: `${TEAM_NAMES[tugResult.winner]} của em thắng!` }
        : { icon: '🪢', title: `${TEAM_NAMES[tugResult.winner]} thắng ván này` }
    : tugGame && classSession
      ? { icon: '🪢', title: 'Em đã kéo xong phần của mình!' }
      : null;
  // Đại chiến Boss: the solo result (the server's), the class's Boss (aggregate only) and the verdict.
  const raidDone = raidGame && final && !final.flagged && !classSession ? (final.raid ?? null) : null;
  // Câu cá alone (13/12/2026): how the match ended, once the server has graded it (the result's title
  // reads the same: the line snapped first, then Cá khủng landed, else it got away).
  const fishDone = fishGame && final && !final.flagged && final.score && !classSession ? gradedEnd({ defeat: view?.state.outcome === 'defeat', bossDefeated: final.score.bossDefeated }) : null;
  const roomRaid = raidGame && classSession ? (roomView?.scores.raid ?? null) : null;
  const raidResult = raidGame && classSession && roomView?.result?.kind === 'class' ? (roomView.result.raid ?? null) : null;
  const raidClassEnd = raidGame && classSession
    ? roomStatus === 'ended' && raidResult
      ? raidResult.result === 'win' ? RAID_RESULT.classWin : RAID_RESULT.classEscaped
      : RAID_RESULT.classDone
    : null;
  const raidEnd = raidDone ? (raidDone.result === 'win' ? RAID_RESULT.win : RAID_RESULT.escaped) : raidClassEnd;
  // Võ Đài's full result (01/01/2027): its own title and icon, no boss HP and no chest (the game has none).
  const arenaEnd = arenaGame && phase === 'result' && display?.arena ? (arenaResult(display.arena) ?? 'lost') : null;
  // Quán Bánh Mì (01/01/2027): the detail screen's title follows the shift, never the Boss words.
  const banhMiEnd = banhMiGame && phase === 'result' && display?.banhMi ? (display.banhMi.ending === 'won' ? 'won' : 'over') : null;
  // Cắm Cờ Đồng Làng (01/01/2027): the detail screen's title follows the field, never the Boss words.
  const fieldEnd = fieldGame && phase === 'result' && display?.fieldClaim ? (fieldClaimResult(display.fieldClaim) ?? 'lost') : null;
  const roomTeams = classSession && roomView ? teamLegs({ roster: roomView.roster, correct: roomView.scores.correct }) : null;
  // Câu cá cả lớp (round 2): the two teams' baskets and Cá khủng, from the class room's scores.
  const roomLake = fishGame && classSession && roomView ? lakeTeams({ roster: roomView.roster, correct: roomView.scores.correct }) : null;
  // Đua thuyền (round 1b) and Câu cá (round 2) in a class match: the result screen tells the team's
  // result, no bot and no Cá khủng of one's own.
  const classRace = (isRace || fishGame) && classSession && roomView ? (() => {
    const standings = classStandings(standingRowsOf(roomView));
    const ended = roomStatus === 'ended';
    const verdict = roomView.result?.kind === 'class' ? roomView.result.winner : null;
    const winner = ended && (verdict === 'A' || verdict === 'B' || verdict === 'draw') ? verdict : standings.leader;
    const team = standings.teams?.find((t) => t.team === myTeam) ?? null;
    // Cá khủng of the student's team: the server's count once the match is over.
    const serverFish = myTeam && roomView.result?.kind === 'class' ? roomView.result.bigFish?.[myTeam] : undefined;
    const bigFish = fishGame && team ? (serverFish ?? bigFishOf(team.meanCorrect).caught) : null;
    return { ...classTeamOutcome(myTeam, standings.teams ? winner : null, ended, fishGame ? '🎣' : '🛶'), team, bigFish };
  })() : null;
  // The waiting screen of Đua thuyền / Câu cá (owner, 05/12/2026): the game's own name, scene and
  // button; no Boss, "Battle" or theme name. Other battles keep the Boss lobby.
  const lobbyGame = kayakGame ? 'kayak_rush' : fishGame ? 'river_fishing' : climbGame ? 'mountain_climb' : tugGame ? 'tug_of_war' : raidGame ? 'boss_raid' : null;
  const lobbyLook = lobbyGame === 'boss_raid'
    ? { name: '🐯 Đại chiến Boss', unit: 'câu', note: classOpen ? 'Cả lớp chung sức đánh Hổ Ba Mươi, con hổ đã cướp mất bài học. Mỗi câu đúng đánh 10, đúng 3 câu liền trở lên đánh 15. Sai không bị trừ gì. Hạ Hổ Ba Mươi trước khi hết giờ là cả lớp thắng.' : `Mỗi câu đúng đánh Hổ Ba Mươi 10, đúng 3 câu liền trở lên đánh 15. Sai không bị trừ gì. Hổ Ba Mươi có ${raidSoloHp(battle.totalQuestions)} máu: hạ nó trước khi hết câu là thắng.`, cta: '🐯 Vào đánh Boss' }
    : lobbyGame === 'tug_of_war'
    ? { name: '🪢 Kéo co', unit: 'câu', note: classOpen ? 'Cả lớp chia hai đội kéo co: mỗi câu đúng kéo dây về phía đội em. Sai không bị kéo ngược. Đội kéo bằng số câu đúng trung bình mỗi bạn, nên đội đông không được lợi. Dây qua vạch thì đội đó thắng ngay.' : `Mỗi câu đúng kéo dây về phía em một nấc, máy (${levelLabel(config.level).split(' · ')[0]}) cũng kéo theo câu trả lời của nó. Sai không bị kéo ngược. Kéo dây qua vạch (${tugSoloLine(battle.totalQuestions)} nấc) là thắng ngay.`, cta: '🪢 Bắt đầu kéo' }
    : lobbyGame === 'mountain_climb'
    ? { name: '⛰️ Leo núi', unit: 'câu', note: classOpen ? 'Cả lớp leo chung một ngọn núi theo đội: mỗi câu đúng leo một bậc, đúng liền từ câu thứ ba leo hai bậc. Sai chỉ đứng yên, không bị rơi. Đội có số bậc trung bình mỗi bạn cao nhất thắng.' : `Mỗi câu đúng leo một bậc, đúng liền từ câu thứ ba leo hai bậc. Sai chỉ đứng yên, không bị rơi. ${climbBest ? `Kỷ lục của em: ${climbBest.steps}/${mountainHeight(battle.totalQuestions)} bậc.` : 'Lên đỉnh để lập kỷ lục đầu tiên!'}`, cta: '⛰️ Bắt đầu leo' }
    : lobbyGame === 'kayak_rush'
    ? { name: '🛶 Đua thuyền', unit: 'chặng', note: classOpen ? 'Hai đội đua nhau: thuyền mỗi đội đi theo số câu đúng trung bình của các bạn trong đội.' : 'Mỗi câu đúng là một chặng chèo. Về đích trước thuyền Bot là thắng.', cta: '🛶 Xuất phát' }
    : { name: '🎣 Câu cá', unit: 'câu', note: classOpen ? 'Hai đội câu chung một khúc sông: mỗi câu đúng thêm một con cá vào giỏ của đội. Cả đội cùng câu Cá khủng.' : 'Mỗi câu đúng kéo một con cá vào giỏ. Trả lời tốt để câu được Cá khủng.', cta: '🎣 Ra hồ câu cá' };

  // The lobby's class notes and the student's name (the usual lobby, and the Boss's kit lobby).
  const lobbyNotes = (
    <>
      {classOpen && !secure && (
        <p role="alert" data-insecure className="border-l-4 border-rose-400 bg-rose-400/10 px-4 py-3 text-sm font-bold text-rose-100">
          {INSECURE_CLASS_MESSAGE}
        </p>
      )}
      {classInfo && (secure || !classOpen) && (
        <p data-class-open={classOpen ? classInfo.status : 'none'} className={`border-l-4 px-4 py-3 text-sm ${classOpen ? 'border-emerald-400 bg-emerald-400/10 font-bold' : `border-slate-500 ${muted2}`}`}>
          {!classOpen
            ? `Chưa có trận lớp đang mở: em chơi luyện tập${isRace ? ' với bot' : ''}.`
            : classInfo.status === 'lobby'
              ? `Lớp đang mở trận chung${classInfo.minutes ? ` ${classInfo.minutes} phút` : ''}. Vào phòng chờ rồi đợi gia sư bắt đầu.`
              : 'Trận lớp đang diễn ra. Em vào muộn vẫn được chơi tiếp cùng lớp.'}
        </p>
      )}
    </>
  );
  const lobbyIdentity = account ? (
    <div className="space-y-2" data-account>
      <div className="text-sm font-semibold">Tên của em</div>
      <p className="border-l-4 border-emerald-400 bg-emerald-400/10 px-4 py-3 text-sm">
        Em đang đăng nhập: <span className="font-extrabold">{account.nickname}</span>{account.className ? ` · lớp ${account.className}` : ''}. Kết quả trận này được lưu cho em.
      </p>
      <button type="button" onClick={() => { setSwitching(true); void switchStudent(null); }} disabled={switching} className={`min-h-11 text-sm underline ${muted2}`}>
        Không phải {account.nickname}? Đăng xuất
      </button>
    </div>
  ) : (
    <div className="space-y-2">
      <label className="text-sm font-semibold" htmlFor="nick">{classOpen ? 'Tên của em' : 'Nickname'}</label>
      <input id="nick" value={nickname} onChange={(e) => { setNickname(e.target.value.slice(0, 24)); setNetError(null); }} disabled={anonymous && !classOpen} aria-describedby="nick-hint" aria-invalid={!!nameHint && nickname.trim() !== ''} autoComplete="off" className={`w-full rounded-xl px-4 py-3 border focus:outline-none focus:border-blue-500 ${gamified ? 'bg-slate-950 border-slate-700' : 'bg-white border-slate-300'} disabled:opacity-50`} />
      <p id="nick-hint" className={`text-xs ${muted2}`}>Chỉ dùng tên gọi, không ghi họ tên đầy đủ.</p>
      {classOpen ? (
        prefs.profile && (
          <button type="button" onClick={() => { setSwitching(true); void switchStudent(null); }} disabled={switching} className={`min-h-11 text-sm underline ${muted2}`}>
            Không phải {prefs.profile.nickname}? Đổi người
          </button>
        )
      ) : (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
          Hide my name on the leaderboard
        </label>
      )}
    </div>
  );

  // Cờ vua (PR 4c): its own screen from the start to the result (board, questions and bot through the server).
  if (chessGame) return <ChessServerMatch battleId={battle.id} variant={variant} nickname={playerName} avatar={avatar} studentKey={sid} muted={muted} onToggleMute={toggleMute} autostart={autostart} />;

  return (
    <div className={`tc-protected relative isolate min-h-screen ${shell} px-4 py-5 md:p-8 font-sans ${phase !== 'lobby' ? 'select-none [-webkit-touch-callout:none]' : ''}`}>
      {gamified && (
        <>
          {!fishGame && <Scenery id={config.scenario} className="fixed inset-0 -z-10 h-full w-full opacity-50" />}
          <div aria-hidden className="fixed inset-0 -z-10 bg-gradient-to-b from-slate-950/60 via-slate-950/75 to-slate-950/90" />
        </>
      )}
      {phase !== 'lobby' && <Watermark tutorName={battle.tutorName} classCode={battle.classCode} studentId={sid.slice(0, 8)} dark={gamified} />}
      {kickedOut && (
        <div className="fixed inset-0 z-[95] grid place-items-center bg-slate-950/90 px-4">
          <section role="alertdialog" aria-modal="true" aria-labelledby="kicked-title" aria-describedby="kicked-text" className="w-full max-w-sm border-l-4 border-rose-400 bg-slate-900 p-5 text-white shadow-[6px_6px_0_rgb(0_0_0/.45)] space-y-3">
            <h2 id="kicked-title" className="font-display text-xl font-extrabold">🚪 Em đã ra khỏi phòng</h2>
            <p id="kicked-text" className="text-sm text-slate-200">{KICKED_MESSAGE}</p>
            <p className="text-xs text-slate-400">Phần em đã chơi vẫn được giữ.</p>
            <button autoFocus onClick={() => router.push('/student/play?out=1')} className="tc-sticker w-full !bg-amber-300">Về màn nhập mã</button>
          </section>
        </div>
      )}
      {/* Class match: the waiting room until the tutor starts, then a banner while paused / offline */}
      {phase === 'playing' && classSession && roomStatus === 'lobby' && (
        <ClassLobby
          title={battle.topic}
          name={playerName}
          avatar={avatar}
          roster={roomView?.roster ?? []}
          meId={roomMeId}
          minutes={roomView ? matchMinutesOf(roomView.time) : (classInfo?.minutes ?? null)}
          offline={roomOffline}
          insecure={!secure}
          switching={switching}
          onSwitch={() => {
            setSwitching(true);
            void switchStudent(token);
          }}
          onLeave={leave}
        />
      )}
      {phase === 'playing' && classSession && roomStatus !== 'lobby' && <ClassStatusBar paused={roomStatus === 'paused'} offline={roomOffline} />}
      {classNote && phase === 'playing' && (
        <p role="status" className="fixed inset-x-0 top-0 z-[75] mx-auto max-w-md border-l-4 border-sky-400 bg-slate-900 px-4 py-2.5 text-sm font-bold text-sky-100 shadow-[4px_4px_0_rgb(0_0_0/.4)]">
          {classNote}{' '}
          <button type="button" onClick={() => setClassNote(null)} className="underline">Đã hiểu</button>
        </p>
      )}
      {guardToast && (
        <div role="status" className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-800 text-white text-sm font-bold flex items-center gap-2 shadow-xl">
          <Lock className="w-4 h-4" /> Nội dung đề thi được bảo vệ bản quyền
        </div>
      )}
      <div className="max-w-3xl mx-auto space-y-4 relative">
        {/* Top bar */}
        <div className={`border rounded-2xl p-3 flex items-center justify-between gap-2 ${card}`}>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-2xl">{avatar}</span>
            <div className="min-w-0">
              <div className="font-bold text-sm truncate">{playerName}</div>
              <div className={`text-xs truncate ${muted2}`}>
                {battle.topic}
                {variant ? ` · Code ${variant}` : ''}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!online && (
              <span className="flex items-center gap-1 text-xs text-amber-500 font-semibold">
                <WifiOff className="w-3.5 h-3.5" /> Offline
              </span>
            )}
            {gamified && (
              <button onClick={toggleMusic} aria-pressed={musicOn} aria-label={musicOn ? 'Tắt nhạc' : 'Bật nhạc'} title={musicOn ? 'Tắt nhạc' : 'Bật nhạc'} className={`relative grid place-items-center p-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded-xl border border-slate-700 hover:bg-slate-800 ${musicOn ? '' : 'text-slate-500'}`}>
                <Music className="w-4 h-4" />
                {!musicOn && <span aria-hidden className="absolute left-1/2 top-1/2 h-0.5 w-5 -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-current" />}
              </button>
            )}
            <button onClick={toggleMute} aria-pressed={!muted} aria-label={muted ? 'Bật hiệu ứng âm thanh' : 'Tắt hiệu ứng âm thanh'} title={muted ? 'Bật hiệu ứng' : 'Tắt hiệu ứng'} className={`grid place-items-center p-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded-xl border ${gamified ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            {quizLeaveShown && (
              <button type="button" onClick={() => setAskLeave(true)} aria-label="Thoát bài, về Góc học sinh" className={`flex min-h-12 items-center gap-1.5 rounded-xl border px-3 text-sm font-bold ${gamified ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`} data-quiz-leave>
                <LogOut className="w-4 h-4" aria-hidden /> Thoát
              </button>
            )}
          </div>
        </div>
        {/* LeaveDialog is absolute inset-0: a fixed box covers the whole screen, however far the page scrolled. */}
        {askLeave && quizLeaveShown && (
          <div className="fixed inset-0 z-[60] m-0 text-white" data-quiz-leave-dialog>
            <LeaveDialog title={QUIZ_LEAVE_TITLE} body={QUIZ_LEAVE_BODY} idPrefix="quiz" onStay={() => setAskLeave(false)} onLeave={leave} />
          </div>
        )}

        {/* Demo (U6): opening the game, or the reason it did not open */}
        {phase === 'lobby' && autostart && (
          <div className={`border rounded-2xl p-6 text-center space-y-3 ${card}`}>
            {netError ? (
              <>
                <p role="alert" className="text-sm text-rose-400">{netError}</p>
                <button onClick={start} disabled={starting} className="tc-sticker mx-auto !py-2.5 !text-sm">Thử lại</button>
              </>
            ) : (
              <p className="flex items-center justify-center gap-2 font-bold"><Loader2 className="w-5 h-5 animate-spin" /> Đang mở game…</p>
            )}
          </div>
        )}

        {/* Lobby */}
        {phase === 'lobby' && !autostart && arenaGame && (
          <ArenaLobby
            classOpen={classOpen}
            level={{ id: config.level ?? 0, label: levelLabel(config.level).split(' · ')[0], note: levelLabel(config.level).split(' · ')[1] ?? 'Gia sư đã chọn' }}
            heroId={raidHero}
            onHero={pickRaidHero}
            extra={
              <div className="space-y-3 text-white [&_input]:text-base">
                {lobbyNotes}
                {lobbyIdentity}
                {netError && <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100 ring-1 ring-rose-400/60">{netError}</p>}
              </div>
            }
            busy={starting}
            onStart={() => void start()}
            onLeave={leave}
            music={musicOn}
            onToggleMusic={toggleMusic}
            muted={muted}
            onToggleMute={toggleMute}
          />
        )}
        {phase === 'lobby' && !autostart && raidGame && (
          <BossLobby
            classMatch={classOpen}
            hp={raidSoloHp(battle.totalQuestions)}
            questions={battle.totalQuestions}
            minutes={config.durationMinutes}
            level={{ id: config.level ?? 0, label: levelLabel(config.level).split(' · ')[0], note: levelLabel(config.level).split(' · ')[1] ?? 'Gia sư đã chọn' }}
            heroId={raidHero}
            onHero={pickRaidHero}
            extra={
              <div className="space-y-3 text-white [&_input]:text-base" data-lobby="boss_raid">
                {lobbyNotes}
                {lobbyIdentity}
                {netError && <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100 ring-1 ring-rose-400/60">{netError}</p>}
              </div>
            }
            startLabel={classOpen ? (classInfo?.status === 'lobby' ? 'Vào phòng chờ' : 'Vào trận lớp') : 'Vào đánh Boss'}
            busy={starting}
            onStart={() => void start()}
            onLeave={leave}
            music={musicOn}
            onToggleMusic={toggleMusic}
            muted={muted}
            onToggleMute={toggleMute}
          />
        )}
        {phase === 'lobby' && !autostart && tugGame && (
          <TugLobby
            classMatch={classOpen}
            line={tugSoloLine(battle.totalQuestions)}
            questions={battle.totalQuestions}
            minutes={config.durationMinutes}
            level={{ id: config.level ?? 0, label: levelLabel(config.level).split(' · ')[0], note: levelLabel(config.level).split(' · ')[1] ?? 'Gia sư đã chọn' }}
            heroId={raidHero}
            foeId={tugFoe}
            onHero={pickRaidHero}
            extra={
              <div className="space-y-3 text-white [&_input]:text-base" data-lobby="tug_of_war">
                {lobbyNotes}
                {lobbyIdentity}
                {netError && <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100 ring-1 ring-rose-400/60">{netError}</p>}
              </div>
            }
            startLabel={classOpen ? (classInfo?.status === 'lobby' ? 'Vào phòng chờ' : 'Vào trận lớp') : 'Bắt đầu kéo'}
            busy={starting}
            onStart={() => void start()}
            onLeave={leave}
            music={musicOn}
            onToggleMusic={toggleMusic}
            muted={muted}
            onToggleMute={toggleMute}
          />
        )}
        {phase === 'lobby' && !autostart && climbGame && (
          <ClimbLobby
            classMatch={classOpen}
            height={mountainHeight(battle.totalQuestions)}
            questions={battle.totalQuestions}
            minutes={config.durationMinutes}
            level={{ id: config.level ?? 0, label: levelLabel(config.level).split(' · ')[0], note: levelLabel(config.level).split(' · ')[1] ?? 'Gia sư đã chọn' }}
            best={climbBest?.steps ?? null}
            heroId={raidHero}
            onHero={pickRaidHero}
            extra={
              <div className="space-y-3 text-white [&_input]:text-base" data-lobby="mountain_climb">
                {lobbyNotes}
                {lobbyIdentity}
                {netError && <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100 ring-1 ring-rose-400/60">{netError}</p>}
              </div>
            }
            startLabel={classOpen ? (classInfo?.status === 'lobby' ? 'Vào phòng chờ' : 'Vào trận lớp') : 'Bắt đầu leo'}
            busy={starting}
            onStart={() => void start()}
            onLeave={leave}
            music={musicOn}
            onToggleMusic={toggleMusic}
            muted={muted}
            onToggleMute={toggleMute}
          />
        )}
        {phase === 'lobby' && !autostart && kayakGame && (
          <KayakLobby
            classMatch={classOpen}
            questions={battle.totalQuestions}
            minutes={config.durationMinutes}
            level={{ id: config.level ?? 0, label: levelLabel(config.level).split(' · ')[0], note: levelLabel(config.level).split(' · ')[1] ?? 'Gia sư đã chọn' }}
            heroId={raidHero}
            foeId={tugFoe}
            onHero={pickRaidHero}
            extra={
              <div className="space-y-3 text-white [&_input]:text-base" data-lobby="kayak_rush">
                {lobbyNotes}
                {lobbyIdentity}
                {netError && <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100 ring-1 ring-rose-400/60">{netError}</p>}
              </div>
            }
            startLabel={classOpen ? (classInfo?.status === 'lobby' ? 'Vào phòng chờ' : 'Vào trận lớp') : 'Xuất phát'}
            busy={starting}
            onStart={() => void start()}
            onLeave={leave}
            music={musicOn}
            onToggleMusic={toggleMusic}
            muted={muted}
            onToggleMute={toggleMute}
          />
        )}
        {phase === 'lobby' && !autostart && fishGame && (
          <FishingLobby
            classMatch={classOpen}
            questions={battle.totalQuestions}
            minutes={config.durationMinutes}
            level={{ id: config.level ?? 0, label: levelLabel(config.level).split(' · ')[0], note: levelLabel(config.level).split(' · ')[1] ?? 'Gia sư đã chọn' }}
            heroId={raidHero}
            onHero={pickRaidHero}
            extra={
              <div className="space-y-3 text-white [&_input]:text-base" data-lobby="river_fishing">
                {lobbyNotes}
                {lobbyIdentity}
                {netError && <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100 ring-1 ring-rose-400/60">{netError}</p>}
              </div>
            }
            startLabel={classOpen ? (classInfo?.status === 'lobby' ? 'Vào phòng chờ' : 'Vào trận lớp') : 'Ra bến câu'}
            busy={starting}
            onStart={() => void start()}
            onLeave={leave}
            music={musicOn}
            onToggleMusic={toggleMusic}
            muted={muted}
            onToggleMute={toggleMute}
          />
        )}
        {phase === 'lobby' && !autostart && banhMiGame && (
          <BanhMiLobby
            level={{ id: config.level ?? 0, label: levelLabel(config.level).split(' · ')[0], note: levelLabel(config.level).split(' · ')[1] ?? 'Gia sư đã chọn' }}
            heroId={raidHero}
            onHero={pickRaidHero}
            extra={
              <div className="space-y-3 text-white [&_input]:text-base">
                {lobbyNotes}
                {lobbyIdentity}
                {netError && <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100 ring-1 ring-rose-400/60">{netError}</p>}
              </div>
            }
            busy={starting}
            onStart={() => void start()}
            onLeave={leave}
            music={musicOn}
            onToggleMusic={toggleMusic}
            muted={muted}
            onToggleMute={toggleMute}
          />
        )}
        {phase === 'lobby' && !autostart && fieldGame && (
          <FieldClaimLobby
            level={{ id: config.level ?? 0, label: levelLabel(config.level).split(' · ')[0], note: levelLabel(config.level).split(' · ')[1] ?? 'Gia sư đã chọn' }}
            minutes={fieldTry ? FIELD_TRY_MINUTES : fieldClaimMinutes((config as { fieldMinutes?: unknown }).fieldMinutes)}
            heroId={raidHero}
            onHero={pickRaidHero}
            extra={
              <div className="space-y-3 text-white [&_input]:text-base">
                {lobbyNotes}
                {lobbyIdentity}
                {netError && <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100 ring-1 ring-rose-400/60">{netError}</p>}
              </div>
            }
            busy={starting}
            onStart={() => void start()}
            onLeave={leave}
            music={musicOn}
            onToggleMusic={toggleMusic}
            muted={muted}
            onToggleMute={toggleMute}
          />
        )}
        {phase === 'lobby' && !autostart && !raidGame && !tugGame && !kayakGame && !fishGame && !climbGame && !arenaGame && !banhMiGame && !fieldGame && (
          <div className={`border rounded-2xl p-6 space-y-5 ${card}`} data-lobby={lobbyGame ?? (gamified ? 'boss' : 'standard')}>
            {lobbyGame ? (
              <>
                <GameScenePreview game={lobbyGame} hero={{ avatar }} legs={battle.totalQuestions} classMatch={classOpen} className="rounded-xl border-2 border-slate-700" />
                <div>
                  <h1 className="text-2xl font-extrabold">{lobbyLook.name}</h1>
                  <p className={`text-sm mt-1 ${muted2}`}>{battle.totalQuestions} {lobbyLook.unit} · ~{config.durationMinutes} phút · Mức {levelLabel(config.level)}</p>
                  <p className="text-sm mt-2">{lobbyLook.note}</p>
                </div>
              </>
            ) : (
              <>
                {gamified && (
                  <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-full border-[3px] border-amber-300 shadow-[4px_4px_0_rgb(0_0_0/.5)]"><Scenery id={config.scenario} className="h-full w-full" /></div>
                )}
                <div>
                  <div className={`text-xs font-bold uppercase tracking-wider ${gamified ? 'text-blue-400' : 'text-blue-600'}`}>
                    {scenario.name} · {scenario.style}
                  </div>
                  <h1 className="text-2xl font-extrabold mt-1">{gamified ? boss.map_name : 'Academic Test'}</h1>
                  {gamified && (
                    <p className="text-sm font-bold text-rose-400 mt-1">{terms ? `${terms.bossEmoji} ${terms.boss}` : `👹 Boss: ${boss.boss_name}`}</p>
                  )}
                  <p className={`text-sm mt-1 ${muted2}`}>
                    {battle.totalQuestions} questions · ~{config.durationMinutes} min
                    {gamified ? ` · ${terms ? capFirst(terms.bossHp) : 'Boss HP'} ${scaling.bossHp.toLocaleString('en-US')}` : ''}
                    {` · Mức ${levelLabel(config.level)}`}
                  </p>
                </div>
              </>
            )}

            {lobbyNotes}

            {lobbyIdentity}

            <div className="space-y-2">
              <div className="text-sm font-semibold">Pet avatar</div>
              <div className="flex flex-wrap gap-2">
                {PETS.map((p) => (
                  <button key={p} onClick={() => setAvatar(p)} aria-label={`Avatar ${p}`} className={`w-11 h-11 text-2xl rounded-xl border ${avatar === p ? 'border-blue-500 ring-2 ring-blue-500' : gamified ? 'border-slate-700' : 'border-slate-300'}`}>
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <button onClick={start} disabled={starting} className="tc-sticker w-full !py-4 !text-lg disabled:opacity-60 disabled:pointer-events-none">
              {starting && <Loader2 className="w-5 h-5 animate-spin" />} {classOpen ? (classInfo?.status === 'lobby' ? 'Vào phòng chờ' : 'Vào trận lớp') : lobbyGame ? lobbyLook.cta : gamified ? '⚔️ Enter Battle' : 'Start Test'}
            </button>
            {netError && <p role="alert" className="text-sm text-rose-400">{netError}</p>}
            <button type="button" onClick={leave} className={`mx-auto flex min-h-12 items-center px-3 text-base font-semibold underline underline-offset-4 ${muted2}`} data-lobby-leave>
              {STUDENT_HOME_LABEL}
            </button>
          </div>
        )}

        {/* Battle scene — stays mounted into the result screen so the boss break + chest drop can play */}
        {isRace && race && phase !== 'lobby' && display && !kayakGame && (
          <RaceTrack
            heroAvatar={avatar}
            heroThumb={autostart?.thumb}
            heroThumbBust={autostart?.thumbBust}
            heroName={playerName}
            playerPos={race.playerPos}
            botPos={race.botPos}
            playerCorrect={race.playerCorrect}
            botCorrect={race.botCorrect}
            answered={display.answers.length}
            total={race.total}
            botName={`Bot ${levelLabel(config.level)}`}
            finished={phase === 'result'}
            teamName={!autostart && view?.team ? TEAM_NAMES[view.team] : null}
            teamTone={view?.team ?? null}
          />
        )}
        {/* Đua thuyền: the river again on the result screen (play itself is full screen) */}
        {kayakGame && phase === 'result' && display && race && (() => {
          const meLegs = final?.race?.playerDistance ?? race.playerCorrect;
          const other: TeamId = myTeam === 'B' ? 'A' : 'B';
          const teamLegsOf = (t: TeamId) => board?.teams?.teams.find((x) => x.team === t)?.distance ?? roomTeams?.[t].legs ?? 0;
          const foeLegs = classSession ? teamLegsOf(other) : (final?.race?.botDistance ?? botFinal);
          const verdict = classSession ? (roomStatus === 'ended' && roomView?.result?.kind === 'class' ? (roomView.result.winner === 'draw' ? 'draw' : roomView.result.winner === myTeam ? 'win' : 'lose') : null) : (final?.race?.result ?? null);
          const poses = verdict === 'win' ? { me: 'finish', foe: 'lose' } as const : verdict === 'lose' ? { me: 'lose', foe: 'finish' } as const : { me: 'idle', foe: 'idle' } as const;
          return (
            <div className="relative h-64 overflow-hidden rounded-2xl ring-1 ring-sky-500/30 sm:h-80" data-race-result={verdict ?? 'live'}>
              <KayakBackdrop heroId={raidHero} foeId={tugFoe} poses={poses} me={classSession && myTeam ? teamLegsOf(myTeam) : meLegs} foe={foeLegs} total={race.total} />
            </div>
          );
        })()}
        {/* Đua thuyền alone (12/12/2026): the kit's result card first (stars, right answers, time) */}
        {kayakGame && phase === 'result' && display && race && !classSession && kitCard && (
          <KayakResult
            heroId={raidHero}
            foeId={tugFoe}
            result={final && !final.flagged ? (final.race?.result ?? null) : null}
            me={final?.race?.playerDistance ?? display.correct}
            foe={final?.race?.botDistance ?? botFinal}
            correct={display.correct}
            answered={display.answers.length}
            total={view?.totalQuestions ?? battle.totalQuestions}
            timeMs={display.answers.reduce((t, a) => t + Math.max(0, a.timeMs || 0), 0)}
            best={display.maxCombo ?? 0}
            onAgain={final && !final.flagged && showRetry({ allowRetry: scenario.allowRetry, demo: isDemoBattleId(battle.id), classMatch: false }) ? () => void start() : null}
            onDetails={() => setKitCard(false)}
            onExit={leave}
            note={
              finalError ? (
                <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Chưa gửi được kết quả. Bấm “{KAYAK_RESULT.details}” để nộp lại.</p>
              ) : final?.flagged ? (
                <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Kết quả không được ghi nhận. Bấm “{KAYAK_RESULT.details}” để xem lý do.</p>
              ) : !final ? (
                <p role="status" className="flex items-center justify-center gap-2 text-sm text-slate-200"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Máy chủ đang chấm điểm…</p>
              ) : null
            }
          />
        )}
        {/* Leo núi: the mountain again on the result screen (play itself is full screen) */}
        {climbGame && phase === 'result' && display && (() => {
          // The server's mountain: the stored climb, else the class mountain ("Thêm giờ" keeps it).
          const h = climbDone?.height ?? view?.climbHeight ?? mountainHeight(view?.totalQuestions ?? battle.totalQuestions);
          const steps = Math.min(h, climbDone?.steps ?? display.climb?.steps ?? 0);
          return (
            <div className="relative h-72 overflow-hidden rounded-2xl ring-1 ring-sky-500/30 sm:h-80" data-climb-result="">
              <ClimbBackdrop heroId={raidHero} steps={steps} height={h} best={classSession ? null : (climbBest?.steps ?? null)} marks={roomClimb ? climbMarks(climbResult?.board ?? roomClimb, roomGroup) : undefined} pose={h > 0 && steps >= h ? 'summit' : 'idle'} />
            </div>
          );
        })()}
        {/* Leo núi alone on the game kit (15/12/2026): the kit's result card first (stars, right answers, time) */}
        {climbGame && phase === 'result' && display && !classSession && kitCard && (() => {
          const h = climbDone?.height ?? view?.climbHeight ?? mountainHeight(view?.totalQuestions ?? battle.totalQuestions);
          const steps = Math.min(h, climbDone?.steps ?? display.climb?.steps ?? 0);
          return (
            <ClimbResult
              heroId={raidHero}
              steps={steps}
              height={h}
              bestBefore={climbBest?.steps ?? null}
              record={climbRecord}
              correct={display.correct}
              answered={display.answers.length}
              total={view?.totalQuestions ?? battle.totalQuestions}
              timeMs={display.answers.reduce((t, a) => t + Math.max(0, a.timeMs || 0), 0)}
              bestStreak={climbDone?.bestStreak ?? display.maxCombo ?? 0}
              onAgain={final && !final.flagged && showRetry({ allowRetry: scenario.allowRetry, demo: isDemoBattleId(battle.id), classMatch: false }) ? () => void start() : null}
              onDetails={() => setKitCard(false)}
              onExit={leave}
              note={
                finalError ? (
                  <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Chưa gửi được kết quả. Bấm “{CLIMB_RESULT.details}” để nộp lại.</p>
                ) : final?.flagged ? (
                  <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Kết quả không được ghi nhận. Bấm “{CLIMB_RESULT.details}” để xem lý do.</p>
                ) : !final ? (
                  <p role="status" className="flex items-center justify-center gap-2 text-sm text-slate-200"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Máy chủ đang chấm điểm…</p>
                ) : null
              }
            />
          );
        })()}
        {/* Kéo co: the field again on the result screen (play itself is full screen) */}
        {tugGame && phase === 'result' && display && (() => {
          const p = display.tug;
          const board = tugResult?.board ?? roomTug;
          const lean = classSession ? classLean(board, myTeam) : tugDone ? tugDone.rope / Math.max(1, tugDone.line) : p ? p.rope / Math.max(1, p.line) : 0;
          const outcome = classSession
            ? roomStatus === 'ended' && tugResult ? (tugResult.winner === 'draw' ? 'draw' : tugResult.winner === myTeam ? 'win' : 'lose') : null
            : tugDone ? tugDone.result : p?.winner ? (p.winner === 'me' ? 'win' : 'lose') : null;
          const poses = outcome === 'win' ? { me: 'win', foe: 'lose' } as const : outcome === 'lose' ? { me: 'lose', foe: 'win' } as const : { me: 'idle', foe: 'idle' } as const;
          return (
            <div className="relative h-64 overflow-hidden rounded-2xl ring-1 ring-emerald-500/30 sm:h-80" data-tug-result={outcome ?? 'live'}>
              <TugBackdrop heroId={raidHero} foeId={tugFoe} poses={poses} lean={lean} />
            </div>
          );
        })()}
        {/* Kéo co alone (11/12/2026): the kit's result card first (stars, right answers, time) */}
        {tugGame && phase === 'result' && display && !classSession && kitCard && (() => {
          const p = display.tug;
          const answered = display.answers.length;
          const result = tugDone ? tugDone.result : p?.winner === 'me' ? 'win' : p?.winner === 'bot' ? 'lose' : p && p.rope > 0 ? 'win' : p && p.rope < 0 ? 'lose' : 'draw';
          const lean = tugDone ? tugDone.rope / Math.max(1, tugDone.line) : p ? p.rope / Math.max(1, p.line) : 0;
          return (
            <TugResult
              heroId={raidHero}
              foeId={tugFoe}
              result={result}
              lean={lean}
              correct={display.correct}
              answered={answered}
              total={view?.totalQuestions ?? battle.totalQuestions}
              timeMs={display.answers.reduce((t, a) => t + Math.max(0, a.timeMs || 0), 0)}
              best={display.maxCombo ?? 0}
              onAgain={final && !final.flagged && showRetry({ allowRetry: scenario.allowRetry, demo: isDemoBattleId(battle.id), classMatch: false }) ? () => void start() : null}
              onDetails={() => setKitCard(false)}
              onExit={leave}
              note={
                finalError ? (
                  <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Chưa gửi được kết quả. Bấm “{TUG_RESULT.details}” để nộp lại.</p>
                ) : final?.flagged ? (
                  <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Kết quả không được ghi nhận. Bấm “{TUG_RESULT.details}” để xem lý do.</p>
                ) : !final ? (
                  <p role="status" className="flex items-center justify-center gap-2 text-sm text-slate-200"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Máy chủ đang chấm điểm…</p>
                ) : null
              }
            />
          );
        })()}
        {/* Câu cá alone (13/12/2026): the kit's result card first (stars, right answers, time) */}
        {banhMiGame && phase === 'result' && display?.banhMi && !classSession && kitCard && (
          <BanhMiResultCard
            shift={display.banhMi}
            timeMs={display.answers.reduce((t, a) => t + Math.max(0, a.timeMs || 0), 0)}
            onAgain={final && !final.flagged && showRetry({ allowRetry: scenario.allowRetry, demo: isDemoBattleId(battle.id), classMatch: false }) ? () => void start() : null}
            onDetails={() => setKitCard(false)}
            {...(autostart?.leaveLabel ? { onLeave: leave, leaveLabel: autostart.leaveLabel, music: musicOn, onToggleMusic: toggleMusic, muted, onToggleMute: toggleMute } : {})}
            onExit={autostart?.leaveLabel ? undefined : leave}
            note={
              finalError ? (
                <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Chưa gửi được kết quả. Bấm “Xem chi tiết” để nộp lại.</p>
              ) : final?.flagged ? (
                <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Kết quả không được ghi nhận. Bấm “Xem chi tiết” để xem lý do.</p>
              ) : !final ? (
                <p role="status" className="flex items-center justify-center gap-2 text-sm text-slate-200"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Máy chủ đang chấm điểm…</p>
              ) : null
            }
          />
        )}
        {fieldGame && phase === 'result' && display?.fieldClaim && !classSession && kitCard && (
          <FieldClaimResultCard
            field={display.fieldClaim}
            timeMs={display.answers.reduce((t, a) => t + Math.max(0, a.timeMs || 0), 0)}
            onAgain={final && !final.flagged && showRetry({ allowRetry: scenario.allowRetry, demo: isDemoBattleId(battle.id), classMatch: false }) ? () => void start() : null}
            onDetails={() => setKitCard(false)}
            {...(autostart?.leaveLabel ? { onLeave: leave, leaveLabel: autostart.leaveLabel, music: musicOn, onToggleMusic: toggleMusic, muted, onToggleMute: toggleMute } : {})}
            onExit={autostart?.leaveLabel ? undefined : leave}
            note={
              finalError ? (
                <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Chưa gửi được kết quả. Bấm “Xem chi tiết” để nộp lại.</p>
              ) : final?.flagged ? (
                <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Kết quả không được ghi nhận. Bấm “Xem chi tiết” để xem lý do.</p>
              ) : !final ? (
                <p role="status" className="flex items-center justify-center gap-2 text-sm text-slate-200"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Máy chủ đang chấm điểm…</p>
              ) : null
            }
          />
        )}
        {arenaGame && phase === 'result' && display?.arena && !classSession && kitCard && (
          <ArenaResultCard
            {...(autostart?.leaveLabel ? { onLeave: leave, leaveLabel: autostart.leaveLabel, music: musicOn, onToggleMusic: toggleMusic, muted, onToggleMute: toggleMute } : {})}
            onExit={autostart?.leaveLabel ? undefined : leave}
            heroId={raidHero}
            arena={display.arena}
            total={display.arena.total}
            timeMs={display.answers.reduce((t, a) => t + Math.max(0, a.timeMs || 0), 0)}
            onAgain={final && !final.flagged && showRetry({ allowRetry: scenario.allowRetry, demo: isDemoBattleId(battle.id), classMatch: false }) ? () => void start() : null}
            onDetails={() => setKitCard(false)}
            note={
              finalError ? (
                <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Chưa gửi được kết quả. Bấm “Xem chi tiết” để nộp lại.</p>
              ) : final?.flagged ? (
                <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Kết quả không được ghi nhận. Bấm “Xem chi tiết” để xem lý do.</p>
              ) : !final ? (
                <p role="status" className="flex items-center justify-center gap-2 text-sm text-slate-200"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Máy chủ đang chấm điểm…</p>
              ) : null
            }
          />
        )}
        {fishGame && phase === 'result' && display && !classSession && kitCard && (
          <FishingResult
            heroId={raidHero}
            end={fishDone}
            correct={display.correct}
            answered={display.answers.length}
            total={view?.totalQuestions ?? battle.totalQuestions}
            timeMs={display.answers.reduce((t, a) => t + Math.max(0, a.timeMs || 0), 0)}
            best={display.maxCombo ?? 0}
            onAgain={final && !final.flagged && showRetry({ allowRetry: scenario.allowRetry, demo: isDemoBattleId(battle.id), classMatch: false }) ? () => void start() : null}
            onDetails={() => setKitCard(false)}
            onExit={leave}
            note={
              finalError ? (
                <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Chưa gửi được kết quả. Bấm “{FISH_RESULT.details}” để nộp lại.</p>
              ) : final?.flagged ? (
                <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Kết quả không được ghi nhận. Bấm “{FISH_RESULT.details}” để xem lý do.</p>
              ) : !final ? (
                <p role="status" className="flex items-center justify-center gap-2 text-sm text-slate-200"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Máy chủ đang chấm điểm…</p>
              ) : null
            }
          />
        )}
        {/* Đại chiến Boss alone (11/12/2026): the kit's result card first (stars, right answers, time) */}
        {raidGame && phase === 'result' && display && !classSession && kitCard && (() => {
          const r = display.raid;
          const answered = display.answers.length;
          return (
            <BossResult
              heroId={raidHero}
              won={raidDone ? raidDone.result === 'win' : !!r?.down}
              correct={display.correct}
              answered={answered}
              total={view?.totalQuestions ?? battle.totalQuestions}
              timeMs={display.answers.reduce((t, a) => t + Math.max(0, a.timeMs || 0), 0)}
              best={r?.bestStreak ?? 0}
              onAgain={final && !final.flagged && showRetry({ allowRetry: scenario.allowRetry, demo: isDemoBattleId(battle.id), classMatch: false }) ? () => void start() : null}
              onDetails={() => setKitCard(false)}
              onExit={leave}
              note={
                finalError ? (
                  <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Chưa gửi được kết quả. Bấm “{KIT_RESULT.details}” để nộp lại.</p>
                ) : final?.flagged ? (
                  <p role="alert" className="rounded-xl bg-rose-950 px-3 py-2 text-sm font-bold text-rose-100">Kết quả không được ghi nhận. Bấm “{KIT_RESULT.details}” để xem lý do.</p>
                ) : !final ? (
                  <p role="status" className="flex items-center justify-center gap-2 text-sm text-slate-200"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Máy chủ đang chấm điểm…</p>
                ) : null
              }
            />
          );
        })()}
        {/* Đại chiến Boss: Bông Sấm again on the full result (play itself is full screen) */}
        {raidGame && phase === 'result' && display && !classSession && (
          <div className="relative h-64 overflow-hidden rounded-2xl ring-1 ring-violet-500/30 sm:h-80" data-raid-result={raidDone?.result ?? 'live'}>
            <StormBackdrop heroId={raidHero} poses={(raidDone ? raidDone.result === 'win' : !!display.raid?.down) ? { me: 'win', foe: 'fall' } : { me: 'idle', foe: 'win' }} form={(raidDone ? raidDone.result === 'win' : !!display.raid?.down) ? 3 : 1} />
          </div>
        )}
        {raidGame && phase === 'result' && display && classSession && (() => {
          const me = flatLookFor({ avatar, thumb: autostart?.thumb });
          const b = raidResult?.board ?? roomRaid;
          const p = display.raid;
          const hp = classSession ? (b?.hp ?? 0) : (raidDone?.hp ?? p?.hp ?? 0);
          const maxHp = classSession ? (b?.maxHp ?? 0) : (raidDone?.maxHp ?? p?.maxHp ?? 0);
          const pose = classSession
            ? raidPose(b?.phase ?? 1, !!b?.down, roomStatus === 'ended' ? (raidResult?.result ?? null) : null)
            : raidPose(raidDone?.phase ?? p?.phase ?? 1, !!p?.down, raidDone?.result ?? null);
          return (
            <div className="relative h-64 overflow-hidden rounded-2xl ring-1 ring-violet-500/30 sm:h-80" data-raid-result={raidDone?.result ?? raidResult?.result ?? 'live'}>
              <RaidStage heroes={classSession ? classHeroes(me) : [me]} pose={pose} hp={hp} maxHp={maxHp} showHp />
            </div>
          );
        })()}
        {!isRace && gamified && phase !== 'lobby' && display && !fishFull && !climbGame && !tugGame && !raidGame && !arenaGame && !banhMiGame && !fieldGame && (() => {
          const canvas2d = (
            <BattleCanvas
              boss={world && world !== 'kayak_rush' ? { ...boss, map_setting: GAME_MODES[world].fallbackMap } : boss}
              heroAvatar={avatar}
              heroName={playerName}
              bossHp={display.bossHp}
              bossMax={scaling.bossHp}
              hp={display.hp}
              hpMax={scaling.playerHp}
              shield={display.shield}
              event={display.event}
              bossPhase={display.bossPhase}
              enraged={display.enraged}
              spiritBeast={spiritBeast}
              mpRatio={display.mp / MAX_MP}
              heroAdvance={phase === 'playing' && question?.type === 'reorder' && !feedback ? advance : 0}
              charge={phase === 'playing' && question?.type === 'transform' && !feedback ? charge : 0}
              bossGuard={phase === 'playing' && question?.type === 'reading' && !feedback}
            />
          );
          if (!world || world === 'kayak_rush') return canvas2d;
          // Câu cá (13/12/2026): the lotus pond again on the result screen (play itself is full screen).
          if (world === 'river_fishing' && terms?.steps) {
            const look = endPoses(fishDone);
            return (
              <div className="relative h-64 overflow-hidden rounded-2xl ring-1 ring-sky-500/30 sm:h-80" data-fish-result={fishDone ?? 'live'}>
                <FishingBackdrop heroId={raidHero} pose={look.pose} fish={look.fish} reeled={fishDone === 'landed' ? 1 : Math.max(0, Math.min(1, 1 - display.bossHp / Math.max(1, scaling.bossHp)))} snapped={look.snapped} />
              </div>
            );
          }
          const stage2d = canvas2d;
          return (
            <ModeStage
              mode={world}
              fallback={stage2d}
              hud={
                phase === 'playing'
                  ? {
                      standingLabel: 'Tiến độ',
                      standing: [
                        { name: 'Câu đã trả lời', value: `${display.answers.length}/${view?.totalQuestions ?? battle.totalQuestions}`, me: true },
                        { name: GAME_MODES[world].hud.boss, value: `${Math.round((display.bossHp / Math.max(1, scaling.bossHp)) * 100)}% còn lại` },
                        { name: GAME_MODES[world].hud.hero, value: `${Math.round((display.hp / Math.max(1, scaling.playerHp)) * 100)}%` },
                      ],
                      playerName,
                      avatar,
                      levelText: levelLabel(config.level),
                      mp: display.mp,
                      combo: display.combo,
                      correct: display.correct,
                      total: view?.totalQuestions ?? battle.totalQuestions,
                      canCast: !feedback && !pending && !halted,
                      onCast: (id) => void cast(id),
                      quiet: questionOpen,
                      onLeave: leave,
                    }
                  : undefined
              }
            />
          );
        })()}
        {/* Story subtitles (A2): share of English follows the level; below the stage, never over the answers */}
        {(gamified || isRace) && phase !== 'lobby' && display && subtitleLines.length > 0 && !fullScreen && (
          <SubtitleBar key={stage} lines={subtitleLines} level={config.level} title={`Phụ đề chặng ${stage}`} />
        )}

        {/* Story beats: boss transformation, enrage taunts, quest completions. They float over the
            stage (anchored to its bottom edge) and fade after a few seconds, so they never push the
            question and its answers down on a phone. */}
        {gamified && phase === 'playing' && beats.length > 0 && !fullScreen && (
          <div className="relative h-0 z-30" aria-live="polite">
            <div
              className={`absolute inset-x-0 bottom-2 space-y-1.5 transition-opacity duration-500 motion-reduce:transition-none ${beatsShown ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
              onClick={() => setBeatsShown(false)}
            >
              {beats.slice(0, 2).map((b, i) => (
                <div key={`${b.text}-${i}`} className={`text-sm rounded-xl px-3 py-2 border shadow-lg shadow-black/50 ${b.kind === 'quest' || b.kind === 'revive' ? 'border-emerald-500/50 bg-emerald-950 text-emerald-200' : b.kind === 'respawn' ? 'border-rose-500/60 bg-rose-950 text-rose-100 font-bold' : b.kind === 'phase' ? 'border-fuchsia-500/50 bg-fuchsia-950 text-fuchsia-100' : 'border-orange-500/50 bg-orange-950 text-orange-100'} ${i ? 'text-sm/5 saturate-50' : ''}`}>
                  {terms ? relabelBeat(b, terms, termCtx) : b.text}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Playing */}
        {fishFull && display && terms && (
          <FishingFight
            terms={terms}
            heroId={raidHero}
            state={display}
            question={question}
            feedback={feedback}
            total={view?.totalQuestions ?? battle.totalQuestions}
            bossHp={display.bossHp}
            bossMax={scaling.bossHp}
            hp={display.hp}
            hpMax={scaling.playerHp}
            catches={fishCatches(display.answers, (i) => limits[i] ?? display.questionTime)}
            tapFlow={!!view?.cast}
            classMatch={classSession}
            casting={casting}
            castError={castError && (castError.offline ? (terms.steps?.castError ?? castError.message) : castError.message)}
            onCast={() => void castLine()}
            onContinue={continueAfterReveal}
            timeLeft={Math.min(timeLeft, display.questionTime + 30)}
            freezeLeft={freezeLeft}
            questionTime={ringTotal || display.questionTime}
            pending={pending}
            blurred={!focused}
            onAnswer={(p) => void submit(p)}
            onPair={(l, r) => void tryPair(l, r)}
            reviewMarks={reviewMarks}
            onToggleReview={(i) => setReviewMarks((m) => toggleIn(m, i))}
            onCharge={setCharge}
            onAdvance={setAdvance}
            before={qStart?.idx === display.idx ? qStart.state : (view?.state ?? display)}
            // Two teams: Cá khủng is the team's, so the student's own Cá khủng beats are not shown.
            beats={beatsShown ? beats.filter((b) => !roomLake || (b.kind !== 'phase' && b.kind !== 'enrage')).slice(0, 2).map((b) => relabelBeat(b, terms, termCtx)) : []}
            lake={roomLake ? { teams: roomLake, myTeam } : null}
            subtitles={subtitleLines.length > 0 ? <SubtitleBar key={stage} lines={subtitleLines} level={config.level} title={`Phụ đề chặng ${stage}`} /> : undefined}
            netError={netError}
            onRetry={retry ? () => void submit(retry.payload, retry.questionId) : undefined}
            halted={halted}
            muted={muted}
            onToggleMute={toggleMute}
            music={musicOn}
            onToggleMusic={toggleMusic}
            onLeave={leave}
          />
        )}

        {tugFull && display && (
          <TugFight
            heroId={raidHero}
            foeId={tugFoe}
            soloLine={tugSoloLine(view?.totalQuestions ?? battle.totalQuestions)}
            state={display}
            before={view?.state ?? null}
            question={question}
            feedback={feedback}
            total={view?.totalQuestions ?? battle.totalQuestions}
            classMatch={classSession}
            board={roomTug}
            myTeam={myTeam}
            tapFlow={!!view?.cast}
            casting={casting}
            castError={castError && (castError.offline ? TUG_WORDS.pullError : castError.message)}
            onCast={() => void castLine()}
            onContinue={continueAfterReveal}
            timeLeft={Math.min(timeLeft, display.questionTime + 30)}
            freezeLeft={freezeLeft}
            questionTime={ringTotal || display.questionTime}
            pending={pending}
            blurred={!focused}
            onAnswer={(p) => void submit(p)}
            onPair={(l, r) => void tryPair(l, r)}
            reviewMarks={reviewMarks}
            onToggleReview={(i) => setReviewMarks((m) => toggleIn(m, i))}
            onCharge={setCharge}
            onAdvance={setAdvance}
            netError={netError}
            onRetry={retry ? () => void submit(retry.payload, retry.questionId) : undefined}
            halted={halted}
            muted={muted}
            onToggleMute={toggleMute}
            music={musicOn}
            onToggleMusic={toggleMusic}
            onLeave={leave}
          />
        )}

        {banhMiFull && display && (
          <BanhMiBattle
            heroId={raidHero}
            state={display}
            question={question}
            feedback={feedback}
            total={view?.totalQuestions ?? battle.totalQuestions}
            tapFlow={!!view?.cast}
            casting={casting}
            castError={castError && (castError.offline ? RAID_WORDS.hitError : castError.message)}
            onCast={() => void castLine()}
            onContinue={continueAfterReveal}
            timeLeft={Math.min(timeLeft, display.questionTime + 30)}
            freezeLeft={freezeLeft}
            questionTime={ringTotal || display.questionTime}
            pending={pending}
            blurred={!focused}
            onAnswer={(p) => void submit(p)}
            onPair={(l, r) => void tryPair(l, r)}
            reviewMarks={reviewMarks}
            onToggleReview={(i) => setReviewMarks((m) => toggleIn(m, i))}
            onCharge={setCharge}
            onAdvance={setAdvance}
            netError={netError}
            onRetry={retry ? () => void submit(retry.payload, retry.questionId) : undefined}
            halted={halted}
            muted={muted}
            onToggleMute={toggleMute}
            music={musicOn}
            onToggleMusic={toggleMusic}
            onLeave={leave}
          />
        )}
        {fieldFull && display && (
          <FieldClaimBattle
            heroId={raidHero}
            state={display}
            question={question}
            feedback={feedback}
            clock={view?.fieldClock ?? null}
            tapFlow={!!view?.cast}
            casting={casting}
            castError={castError && (castError.offline ? RAID_WORDS.hitError : castError.message)}
            onCast={() => void castLine()}
            onContinue={continueAfterReveal}
            onTimeUp={() => void fieldTimeUp()}
            timeLeft={Math.min(timeLeft, display.questionTime + 30)}
            freezeLeft={freezeLeft}
            questionTime={ringTotal || display.questionTime}
            pending={pending}
            blurred={!focused}
            onAnswer={(p) => void submit(p)}
            onPair={(l, r) => void tryPair(l, r)}
            netError={netError}
            onRetry={retry ? () => void submit(retry.payload, retry.questionId) : undefined}
            halted={halted}
            muted={muted}
            onToggleMute={toggleMute}
            music={musicOn}
            onToggleMusic={toggleMusic}
            onLeave={leave}
          />
        )}
        {arenaFull && display && (
          <ArenaBattle
            heroId={raidHero}
            state={display}
            before={view?.state ?? null}
            question={question}
            feedback={feedback}
            total={view?.totalQuestions ?? battle.totalQuestions}
            tapFlow={!!view?.cast}
            casting={casting}
            castError={castError && (castError.offline ? RAID_WORDS.hitError : castError.message)}
            onCast={() => void castLine()}
            onContinue={continueAfterReveal}
            timeLeft={Math.min(timeLeft, display.questionTime + 30)}
            freezeLeft={freezeLeft}
            questionTime={ringTotal || display.questionTime}
            pending={pending}
            blurred={!focused}
            onAnswer={(p) => void submit(p)}
            onPair={(l, r) => void tryPair(l, r)}
            reviewMarks={reviewMarks}
            onToggleReview={(i) => setReviewMarks((m) => toggleIn(m, i))}
            onCharge={setCharge}
            onAdvance={setAdvance}
            netError={netError}
            onRetry={retry ? () => void submit(retry.payload, retry.questionId) : undefined}
            halted={halted}
            muted={muted}
            onToggleMute={toggleMute}
            music={musicOn}
            onToggleMusic={toggleMusic}
            onLeave={leave}
          />
        )}

        {raidFull && display && (
          <BossFight
            heroId={raidHero}
            state={display}
            before={view?.state ?? null}
            question={question}
            feedback={feedback}
            total={view?.totalQuestions ?? battle.totalQuestions}
            classMatch={classSession}
            board={roomRaid}
            tapFlow={!!view?.cast}
            casting={casting}
            castError={castError && (castError.offline ? RAID_WORDS.hitError : castError.message)}
            onCast={() => void castLine()}
            onContinue={continueAfterReveal}
            timeLeft={Math.min(timeLeft, display.questionTime + 30)}
            freezeLeft={freezeLeft}
            questionTime={ringTotal || display.questionTime}
            pending={pending}
            blurred={!focused}
            onAnswer={(p) => void submit(p)}
            onPair={(l, r) => void tryPair(l, r)}
            reviewMarks={reviewMarks}
            onToggleReview={(i) => setReviewMarks((m) => toggleIn(m, i))}
            onCharge={setCharge}
            onAdvance={setAdvance}
            netError={netError}
            onRetry={retry ? () => void submit(retry.payload, retry.questionId) : undefined}
            halted={halted}
            muted={muted}
            onToggleMute={toggleMute}
            music={musicOn}
            onToggleMusic={toggleMusic}
            onLeave={leave}
          />
        )}

        {climbFull && display && (
          <ClimbFight
            heroId={raidHero}
            state={display}
            before={view?.state ?? display}
            question={question}
            feedback={feedback}
            total={view?.totalQuestions ?? battle.totalQuestions}
            height={view?.climbHeight}
            best={climbBest}
            classMatch={classSession}
            board={roomClimb}
            myGroup={roomGroup}
            tapFlow={!!view?.cast}
            casting={casting}
            castError={castError && (castError.offline ? CLIMB_WORDS.climbError : castError.message)}
            onCast={() => void castLine()}
            onContinue={continueAfterReveal}
            timeLeft={Math.min(timeLeft, display.questionTime + 30)}
            freezeLeft={freezeLeft}
            questionTime={ringTotal || display.questionTime}
            pending={pending}
            blurred={!focused}
            onAnswer={(p) => void submit(p)}
            onPair={(l, r) => void tryPair(l, r)}
            reviewMarks={reviewMarks}
            onToggleReview={(i) => setReviewMarks((m) => toggleIn(m, i))}
            onCharge={setCharge}
            onAdvance={setAdvance}
            netError={netError}
            onRetry={retry ? () => void submit(retry.payload, retry.questionId) : undefined}
            halted={halted}
            muted={muted}
            onToggleMute={toggleMute}
            music={musicOn}
            onToggleMusic={toggleMusic}
            onLeave={leave}
          />
        )}

        {kayakFull && display && (
          <KayakRace
            heroId={raidHero}
            foeId={tugFoe}
            state={display}
            before={view?.state ?? null}
            question={question}
            feedback={feedback}
            total={view?.totalQuestions ?? battle.totalQuestions}
            bot={classSession ? null : { name: heroById(tugFoe)?.name ?? 'Máy', legs: race ? race.botPos * race.total : 0, final: botFinal }}
            teams={roomTeams}
            myTeam={classSession ? myTeam : null}
            soloTeam={!classSession && !autostart ? myTeam : null}
            tapFlow={!!view?.cast}
            casting={casting}
            castError={castError && (castError.offline ? KAYAK_WORDS.paddleError : castError.message)}
            onCast={() => void castLine()}
            onContinue={continueAfterReveal}
            timeLeft={Math.min(timeLeft, display.questionTime + 30)}
            freezeLeft={freezeLeft}
            questionTime={ringTotal || display.questionTime}
            pending={pending}
            blurred={!focused}
            onAnswer={(p) => void submit(p)}
            onPair={(l, r) => void tryPair(l, r)}
            reviewMarks={reviewMarks}
            onToggleReview={(i) => setReviewMarks((m) => toggleIn(m, i))}
            onCharge={setCharge}
            onAdvance={setAdvance}
            subtitles={subtitleLines.length > 0 ? <SubtitleBar key={stage} lines={subtitleLines} level={config.level} title={`Phụ đề chặng ${stage}`} /> : undefined}
            netError={netError}
            onRetry={retry ? () => void submit(retry.payload, retry.questionId) : undefined}
            halted={halted}
            muted={muted}
            onToggleMute={toggleMute}
            music={musicOn}
            onToggleMusic={toggleMusic}
            onLeave={leave}
          />
        )}

        {phase === 'playing' && display && question && !fullScreen && (
          <>
            <div className={`border rounded-2xl p-3 flex items-center justify-between gap-2 ${card}`}>
              <div className={`flex items-center gap-2 font-bold text-sm whitespace-nowrap ${freezeLeft > 0 ? 'text-cyan-400' : timeLeft <= 5 ? 'text-rose-500' : 'text-amber-500'}`}>
                {freezeLeft > 0 ? <Snowflake className="w-4 h-4" /> : <Timer className="w-4 h-4" />}
                {freezeLeft > 0 ? `Frozen ${freezeLeft}s · ` : ''}
                {feedback ? '—' : `${Math.min(timeLeft, display.questionTime + 30)}s`}
                <span className={`font-normal ${muted2}`}>· {question.difficulty}</span>
              </div>
              {/* One line on a 375 px phone: the chips never wrap (a taller bar pushed answer D off screen). */}
              <div className="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap">
                {question.is_review && <span className="text-[11px] sm:text-xs px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-500 font-semibold">Review</span>}
                {gamified && display.bossPhase === 2 && <span className="text-[11px] sm:text-xs px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 font-bold">{terms ? terms.phase2Chip : 'Phase 2'}</span>}
                {gamified && display.combo >= 2 && <span className="px-2 sm:px-3 py-0.5 sm:py-1 bg-purple-500/20 border border-purple-500/40 text-purple-300 rounded-full text-[11px] sm:text-xs font-black">🔥 <span className="hidden sm:inline">Combo </span>x{display.combo}</span>}
              </div>
            </div>

            <div id="tc-question" className={`border rounded-2xl p-5 space-y-5 ${card} transition ${focused ? '' : 'blur-md'}`} onCopy={(e) => e.preventDefault()}>
              <div className={`text-xs font-bold uppercase tracking-wider ${gamified ? 'text-blue-400' : 'text-blue-600'}`}>
                {gamified ? 'Round' : 'Question'} {question.index + 1} / {view?.totalQuestions ?? battle.totalQuestions}
              </div>
              <h2 className="text-lg md:text-xl font-extrabold leading-snug">
                {question.type !== 'mcq' && <span className="mr-2 text-xs align-middle px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300">{QUESTION_TYPES[question.type].icon} {QUESTION_TYPES[question.type].nameVi}</span>}
                {question.question}
              </h2>
              <AnswerPanel
                question={question}
                state={display}
                reveal={feedback?.reveal ?? null}
                locked={!!feedback || pending}
                pending={pending}
                dark={gamified}
                onSubmit={(p) => void submit(p)}
                onPair={(l, r) => void tryPair(l, r)}
                onCharge={setCharge}
                onAdvance={setAdvance}
              />
              {feedback?.reveal?.explanation && <p className={`text-xs ${muted2}`}>💡 {feedback.reveal.explanation}</p>}
              {feedback && tapShown && (
                <button type="button" onClick={tapNext} data-tap-next className="w-full min-h-11 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm">
                  Câu tiếp ▶
                </button>
              )}
              {!feedback && question.hint && <p className="text-xs text-amber-400">🐾 {question.hint}</p>}
              {pending && !feedback && <p className={`text-xs ${muted2} flex items-center gap-1`}><Loader2 className="w-3 h-3 animate-spin" /> Đang chấm…</p>}
            </div>

            {halted && !kickedOut && (
              <div role="alert" className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-sm flex items-center justify-between gap-2">
                <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {halted} Trận này không thể chơi tiếp.</span>
                <button onClick={() => window.location.reload()} className="px-3 py-1 rounded-lg bg-rose-500 text-white font-bold shrink-0">Vào lại</button>
              </div>
            )}

            {netError && !halted && (
              <div role="alert" className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-500 text-sm flex items-center justify-between gap-2">
                <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {netError}</span>
                {retry && <button onClick={() => submit(retry.payload, retry.questionId)} className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold">Thử lại</button>}
              </div>
            )}

            {gamified && (
              <div className={`border rounded-2xl p-3 space-y-3 ${card}`}>
                <div className="flex items-center gap-2 text-xs font-bold text-sky-400">
                  <Zap className="w-3.5 h-3.5" /> MP {display.mp} / {MAX_MP}
                  <div className="flex-1 h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                    <div className="h-full bg-gradient-to-r from-sky-500 to-indigo-400 transition-all" style={{ width: `${(display.mp / MAX_MP) * 100}%` }} />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {SKILL_IDS.map((id) => {
                    const sk = SKILLS[id];
                    const Icon = SKILL_ICONS[id];
                    return (
                      <button key={id} onClick={() => cast(id)} disabled={display.mp < sk.cost || !!feedback || pending} title={sk.description} className="p-2 rounded-xl border border-slate-700 text-xs font-bold flex flex-col items-center gap-1 hover:bg-slate-800 disabled:opacity-35">
                        <Icon className="w-4 h-4" />
                        <span className="leading-tight text-center">{sk.nameVi}</span>
                        <span className="text-sky-400">{sk.cost} MP</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {gamified && display.quests.length > 0 && (
              <div className={`border rounded-2xl p-3 space-y-2 ${card}`}>
                <div className="text-xs font-bold text-emerald-400 flex items-center gap-1"><ScrollText className="w-3.5 h-3.5" /> Nhiệm vụ phụ</div>
                {display.quests.map((q) => ({ ...q, ...(terms ? relabelQuest(q, terms, termCtx) : {}) })).map((q) => (
                  <div key={q.id} className={`text-xs flex items-start justify-between gap-2 ${q.status === 'failed' ? 'opacity-40 line-through' : ''}`}>
                    <div>
                      <span className="font-bold">{q.status === 'done' ? '✅' : q.status === 'failed' ? '✖' : '⬜'} {q.title}</span>
                      <span className={`block ${muted2}`}>{q.description}</span>
                    </div>
                    <span className="font-mono shrink-0">{q.progress}/{q.target}</span>
                  </div>
                ))}
              </div>
            )}

            {display.feedback && (
              <div role="status" className={`p-3 rounded-xl border text-center font-bold text-sm ${display.feedback.tone === 'wrong' ? 'bg-rose-500/15 border-rose-500/40 text-rose-500' : display.feedback.tone === 'critical' ? 'bg-amber-500/15 border-amber-500/40 text-amber-500' : 'bg-blue-600/15 border-blue-500/40 text-blue-500'}`}>
                {say(display.feedback.text, display.feedback.tone)}
              </div>
            )}
          </>
        )}

        {/* Result */}
        {phase === 'result' && (
          <div className={`border rounded-3xl p-6 text-center space-y-5 ${card}`}>
            {!final && !finalError && (
              <p className={`text-sm ${muted2} flex items-center justify-center gap-2`}><Loader2 className="w-4 h-4 animate-spin" /> Máy chủ đang chấm điểm từ nhật ký trận đấu…</p>
            )}
            {finalError && (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-rose-400">{finalError}</p>
                {token && <button onClick={() => { setFinalError(null); void finish(token); }} className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold">Nộp lại</button>}
              </div>
            )}
            {final?.flagged && (
              <div className="space-y-2">
                <div className="text-5xl">🚩</div>
                <h1 className="text-2xl font-black text-rose-400">Kết quả không được ghi nhận</h1>
                <p className={`text-sm ${muted2}`}>Hệ thống phát hiện tốc độ trả lời bất thường:</p>
                <ul className="text-sm text-rose-300 space-y-1">{final.reasons.map((r) => <li key={r}>• {r}</li>)}</ul>
              </div>
            )}
            {score && (
              <>
                <div className="text-5xl">{arenaEnd ? ARENA_END_ICON[arenaEnd] : raidEnd ? raidEnd.icon : banhMiEnd ? (banhMiEnd === 'won' ? '🥖' : '🕔') : fieldEnd ? (fieldEnd === 'won' ? '🚩' : fieldEnd === 'draw' ? '🤝' : '🌾') : tugDone ? (tugDone.result === 'win' ? '🏆' : tugDone.result === 'draw' ? '🤝' : '🪢') : tugClassEnd ? tugClassEnd.icon : climbDone ? (climbDone.summit ? '🚩' : '⛰️') : classRace ? classRace.icon : isRace && final?.race ? (final.race.result === 'win' ? '🏆' : final.race.result === 'draw' ? '🤝' : '🌊') : !gamified ? '📋' : terms ? (view?.state.outcome === 'defeat' ? terms.result.defeatIcon : score.bossDefeated ? terms.result.winIcon : terms.result.doneIcon) : view?.state.outcome === 'defeat' ? '💀' : score.bossDefeated ? '🏆' : '⚔️'}</div>
                <h1 className="text-2xl md:text-3xl font-black">
                  {arenaEnd ? ARENA_END_TITLE[arenaEnd] : raidEnd ? raidEnd.title : banhMiEnd ? (banhMiEnd === 'won' ? BANH_MI_WORDS.won : BANH_MI_WORDS.shiftOver) : fieldEnd ? FIELD_WORDS[fieldEnd] : tugDone ? (tugDone.result === 'win' ? (tugDone.crossed ? 'Em kéo dây qua vạch, em thắng!' : 'Em thắng máy!') : tugDone.result === 'draw' ? 'Hoà: dây dừng ở giữa!' : tugDone.crossed ? 'Máy kéo dây qua vạch, thử lại nhé!' : 'Máy nhỉnh hơn một chút, thử lại nhé!') : tugClassEnd ? tugClassEnd.title : climbDone ? (climbDone.summit ? CLIMB_WORDS.summit : `Em leo được ${climbDone.steps}/${climbDone.height} bậc`) : classRace ? classRace.title : isRace && final?.race ? (final.race.result === 'win' ? 'BẠN THẮNG BOT!' : final.race.result === 'draw' ? 'HÒA — CÙNG VỀ ĐÍCH!' : 'Bot về đích trước — thử lại nhé!') : !gamified ? 'Test Complete' : terms ? (view?.state.outcome === 'defeat' ? terms.result.defeat : score.bossDefeated ? terms.result.win : terms.result.done) : view?.state.outcome === 'defeat' ? 'THUA RỒI!' : score.bossDefeated ? 'ĐÃ HẠ BOSS!' : 'Hoàn thành trận đấu!'}
                </h1>
                {climbDone && !classSession && (
                  <p data-climb-record={climbRecord ? 'new' : 'kept'} className={`text-sm font-bold ${climbRecord ? 'text-violet-300' : muted2}`}>
                    {climbRecord
                      ? `🏅 Kỷ lục mới của em: ${climbDone.steps} bậc${climbBest ? ` (lần trước ${climbBest.steps})` : ''}!`
                      : climbBest
                        ? `Kỷ lục của em vẫn là ${climbBest.steps} bậc. Leo lại để phá kỷ lục nhé!`
                        : 'Chưa có kỷ lục. Leo lại để lập kỷ lục đầu tiên nhé!'}
                  </p>
                )}
                {classRace?.mine && <p data-my-team className="text-sm font-bold text-sky-300">{classRace.mine}</p>}
                {terms && score.bossDefeated && !classRace && !raidGame && <p className="text-sm font-semibold text-emerald-300">{terms.result.winNote}</p>}
                <p className={`text-sm ${muted2}`}>
                  <span data-correct-line="">{correctLine({ correct: score.correct, answered: score.answered, total: view?.totalQuestions ?? battle.totalQuestions, early: tugDone?.crossed ? 'tug' : raidDone?.result === 'win' || (raidGame && raidResult?.result === 'win') ? 'raid' : null })}</span> · chính xác {Math.round(score.accuracy * 100)}%
                  {gamified ? ` · combo cao nhất x${score.maxCombo}` : ''}
                </p>
                {gamified && (
                  <div className="flex flex-wrap items-center justify-center gap-6 max-w-sm mx-auto">
                    <Ring label="Gems" value={`+${score.gems}`} color="#fbbf24" />
                    <Ring label="EXP" value={`+${score.exp}`} color="#60a5fa" />
                    <div className="w-full">
                      {classRace
                        ? classRace.team && (
                            <div className="grid gap-2">
                              <Stat label={`${fishGame ? `Giỏ ${classRace.team.name}` : classRace.team.name} · ${fishGame ? 'cá' : 'câu đúng'} trung bình mỗi bạn`} value={meanText(classRace.team.meanCorrect)} className="text-sky-400" />
                              {classRace.bigFish !== null && <Stat label={`Cá khủng ${classRace.team.name} câu được`} value={bigFishText(classRace.bigFish)} className="text-amber-300" />}
                            </div>
                          )
                        : raidDone
                        ? (
                            <div className="grid gap-2">
                              <Stat label={raidDone.result === 'win' ? 'Em đã đánh (Hổ Ba Mươi hết máu)' : 'Em đã đánh / máu Hổ Ba Mươi'} value={`${raidDone.dealt} / ${raidDone.maxHp}`} className="text-amber-300" />
                              <Stat label="Chuỗi đúng dài nhất · số đòn trúng" value={`${raidDone.bestStreak} câu · ${raidDone.hits} đòn`} className="text-sky-400" />
                            </div>
                          )
                        : raidGame && classSession
                        ? <Stat label="Sát thương của em (chỉ em thấy)" value={String(display?.raid?.dealt ?? 0)} className="text-amber-300" />
                        : tugDone
                        ? (
                            <div className="grid gap-2">
                              <Stat label="Em – Máy (lần kéo được)" value={`${tugDone.me} – ${tugDone.bot}`} className="text-sky-400" />
                              <Stat label={tugDone.crossed ? 'Dây qua vạch' : 'Dây lúc hết bài (nấc về phía em)'} value={tugDone.crossed ? (tugDone.result === 'win' ? 'Bên em' : 'Bên máy') : `${tugDone.rope > 0 ? '+' : ''}${tugDone.rope} / ${tugDone.line}`} className="text-amber-300" />
                            </div>
                          )
                        : tugGame && classSession
                        ? <Stat label="Em đã kéo cho đội" value={`${display?.tug?.me ?? score.correct} lần`} className="text-sky-400" />
                        : climbDone
                        ? (
                            <div className="grid gap-2">
                              <Stat label={climbDone.summit ? 'Đã lên đỉnh · bậc đã leo' : 'Bậc đã leo'} value={`${climbDone.steps} / ${climbDone.height}`} className="text-amber-300" />
                              <Stat label="Trạm nghỉ đã qua · chuỗi đúng dài nhất" value={`${climbDone.stationsReached}/${climbDone.stations.length} · ${climbDone.bestStreak} câu`} className="text-sky-400" />
                            </div>
                          )
                        : isRace && final?.race
                        ? <Stat label="Bạn – Bot (chặng đúng)" value={`${final.race.playerDistance} – ${final.race.botDistance}`} className="text-sky-400" />
                        : banhMiEnd ? null
                        : fieldEnd ? null
                        : arenaEnd ? null
                        : <Stat label={terms ? `${capFirst(terms.heroHp)} còn lại` : 'HP còn lại'} value={`${final?.hpRemaining ?? 0} / ${scaling.playerHp}`} className="text-emerald-400" />}
                    </div>
                    {score.questGems > 0 && <div className="col-span-2 text-xs font-bold text-emerald-400">🏅 Nhiệm vụ phụ: +{score.questGems} Gems</div>}
                    {score.milestoneMultiplier > 1 && <div className="col-span-2 text-xs font-bold text-emerald-400">🎯 Đạt điểm kỳ vọng: Gems x{score.milestoneMultiplier}!</div>}
                  </div>
                )}
                <div className={`text-xs ${muted2}`}>✅ Điểm do máy chủ tính từ nhật ký trận đấu{final?.saved ? ' · đã lưu' : ''}</div>
                {final?.pending && (
                  <p role="status" className="text-xs font-semibold text-amber-400">⏳ Chưa ghi được vào sổ điểm của lớp — hệ thống đang tự gửi lại, bạn không cần chơi lại.</p>
                )}
                {/* Câu cá cả lớp in two teams: Cá khủng is the team's, so no chest of one's own (round 2b). */}
                {!arenaEnd && showLootChest({ gamified, bossDefeated: raidGame ? (raidDone ?? raidResult)?.result === 'win' : !fieldEnd && score.bossDefeated, fishingTeams: fishGame && classSession && roomView?.play?.mode === 'teams' }) && !banhMiEnd && (
                  <div>
                    {!loot ? (
                      <button onClick={openChest} className="tc-sticker"><Gift className="w-5 h-5" /> Mở rương quà</button>
                    ) : (
                      <div className="text-sm font-bold">Nhận được quà! {loot.emoji} {loot.name} <span className={`text-xs ${muted2}`}>({RARITY_VI[loot.rarity]})</span></div>
                    )}
                  </div>
                )}
              </>
            )}

            {stepGame && <ReviewLaterList items={reviewList(reviewMarks, reviewLog)} />}

            {classSession && roomView && (raidGame ? (
              (raidResult?.board ?? roomRaid) && <RaidClassPanel board={(raidResult?.board ?? roomRaid)!} result={raidResult} ended={roomStatus === 'ended'} myDamage={display?.raid?.dealt ?? null} />
            ) : tugGame ? (
              (tugResult?.board ?? roomTug) && <TugClassPanel board={(tugResult?.board ?? roomTug)!} result={tugResult} ended={roomStatus === 'ended'} myTeam={myTeam} myPulls={score?.correct ?? display?.tug?.me ?? null} />
            ) : climbGame ? (
              roomClimb && <ClimbClassPanel board={roomClimb} result={climbResult} ended={roomStatus === 'ended'} myGroup={roomGroup} mySteps={climbDone?.steps ?? display?.climb?.steps ?? null} />
            ) : (
              <ClassStandingsPanel view={roomView} meId={roomMeId} ended={roomStatus === 'ended'} />
            ))}

            {/* A class match shows its own results above: no list of names with scores there. */}
            {!classSession && isRace && board?.teams && board.teams.teams[0].members.length > 0 && board.teams.teams[1].members.length > 0 && (
              <div className="border-l-4 border-sky-400 bg-white/5 p-3 text-left space-y-2">
                <div className="font-bold text-sm text-center">
                  {board.teams.winner === 'draw' ? '🤝 Hai đội hoà nhau' : `🏆 ${board.teams.teams.find((t) => t.team === board.teams!.winner)?.name} dẫn đầu`}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {board.teams.teams.map((t) => (
                    <div key={t.team} className={`border-t-4 bg-white/5 p-2 ${t.team === 'A' ? 'border-sky-400' : 'border-orange-400'}`}>
                      <div className="text-xs font-bold">{t.name} · {t.distance.toFixed(1)} chặng/người</div>
                      <ul className="text-xs text-slate-400 mt-1 space-y-0.5">
                        {t.members.slice(0, 6).map((m, i) => <li key={i}>{m.avatar} {m.nickname} · {m.correct}</li>)}
                      </ul>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 text-center">
                  {board.teams.source === 'match'
                    ? 'Trận lớp gần nhất: đội có trung bình câu đúng mỗi người cao hơn thắng; bằng nhau thì xét trung bình sao.'
                    : 'Chia đội đều theo thứ tự vào phòng; điểm đội = số chặng đúng trung bình mỗi người.'}
                </p>
              </div>
            )}
            {!classSession && board && board.leaderboard.length > 0 && (
              <div className="text-left max-w-sm mx-auto">
                <div className="font-bold text-sm mb-2 flex items-center gap-1"><Trophy className="w-4 h-4 text-amber-400" /> Leaderboard</div>
                <ol className="space-y-1">
                  {board.leaderboard.map((r, i) => (
                    <li key={i} className={`flex items-center justify-between border-b border-dashed py-1.5 text-sm ${gamified ? 'border-slate-600' : 'border-slate-300'}`}>
                      <span className="flex items-center gap-2"><span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-extrabold ${i === 0 ? 'bg-amber-300 text-slate-950' : 'bg-slate-700 text-white'}`}>{i + 1}</span>{r.avatar} {r.nickname}</span>
                      <span className="font-mono text-amber-500">{r.gems} 💎</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {final && showRetry({ allowRetry: scenario.allowRetry, demo: isDemoBattleId(battle.id), classMatch: classSession }) && (
              <button onClick={start} className="tc-sticker w-full max-w-sm mx-auto !bg-emerald-300">
                <RotateCcw className="w-5 h-5" /> Chơi lại
              </button>
            )}
            {autostart?.leaveLabel && (
              <button onClick={leave} className="tc-sticker w-full max-w-sm mx-auto !bg-white" data-solo-back>
                {autostart.leaveLabel}
              </button>
            )}
            {/* Nút quay về (02/01/2027): code, link, class match, Chơi thử: also when flagged or still without final. */}
            {!autostart?.leaveLabel && (
              <button onClick={leave} className="tc-sticker w-full max-w-sm mx-auto min-h-12 !bg-white" data-result-back>
                {STUDENT_HOME_LABEL}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Ring({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="grid h-28 w-28 place-items-center rounded-full border-[7px] bg-slate-900 text-center" style={{ borderColor: color }}>
      <div>
        <div className="font-display text-2xl font-extrabold leading-none" style={{ color }}>{value}</div>
        <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
      </div>
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: string; className: string }) {
  return (
    <div className="border-l-4 border-slate-500 bg-white/5 px-3 py-2 text-left">
      <div className="text-xs text-slate-400 font-bold uppercase">{label}</div>
      <div className={`text-xl font-black ${className}`}>{value}</div>
    </div>
  );
}
