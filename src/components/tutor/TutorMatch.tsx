'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { DEFAULT_MATCH_MINUTES, GAME_MODES, GameMode, MATCH_MINUTES, TEAM_NAMES, endedTop, lakeForward, lakeTeams, lakeWithCount, levelLabel, matchClockAt, matchMinutesOf, paceTier, sameLake, type BossNews, type LakeTeams, type MatchMinutes, type MatchPlayerView, type MatchView } from '../../engine';
import { authFetch } from '../../client/supabaseBrowser';
import { listenMatch, type ChannelInfo } from '../../client/matchChannel';
import ClassStandingsPanel from '../classroom/ClassStandingsPanel';
import { forwardOnly, legText, sameLegs, teamLegs, type TeamLegs } from '../games/kayak/raceView';
import TutorGate from '../auth/TutorGate';
import TutorShell from './TutorShell';
import { tcButtonClasses } from '../ui/TcButton';
import TeamRiver from './TeamRiver';
import TeamTug from './TeamTug';
import TeamRaid from './TeamRaid';
import TeamLake from './TeamLake';
import TeamMountain from './TeamMountain';
import { STATUS_TEXT, bossNewsText, clockLine, countText, mmss, questionsFor, thirtyMinuteNote } from './matchPlan';

// The tutor's class match screen (owner, 04/12/2026, step 1): open a match of 10 / 20 / 30 minutes
// (default 10), show the code and QR, who has joined (online by the server's "last seen"), start,
// pause / resume, add time, end (asks first), mute; the two team boats (mean right answers per
// member, never moving back) for team games. "Chiếu lên lớp" shows the same in full screen.
// The server decides everything; this screen polls GET /api/match every 2 s.
// Owner, 06/12/2026: the class results (team means, the leader, the class's progress; never who is
// last) here and on the projector, also once the match is over; the Boss news ("Boss mới xuất
// hiện!", a student back at full HP) from the signed channel; "Mời ra" asks a student to leave.
// Câu cá cả lớp (07/12/2026, round 2): the two teams at one lake (TeamLake: baskets, Cá khủng) in
// place of the boats, here, on the projector and once the match is over.
// Leo núi cả lớp (09/12/2026): the class's one mountain (TeamMountain: the class mean, the leading
// rope teams, the rest stations, who reached the top) in place of the class standings; the roster
// here (the tutor's own screen) gives each student's rope team and steps.

export default function TutorMatchPage({ battleId }: { battleId: string }) {
  return <TutorGate>{({ email, signOut }) => <TutorMatch battleId={battleId} email={email} signOut={signOut} />}</TutorGate>;
}

interface TutorPlayer extends MatchPlayerView {
  stars: number;
  correct: number;
  answered: number;
  lastSeenAt: number;
  /** Signed in with a class account: the result is kept under that student (older servers: absent). */
  account?: boolean;
}
interface TutorData {
  view: MatchView;
  players: TutorPlayer[];
  /** Questions every student of this match is served (with "Thêm giờ"): the river's finish. */
  questionTotal?: number;
  /** The signed match channel: the projector's Boss news. */
  channel?: ChannelInfo;
}
interface News {
  id: number;
  text: string;
  tone: 'boss' | 'revive';
  /** The same line again within a few seconds: one line, "×2". */
  count: number;
}
const NEWS_MS = 5000;

interface BattleInfo {
  id: string;
  code: string | null;
  topic: string;
  totalQuestions: number;
  config: { gameMode?: string; scenario?: string; level?: number };
}
type Control = 'start' | 'pause' | 'resume' | 'extend' | 'end' | 'mute' | 'unmute';

const POLL_MS = 2000;

async function readJson(res: Response): Promise<Record<string, unknown>> {
  return (await res.json().catch(() => ({}))) as Record<string, unknown>;
}

function TutorMatch({ battleId, email, signOut }: { battleId: string; email: string; signOut: () => void }) {
  const [battle, setBattle] = useState<BattleInfo | null>(null);
  const [data, setData] = useState<TutorData | null>(null);
  const [ready, setReady] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState<Control | 'create' | null>(null);
  const [minutes, setMinutes] = useState<MatchMinutes>(DEFAULT_MATCH_MINUTES);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [projector, setProjector] = useState(false);
  const [kickTarget, setKickTarget] = useState<TutorPlayer | null>(null);
  const [kickBusy, setKickBusy] = useState(false);
  const [news, setNews] = useState<News[]>([]);
  const [now, setNow] = useState(0);
  const [offset, setOffset] = useState(0); // server time − local time, from the last reply
  const matchId = data?.view.id ?? null;
  const status = data?.view.status ?? null;

  // Stable: the dialogs' effects (focus, full screen) must not re-run on every clock tick.
  const closeProjector = useCallback(() => setProjector(false), []);
  const cancelEnd = useCallback(() => setConfirmEnd(false), []);
  const cancelKick = useCallback(() => setKickTarget(null), []);

  const adopt = useCallback((d: TutorData | null) => {
    if (d) setOffset(d.view.serverNow - Date.now());
    setData(d);
    setNow(Date.now());
  }, []);

  // First load: the battle (public info, no questions) and its latest match.
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const [b, m] = await Promise.all([fetch(`/api/battles?id=${encodeURIComponent(battleId)}`), authFetch(`/api/match?battleId=${encodeURIComponent(battleId)}`)]);
        const bj = await readJson(b);
        const mj = await readJson(m);
        if (off) return;
        if (!b.ok) return setFatal(String(bj.error ?? 'Không tìm thấy đấu trường.'));
        if (!m.ok) return setFatal(String(mj.error ?? 'Không tải được trận.'));
        setBattle(bj as unknown as BattleInfo);
        adopt((mj.match as TutorData | null) ?? null);
        setReady(true);
      } catch {
        if (!off) setFatal('Mất kết nối. Kiểm tra mạng rồi tải lại trang.');
      }
    })();
    return () => {
      off = true;
    };
  }, [battleId, adopt]);

  // Live: poll the match while it is not over (slower when the tab is hidden).
  useEffect(() => {
    if (!matchId || status === 'ended') return;
    let off = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await authFetch(`/api/match?id=${encodeURIComponent(matchId)}`);
        const j = await readJson(res);
        if (off) return;
        if (res.ok && j.match) {
          adopt(j.match as TutorData);
          setOffline(false);
        } else if (!res.ok && res.status !== 429) setError(String(j.error ?? 'Không cập nhật được trận.'));
      } catch {
        if (!off) setOffline(true);
      }
      if (!off) timer = setTimeout(tick, document.visibilityState === 'visible' ? POLL_MS : 10_000);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [matchId, status, adopt]);

  // Boss news (class Boss game): a new boss, a student back at full HP. Shown for a few seconds.
  const channelInfo = data?.channel ?? null;
  const channelTopic = channelInfo?.topic ?? null;
  const channelRef = useRef(channelInfo);
  useEffect(() => {
    channelRef.current = channelInfo;
  });
  useEffect(() => {
    const info = channelRef.current;
    if (!matchId || !info || status === 'ended') return;
    let stop: (() => void) | null = null;
    let off = false;
    const seen = new Set<number>();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    listenMatch(info, matchId, (msg) => {
      if (msg.t !== 'boss' || seen.has(msg.s)) return;
      seen.add(msg.s);
      const d = msg.d as BossNews;
      const add = (d.events ?? []).map((k, i) => ({ id: msg.s * 10 + i, text: bossNewsText(k, d.name), tone: k === 'respawn' ? ('boss' as const) : ('revive' as const), count: 1 }));
      if (!add.length) return;
      setNews((n) => {
        const merged = add.map((a) => ({ ...a, count: a.count + (n.find((x) => x.text === a.text)?.count ?? 0) }));
        return [...merged, ...n.filter((x) => !add.some((a) => a.text === x.text))].slice(0, 3);
      });
      const t = setTimeout(() => {
        timers.delete(t);
        setNews((n) => n.filter((x) => !add.some((a) => a.id === x.id)));
      }, NEWS_MS);
      timers.add(t);
    }).then(
      (s) => (off ? s() : (stop = s)),
      () => undefined,
    );
    return () => {
      off = true;
      stop?.();
      for (const t of timers) clearTimeout(t);
    };
  }, [matchId, status === 'ended', channelTopic]); // eslint-disable-line react-hooks/exhaustive-deps

  // The clock line ticks every second between replies.
  useEffect(() => {
    if (!matchId || status === 'ended') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [matchId, status]);

  const create = async () => {
    setBusy('create');
    setError(null);
    try {
      const res = await authFetch('/api/match', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ battleId, minutes }) });
      const j = await readJson(res);
      if (!res.ok) setError(String(j.error ?? 'Không mở được trận.'));
      else adopt(j as unknown as TutorData);
    } catch {
      setError('Mất kết nối. Thử lại.');
    } finally {
      setBusy(null);
    }
  };

  const control = async (action: Control) => {
    if (!matchId) return;
    setBusy(action);
    setError(null);
    try {
      const res = await authFetch(`/api/match/${encodeURIComponent(matchId)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
      const j = await readJson(res);
      if (!res.ok) setError(String(j.error ?? 'Không thực hiện được.'));
      else adopt(j as unknown as TutorData);
    } catch {
      setError('Mất kết nối. Thử lại.');
    } finally {
      setBusy(null);
      setConfirmEnd(false);
    }
  };

  /** "Mời ra": the server stops that student's game; what they played stays. */
  const kick = async (p: TutorPlayer) => {
    if (!matchId) return;
    setKickBusy(true);
    setError(null);
    try {
      const res = await authFetch(`/api/match/${encodeURIComponent(matchId)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'kick', playerId: p.id }) });
      const j = await readJson(res);
      if (!res.ok) setError(String(j.error ?? 'Không mời em ra được.'));
      else adopt(j as unknown as TutorData);
    } catch {
      setError('Mất kết nối. Thử lại.');
    } finally {
      setKickBusy(false);
      setKickTarget(null);
    }
  };

  // Team boats never move back (same rule as the students' river).
  // Teams are made when the match starts (server), so the boats appear from then on.
  const isTeams = data?.view.play?.mode === 'teams';
  const isLake = isTeams && data?.view.game === GameMode.RIVER_FISHING;
  const isClimb = data?.view.game === GameMode.MOUNTAIN_CLIMB;
  // Kéo co: one rope for the two teams (TeamTug), not two boats.
  const isTug = data?.view.game === GameMode.TUG_OF_WAR;
  // Đại chiến Boss: one Bông Sấm for the whole class (TeamRaid), no teams, no names.
  const isRaid = data?.view.game === GameMode.BOSS_RAID;
  const legs = data && isTeams && !isLake && !isTug && !isRaid ? teamLegs({ roster: data.view.roster, correct: data.view.scores.correct }) : null;
  // Câu cá: the two teams' baskets and Cá khủng, never going back on screen either.
  const lakeNow = data && isLake ? lakeTeams({ roster: data.view.roster, correct: data.view.scores.correct }) : null;
  const [shownLake, setShownLake] = useState<LakeTeams | null>(null);
  const [lakeFor, setLakeFor] = useState<string | null>(null);
  if (lakeFor !== matchId) {
    setLakeFor(matchId);
    setShownLake(lakeNow);
  } else {
    const next = lakeForward(shownLake, lakeNow);
    if (!sameLake(next, shownLake)) setShownLake(next);
  }
  const [shownLegs, setShownLegs] = useState<TeamLegs | null>(null);
  const [legsFor, setLegsFor] = useState<string | null>(null);
  if (legsFor !== matchId) {
    setLegsFor(matchId);
    setShownLegs(legs);
  } else if (legs) {
    const next = forwardOnly(shownLegs, legs);
    if (!sameLegs(next, shownLegs)) setShownLegs(next);
  }

  if (fatal) {
    return (
      <TutorShell kicker="TutorCraft AI · Trận lớp" title="Trận lớp" email={email} signOut={signOut} current="match">
        <div role="alert" className="rounded-tc-card border border-tc-line bg-tc-paper p-5 space-y-3">
          <p className="text-tc-ink">{fatal}</p>
          <Link href="/tutor/battles" className={`${tcButtonClasses({ variant: 'secondary' })} disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash text-sm`}>Về Đấu trường của tôi</Link>
        </div>
      </TutorShell>
    );
  }
  if (!ready || !battle) {
    return (
      <TutorShell kicker="TutorCraft AI · Trận lớp" title="Trận lớp" email={email} signOut={signOut} current="match">
        <p className="text-tc-ash" aria-busy>Đang tải…</p>
      </TutorShell>
    );
  }

  const game = (data?.view.game ?? battle.config.gameMode ?? null) as GameMode | null;
  // Once over, the lake shows the final totals as they are.
  // The final Cá khủng count is the server's (never fewer than the most shown during the match).
  const lakeShown = data?.view.status === 'ended' ? lakeNow && lakeWithCount(lakeNow, data.view.result?.bigFish) : shownLake;
  const gameName = (game && GAME_MODES[game]?.nameVi) || 'Đấu Boss';
  const live = data && data.view.status !== 'ended' ? data : null;
  const clock = data ? matchClockAt(data.view.time, now ? now + offset : data.view.serverNow) : null;
  const joinLink = battle.code ? `${typeof window !== 'undefined' ? window.location.origin : ''}/student/play?code=${battle.code}` : null;
  const players = data?.players ?? [];
  const present = players.filter((p) => !p.left);
  const online = present.filter((p) => p.online).length;
  // "Thêm giờ" on a 30-minute match under 60 questions: say what that means (never blocked).
  const extendNote = live && live.view.time.extended && matchMinutesOf(live.view.time) === 30 ? thirtyMinuteNote(battle.totalQuestions, 'extend') : null;
  const finishFor = (v: MatchView) => {
    if (data?.questionTotal) return data.questionTotal;
    const m = matchMinutesOf(v.time);
    return MATCH_MINUTES.includes(m as MatchMinutes) ? questionsFor(m as MatchMinutes, battle.totalQuestions, v.time.extended).low : v.time.coreStages * 5;
  };

  return (
    <TutorShell kicker={`TutorCraft AI · Trận lớp · ${gameName}`} title={battle.topic || 'Trận lớp'} email={email} signOut={signOut} current="match" wide>
      {(offline || error) && (
        <p role="alert" className="rounded-tc-card border border-tc-line-strong bg-tc-paper p-3 text-sm text-tc-ink">
          {offline ? 'Mất kết nối, đang thử lại… Trận vẫn chạy trên máy chủ.' : error}
        </p>
      )}

      {!live ? (
        <OpenPanel battle={battle} gameName={gameName} minutes={minutes} setMinutes={setMinutes} busy={busy === 'create'} onOpen={create} ended={data?.view ?? null} endedPlayers={players} onProject={() => setProjector(true)} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className="space-y-5">
            <JoinCard code={battle.code} link={joinLink} size={200} />
            <section aria-label="Điều khiển trận" className="rounded-tc-card border border-tc-line bg-tc-card p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span data-status={live.view.status} className={`rounded px-2 py-1 text-sm font-black ${live.view.status === 'running' ? 'bg-tc-straw text-tc-on-straw' : live.view.status === 'paused' ? 'border border-tc-line-strong text-tc-ink' : 'bg-tc-sea-surface text-tc-sea-tn-straw'}`}>{STATUS_TEXT[live.view.status]}</span>
                <span className="text-sm text-tc-ash">Trận {matchMinutesOf(live.view.time)} phút{live.view.time.extended ? ' + thêm giờ' : ''}</span>
              </div>
              {clock && <p data-clock className="text-base font-bold text-tc-ink tabular-nums" aria-live="off">{clockLine(clock)}</p>}
              <div className="grid grid-cols-2 gap-3">
                {live.view.status === 'lobby' && (
                  <button type="button" onClick={() => void control('start')} disabled={!!busy || present.length === 0} className={`${tcButtonClasses()} disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash col-span-2`}>
                    {busy === 'start' ? 'Đang bắt đầu…' : present.length === 0 ? 'Chờ học sinh vào…' : `Bắt đầu (${present.length} em)`}
                  </button>
                )}
                {live.view.status === 'running' && (
                  <button type="button" onClick={() => void control('pause')} disabled={!!busy} className={`${tcButtonClasses()} disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash`}>Tạm dừng</button>
                )}
                {live.view.status === 'paused' && (
                  <button type="button" onClick={() => void control('resume')} disabled={!!busy} className={`${tcButtonClasses()} disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash`}>Tiếp tục</button>
                )}
                {(live.view.status === 'running' || live.view.status === 'paused') && (
                  <button type="button" onClick={() => void control('extend')} disabled={!!busy || live.view.time.extended} className={`${tcButtonClasses({ variant: 'secondary' })} disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash`} title={live.view.time.extended ? 'Trận đã được thêm giờ' : undefined}>
                    {live.view.time.extended ? 'Đã thêm giờ' : `Thêm giờ +${mmss(live.view.time.extraStages * live.view.time.stageMs)}`}
                  </button>
                )}
                <button type="button" onClick={() => void control(live.view.muted ? 'unmute' : 'mute')} disabled={!!busy} aria-pressed={live.view.muted} className={`${tcButtonClasses({ variant: 'secondary' })} disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash`}>
                  {live.view.muted ? 'Bật tiếng lớp' : 'Tắt tiếng lớp'}
                </button>
                <button type="button" onClick={() => setConfirmEnd(true)} disabled={!!busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-tc-button border border-tc-ink bg-tc-ink px-4 text-base font-semibold text-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash">Kết thúc trận</button>
              </div>
              {extendNote && (
                <p role="status" data-extend-note className="text-sm text-tc-ink border-l-2 border-tc-line-strong pl-3">{extendNote}</p>
              )}
              <button type="button" onClick={() => setProjector(true)} className="w-full min-h-11 rounded-lg border border-tc-line-strong text-sm font-bold text-tc-ink hover:bg-tc-paper">Chiếu lên lớp (toàn màn hình)</button>
            </section>
          </div>

          <div className="space-y-5 min-w-0">
            <NewsList news={news} />
            {shownLegs && (
              <section aria-label="Hai đội" data-game-scene className="rounded-tc-card bg-slate-900 p-4 sm:p-5 space-y-2">
                <h2 className="font-bold text-white">Hai đội · trung bình câu đúng mỗi người</h2>
                <TeamRiver legs={shownLegs} finish={finishFor(live.view)} />
              </section>
            )}
            {lakeShown && (
              <section aria-label="Hồ chung hai đội" data-game-scene className="rounded-tc-card bg-slate-900 p-4 sm:p-5 space-y-2">
                <h2 className="font-bold text-white">Hồ chung · giỏ cá và Cá khủng của hai đội</h2>
                <TeamLake lake={lakeShown} />
              </section>
            )}
            {isClimb && live.view.status !== 'lobby' && (
              <section aria-label="Núi chung của cả lớp" data-game-scene className="rounded-tc-card bg-slate-900 p-4 sm:p-5 space-y-2">
                <h2 className="font-bold text-white">Núi chung · cả lớp và các đội dẫn đầu</h2>
                <TeamMountain view={live.view} />
              </section>
            )}
            {isTug && live.view.status !== 'lobby' && (
              <section aria-label="Kéo co hai đội" data-game-scene className="rounded-tc-card bg-slate-900 p-4 sm:p-5 space-y-2">
                <h2 className="font-bold text-white">Kéo co · dây theo câu đúng trung bình mỗi người của hai đội</h2>
                <TeamTug view={live.view} />
              </section>
            )}
            {isRaid && live.view.status !== 'lobby' && (
              <section aria-label="Cả lớp đánh Hổ Ba Mươi" data-game-scene className="rounded-tc-card bg-slate-900 p-4 sm:p-5 space-y-2">
                <h2 className="font-bold text-white">Đại chiến Boss · máu Hổ Ba Mươi và tổng sát thương của cả lớp</h2>
                <TeamRaid view={live.view} />
              </section>
            )}
            {!isClimb && !isTug && !isRaid && live.view.status !== 'lobby' && (
              // The standings are a game scene drawn for a dark ground: they keep it in both themes.
              <div data-game-scene className="rounded-tc-card bg-slate-950 p-3 text-slate-100">
                <ClassStandingsPanel view={live.view} ended={false} />
              </div>
            )}
            <Roster players={players} teams={isTeams} climb={isClimb} online={online} onKick={setKickTarget} />
          </div>
        </div>
      )}

      {confirmEnd && live && (
        <ConfirmEnd busy={busy === 'end'} onCancel={cancelEnd} onEnd={() => void control('end')} />
      )}
      {kickTarget && live && (
        <ConfirmKick name={kickTarget.nickname} busy={kickBusy} onCancel={cancelKick} onKick={() => void kick(kickTarget)} />
      )}
      {projector && data && (
        <Projector onClose={closeProjector} code={battle.code} link={joinLink} title={battle.topic} clock={live && clock ? clockLine(clock) : ''} view={data.view} joined={present.length} online={online} legs={shownLegs} lake={lakeShown} finish={finishFor(data.view)} names={present.map((p) => p.nickname)} news={news} />
      )}
    </TutorShell>
  );
}

function OpenPanel({ battle, gameName, minutes, setMinutes, busy, onOpen, ended, endedPlayers, onProject }: { battle: BattleInfo; gameName: string; minutes: MatchMinutes; setMinutes: (m: MatchMinutes) => void; busy: boolean; onOpen: () => void; ended: MatchView | null; endedPlayers: TutorPlayer[]; onProject: () => void }) {
  const want = questionsFor(minutes, battle.totalQuestions);
  // 30 minutes under 60 questions: its own warning (round 1b); other lengths: when material runs short.
  const thirty = minutes === 30 ? thirtyMinuteNote(battle.totalQuestions, 'open') : null;
  const short = minutes !== 30 && battle.totalQuestions < want.low;
  return (
    <div className="space-y-5">
      {ended && <EndedSummary view={ended} players={endedPlayers} onProject={onProject} />}
      <section aria-labelledby="open-title" className="rounded-tc-card border border-tc-line bg-tc-card p-5 space-y-4">
        <div>
          <h2 id="open-title" className="text-xl font-extrabold text-tc-ink">{ended ? 'Mở trận mới' : 'Mở trận lớp'}</h2>
          <p className="text-sm text-tc-ash mt-1">
            {gameName} · {levelLabel(battle.config.level)} · đấu trường có {battle.totalQuestions} câu
          </p>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-tc-ash mb-2">Độ dài trận</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {MATCH_MINUTES.map((m) => {
              const n = questionsFor(m, battle.totalQuestions);
              const stages = m === 10 ? 3 : 6;
              return (
                <label key={m} className={`flex min-h-11 cursor-pointer flex-col rounded-lg border-2 px-4 py-3 ${minutes === m ? 'border-tc-line-strong bg-tc-paper' : 'border-tc-line hover:border-tc-line-strong'}`}>
                  <span className="flex items-center gap-2">
                    <input type="radio" name="minutes" value={m} checked={minutes === m} onChange={() => setMinutes(m)} className="h-4 w-4 accent-tc-straw" />
                    <span className="text-lg font-black text-tc-ink">{m} phút</span>
                    {m === DEFAULT_MATCH_MINUTES && <span className="text-xs font-bold text-tc-ink">mặc định</span>}
                  </span>
                  <span className="text-sm text-tc-ash pl-6">{stages} chặng · mỗi em {countText(n)} câu</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        {short && (
          <p data-repeat-note className="text-sm text-tc-ink border-l-2 border-tc-line-strong pl-3">
            Trận {minutes} phút hỏi mỗi em {countText(want)} câu, đấu trường chỉ có {battle.totalQuestions} câu: câu đã hỏi sẽ quay lại ở dạng khác (đổi thứ tự đáp án, hoặc chỉ còn 2 lựa chọn).
          </p>
        )}
        {thirty && (
          <p data-repeat-note data-thirty-note className="text-sm text-tc-ink border-l-2 border-tc-line-strong pl-3">{thirty}</p>
        )}
        {paceTier(battle.totalQuestions) === 'large' && minutes === 30 && (
          <p className="text-sm text-tc-ash">Đấu trường từ 60 câu: trận 30 phút có 8–9 câu mỗi chặng.</p>
        )}
        <button type="button" onClick={onOpen} disabled={busy} className={`${tcButtonClasses()} disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash w-full sm:w-auto`}>
          {busy ? 'Đang mở…' : `Mở trận ${minutes} phút`}
        </button>
        <p className="text-xs text-tc-ash">Mở trận rồi, học sinh nhập mã để vào phòng chờ. Bạn bấm “Bắt đầu” khi cả lớp đã vào.</p>
      </section>
    </div>
  );
}

function EndedSummary({ view, players, onProject }: { view: MatchView; players: TutorPlayer[]; onProject: () => void }) {
  const climb = view.game === GameMode.MOUNTAIN_CLIMB;
  // The top of the class only, never who is last (engine endedTop).
  const top = endedTop(players, { byStars: climb });
  const fishing = view.game === GameMode.RIVER_FISHING;
  const tug = view.game === GameMode.TUG_OF_WAR;
  // Đại chiến Boss: the class's Boss only; no list of names, even here.
  const raid = view.game === GameMode.BOSS_RAID;
  const legs = view.play?.mode === 'teams' && !fishing && !tug && !raid ? teamLegs({ roster: view.roster, correct: view.scores.correct }) : null;
  const now = view.play?.mode === 'teams' && fishing ? lakeTeams({ roster: view.roster, correct: view.scores.correct }) : null;
  const lake = now && lakeWithCount(now, view.result?.bigFish);
  // The server's verdict (mean right answers, then mean stars, else a draw).
  const result = view.result?.kind === 'class' ? view.result : null;
  const winner = result?.winner === 'A' || result?.winner === 'B' ? `${TEAM_NAMES[result.winner]} thắng` : result?.winner === 'draw' ? 'Hai đội hoà' : null;
  return (
    <section aria-label="Trận vừa xong" data-ended data-game-scene className="rounded-tc-card bg-slate-950 text-slate-100 p-5 space-y-3">
      <h2 className="font-bold text-white">Trận vừa xong · {players.length} em tham gia</h2>
      {(legs || lake || tug) && winner && <p data-winner className="text-lg font-black text-amber-300">{winner}</p>}
      {lake && <TeamLake lake={lake} />}
      {legs && (
        <p className="text-sm text-slate-300">
          {TEAM_NAMES.A}: trung bình {legText(legs.A.legs)} câu đúng mỗi người · {TEAM_NAMES.B}: {legText(legs.B.legs)}
        </p>
      )}
      {top.length > 0 && !raid && (
        <ol aria-label="Các em dẫn đầu" data-ended-top={top.length} className="text-sm space-y-1">
          {top.map((p, i) => (
            <li key={p.id} className="flex justify-between gap-3 bg-slate-950 px-3 py-1.5">
              <span className="min-w-0 truncate">{i + 1}. {p.nickname}</span>
              <span className="shrink-0 font-mono text-amber-300">{climb ? `${p.stars} bậc · ` : ''}{p.correct}/{p.answered} đúng</span>
            </li>
          ))}
        </ol>
      )}
      {players.length > 0 && (climb ? <TeamMountain view={view} /> : tug ? <TeamTug view={view} /> : raid ? <TeamRaid view={view} /> : <ClassStandingsPanel view={view} ended />)}
      {players.length > 0 && (
        <button type="button" onClick={onProject} className="w-full min-h-11 rounded-lg border border-slate-600 text-sm font-bold text-slate-200 hover:bg-white/10">Chiếu kết quả lên lớp (toàn màn hình)</button>
      )}
      <p className="text-xs text-slate-500">Kết quả từng em đã được máy chủ lưu; xem chi tiết ở bảng chẩn đoán của đấu trường.</p>
    </section>
  );
}

function JoinCard({ code, link, size }: { code: string | null; link: string | null; size: number }) {
  const [qr, setQr] = useState<{ link: string; url: string } | null>(null);
  useEffect(() => {
    if (!link) return;
    let off = false;
    QRCode.toDataURL(link, { width: size * 2, margin: 1, color: { dark: '#020617', light: '#ffffff' } })
      .then((url) => !off && setQr({ link, url }))
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [link, size]);
  return (
    <section aria-label="Mã vào trận" className="rounded-tc-card border border-tc-line bg-tc-card px-6 py-5 text-center space-y-3">
      <p className="text-base font-semibold text-tc-ash">Mã vào trận</p>
      {code ? (
        <p data-code className="font-mono text-5xl font-black tracking-[0.2em] text-tc-ink" aria-label={`Mã ${code.split('').join(' ')}`}>{code}</p>
      ) : (
        <p className="text-sm text-tc-ash">Đấu trường chưa có mã ngắn: dùng QR.</p>
      )}
      {qr && qr.link === link && (
        // eslint-disable-next-line @next/next/no-img-element -- data URL made in the browser
        <img src={qr.url} alt="QR vào trận" width={size} height={size} className="mx-auto rounded-tc-input border border-tc-line-strong bg-white p-1.5" />
      )}
      <p className="text-sm text-tc-ash">Học sinh vào trang chủ, nhập mã, hoặc quét QR.</p>
    </section>
  );
}

function Roster({ players, teams, climb = false, online, onKick }: { players: TutorPlayer[]; teams: boolean; climb?: boolean; online: number; onKick: (p: TutorPlayer) => void }) {
  const present = players.filter((p) => !p.left);
  const order = [...players].sort((a, b) => Number(a.left) - Number(b.left) || Number(b.online) - Number(a.online) || a.nickname.localeCompare(b.nickname, 'vi'));
  return (
    <section aria-labelledby="roster-title" className="rounded-tc-card border border-tc-line bg-tc-card p-4 sm:p-5 space-y-3">
      <h2 id="roster-title" className="font-bold text-tc-ink">
        <span data-joined={present.length}>{present.length} em đã vào</span> · <span className="text-tc-sea-text">{online} đang online</span>
      </h2>
      {players.length === 0 ? (
        <p className="text-sm text-tc-ash">Chưa có em nào. Đưa mã hoặc QR cho cả lớp.</p>
      ) : (
        <ul className="grid gap-1.5 sm:grid-cols-2" aria-label="Học sinh trong trận">
          {order.map((p) => {
            const state = p.kicked ? 'đã mời ra' : p.left ? 'đã rời' : p.online ? 'online' : 'mất kết nối';
            return (
              <li key={p.id} data-player={p.id} className={`flex items-center gap-2 bg-tc-paper px-3 py-2 text-sm ${p.left ? 'opacity-50' : ''}`}>
                <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.left ? 'bg-tc-line' : p.online ? 'bg-tc-straw' : 'bg-tc-straw'}`} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="text-tc-ink">{p.nickname}</span>
                  {p.account && <span className="ml-1 text-xs font-bold text-tc-sea-text" title="Đăng nhập bằng tài khoản lớp: kết quả lưu cho em" data-account>✓ TK</span>}
                  <span className="sr-only">, {p.account ? 'có tài khoản, ' : ''}{state}</span>
                </span>
                {teams && (p.team === 'A' || p.team === 'B') && (
                  <span className={`shrink-0 rounded px-1.5 text-xs font-bold ${p.team === 'A' ? 'bg-tc-sea-surface text-tc-sea-text' : 'border border-tc-line-strong text-tc-ink'}`}>{TEAM_NAMES[p.team]}</span>
                )}
                {climb && p.grp !== null && <span className="shrink-0 rounded bg-tc-sea-surface px-1.5 text-xs font-bold text-tc-sea-text">Đội {p.grp}</span>}
                {climb && <span className="shrink-0 font-mono text-xs text-tc-ink" aria-label={`ở bậc ${p.stars}`} data-steps={p.stars}>⛰️{p.stars}</span>}
                <span className="shrink-0 font-mono text-xs text-tc-ash" aria-label={`${p.correct} câu đúng trên ${p.answered} câu đã trả lời`}>{p.correct}/{p.answered}</span>
                {!p.left && !p.online && <span className="shrink-0 text-xs text-tc-ink" aria-hidden>mất kết nối</span>}
                {p.left && <span className="shrink-0 text-xs text-tc-ash" aria-hidden>{p.kicked ? 'đã mời ra' : 'đã rời'}</span>}
                {!p.left && (
                  <button type="button" onClick={() => onKick(p)} className="shrink-0 min-h-8 rounded border border-tc-line-strong px-2 text-xs font-bold text-tc-ash hover:border-tc-line-strong hover:text-tc-ink" aria-label={`Mời ${p.nickname} ra khỏi phòng`}>
                    Mời ra
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ConfirmEnd({ busy, onCancel, onEnd }: { busy: boolean; onCancel: () => void; onEnd: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancel.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-tc-on-straw/70 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="end-title" aria-describedby="end-body" className="w-full max-w-sm rounded-tc-card border border-tc-line bg-tc-card p-6 space-y-4">
        <h2 id="end-title" className="text-xl font-extrabold text-tc-ink">Kết thúc trận?</h2>
        <p id="end-body" className="text-sm text-tc-ash">Cả lớp dừng chơi ngay. Máy chủ lưu kết quả của từng em. Không mở lại được trận này.</p>
        <div className="grid grid-cols-2 gap-3">
          <button ref={cancel} type="button" onClick={onCancel} className={`${tcButtonClasses({ variant: 'secondary' })} disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash`}>Chơi tiếp</button>
          <button type="button" onClick={onEnd} disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-tc-button border border-tc-ink bg-tc-ink px-4 text-base font-semibold text-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash">{busy ? 'Đang kết thúc…' : 'Kết thúc'}</button>
        </div>
      </div>
    </div>
  );
}

function ConfirmKick({ name, busy, onCancel, onKick }: { name: string; busy: boolean; onCancel: () => void; onKick: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancel.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-tc-on-straw/70 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="kick-title" aria-describedby="kick-body" className="w-full max-w-sm rounded-tc-card border border-tc-line bg-tc-card p-6 space-y-4">
        <h2 id="kick-title" className="text-xl font-extrabold text-tc-ink break-words">Mời {name} ra khỏi phòng?</h2>
        <p id="kick-body" className="text-sm text-tc-ash">Em sẽ thấy thông báo và về màn nhập mã, không vào lại trận này được. Kết quả em đã chơi vẫn được giữ và vẫn tính vào đội.</p>
        <div className="grid grid-cols-2 gap-3">
          <button ref={cancel} type="button" onClick={onCancel} className={`${tcButtonClasses({ variant: 'secondary' })} disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash`}>Huỷ</button>
          <button type="button" onClick={onKick} disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-tc-button border border-tc-ink bg-tc-ink px-4 text-base font-semibold text-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus disabled:cursor-not-allowed disabled:border-dashed disabled:border-tc-line-strong disabled:bg-transparent disabled:text-tc-ash">{busy ? 'Đang mời ra…' : 'Mời ra'}</button>
        </div>
      </div>
    </div>
  );
}

function NewsList({ news, big = false }: { news: News[]; big?: boolean }) {
  return (
    <ul aria-live="polite" aria-label="Tin trận đấu" className={`space-y-2 ${news.length ? '' : 'sr-only'}`}>
      {news.map((n) => (
        <li key={n.id} data-news={n.tone} className={`rounded-tc-card border font-bold ${n.tone === 'boss' ? 'border-tc-ink bg-tc-ink text-tc-paper' : 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text'} ${big ? 'px-5 py-3 text-2xl md:text-4xl' : 'px-3 py-2 text-sm'}`}>
          {n.text}
          {n.count > 1 && <span className="ml-2 font-black opacity-80">×{n.count}</span>}
        </li>
      ))}
    </ul>
  );
}

function Projector({ onClose, code, link, title, clock, view, joined, online, legs, lake, finish, names, news }: { onClose: () => void; code: string | null; link: string | null; title: string; clock: string; view: MatchView; joined: number; online: number; legs: TeamLegs | null; lake: LakeTeams | null; finish: number; names: string[]; news: News[] }) {
  const status = view.status;
  const climb = view.game === GameMode.MOUNTAIN_CLIMB;
  const tug = view.game === GameMode.TUG_OF_WAR;
  const raid = view.game === GameMode.BOSS_RAID;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    el?.focus();
    // Full screen when the browser allows it; the overlay already covers the page otherwise.
    el?.requestFullscreen?.().catch(() => undefined);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !document.fullscreenElement && onClose();
    const fs = () => !document.fullscreenElement && onClose();
    window.addEventListener('keydown', key);
    document.addEventListener('fullscreenchange', fs);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('fullscreenchange', fs);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [onClose]);
  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Chiếu lên lớp" data-projector data-game-scene className="fixed inset-0 z-50 overflow-auto bg-slate-950 text-white p-6 md:p-10 outline-none">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-amber-300 text-sm font-bold uppercase tracking-[0.18em]">{STATUS_TEXT[status]}</p>
            <h2 className="text-2xl md:text-4xl font-extrabold break-words">{title}</h2>
            <p className="mt-1 text-lg md:text-2xl font-bold tabular-nums text-slate-200">{clock}</p>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 min-h-11 rounded-lg border border-slate-500 px-4 text-sm font-bold hover:bg-white/10">Thoát chiếu</button>
        </div>
        <NewsList news={news} big />
        {status === 'ended' ? (
          // The final result: the team means and the leader, the class's progress. No names.
          <div className="flex-1 space-y-6">
            {legs && <TeamRiver legs={legs} finish={finish} big />}
            {lake && <TeamLake lake={lake} big />}
            {climb ? <TeamMountain view={view} big /> : tug ? <TeamTug view={view} big /> : raid ? <TeamRaid view={view} big /> : <ClassStandingsPanel view={view} ended big teamCards={!lake} />}
          </div>
        ) : (
          <div className="grid flex-1 gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:items-center">
            <JoinCard code={code} link={link} size={status === 'lobby' ? 260 : 180} />
            <div className="space-y-5 min-w-0">
              <p className="text-3xl md:text-5xl font-black">{joined} em đã vào <span className="text-emerald-300 text-xl md:text-3xl">· {online} online</span></p>
              {legs && <TeamRiver legs={legs} finish={finish} big />}
              {lake && <TeamLake lake={lake} big />}
              {status === 'lobby' ? (
                !legs && !lake && (
                  <ul aria-label="Các em đã vào" className="flex flex-wrap gap-2">
                    {names.map((n, i) => (
                      <li key={`${n}-${i}`} className="rounded-lg bg-white/10 px-3 py-1.5 text-lg md:text-2xl font-bold">{n}</li>
                    ))}
                  </ul>
                )
              ) : climb ? (
                <TeamMountain view={view} big />
              ) : tug ? (
                <TeamTug view={view} big />
              ) : raid ? (
                <TeamRaid view={view} big />
              ) : (
                <ClassStandingsPanel view={view} ended={false} big teamCards={!lake} />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
