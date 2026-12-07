'use client';

import { classPlace, classStandings, meanText, type MatchView, type StandingRow } from '../../engine';

// Class match results (owner, 06/12/2026), on the student's result screen and the projector: each
// team's mean right answers per member, its total and its mean stars; who leads (mean right answers,
// then mean stars, else a draw); the class's progress. Never who is last: a student only sees their
// own place.

/** The roster with its scores. Who left (or was asked to leave) still counts. */
export function standingRowsOf(view: Pick<MatchView, 'roster' | 'scores'>): StandingRow[] {
  return view.roster.map((p) => ({ id: p.id, team: p.team, correct: view.scores.correct[p.id] ?? 0, stars: view.scores.players[p.id] ?? 0 }));
}

export default function ClassStandingsPanel({
  view,
  meId = null,
  ended,
  big = false,
  teamCards = true,
}: {
  view: Pick<MatchView, 'roster' | 'scores'>;
  meId?: string | null;
  /** The match is over: "thắng" / "hoà" instead of "dẫn đầu" / "ngang nhau". */
  ended: boolean;
  /** Projector size. */
  big?: boolean;
  /** false: the two teams' cards are shown elsewhere (Câu cá's lake): only the leader and the class. */
  teamCards?: boolean;
}) {
  const rows = standingRowsOf(view);
  const s = classStandings(rows);
  const place = meId ? classPlace(rows, meId) : null;
  const lead = s.teams
    ? s.leader === 'draw'
      ? ended ? '🤝 Hai đội hoà nhau' : '🤝 Hai đội đang ngang nhau'
      : `🏆 ${s.teams.find((t) => t.team === s.leader)?.name} ${ended ? 'thắng' : 'đang dẫn đầu'}`
    : null;
  return (
    <section aria-label="Kết quả cả lớp" className={`border-l-4 border-sky-400 bg-white/5 text-left ${big ? 'p-6 space-y-4' : 'p-3 space-y-2'}`}>
      {lead && <p className={`text-center font-black ${big ? 'text-4xl' : 'text-base'}`}>{lead}</p>}
      {s.teams && teamCards && (
        <div className={`grid grid-cols-2 ${big ? 'gap-4' : 'gap-2'}`}>
          {s.teams.map((t) => (
            <div key={t.team} className={`min-w-0 border-t-4 bg-white/5 ${t.team === 'A' ? 'border-sky-400' : 'border-orange-400'} ${big ? 'p-4' : 'p-2'}`}>
              <div className={`font-bold ${big ? 'text-2xl' : 'text-sm'}`}>{t.name}</div>
              <div className={`font-display font-extrabold leading-tight ${big ? 'text-6xl' : 'text-2xl'}`}>{meanText(t.meanCorrect)}</div>
              <div className={`${big ? 'text-lg' : 'text-[11px]'} text-slate-300`}>câu đúng trung bình mỗi bạn</div>
              <dl className={`mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 ${big ? 'text-xl' : 'text-xs'} text-slate-300`}>
                <dt>Tổng câu đúng</dt>
                <dd className="text-right font-bold text-white">{t.totalCorrect}</dd>
                <dt>Sao trung bình</dt>
                <dd className="text-right font-bold text-amber-300">{meanText(t.meanStars)} ⭐</dd>
              </dl>
            </div>
          ))}
        </div>
      )}
      <p className={`text-center ${big ? 'text-2xl' : 'text-sm'} text-slate-200`}>
        Cả lớp: <b>{s.players}</b> bạn · <b>{s.totalCorrect}</b> câu đúng
      </p>
      {place && (
        <p className={`text-center font-bold text-emerald-300 ${big ? 'text-2xl' : 'text-sm'}`}>
          Em xếp thứ {place.place}/{place.of} trong lớp
        </p>
      )}
      {s.teams && (
        <p className={`text-center ${big ? 'text-base' : 'text-[11px]'} text-slate-400`}>
          Đội có số câu đúng trung bình mỗi bạn cao hơn thắng; bằng nhau thì xét sao trung bình, vẫn bằng thì hoà.
        </p>
      )}
    </section>
  );
}
