'use client';

import { placeOpen, PLAY_CHOICES, playChoicesOn, PLAY_PLACES, type PlayChoiceId, type PlayPlace } from '../../config/playChoices';

// Game Studio step 1 (owner, 05/12/2026): what the students play, one choice, then "Ở nhà / Trên lớp"
// for the choices that ask it. Saved through config/playChoices (same fields as before).
// Đạt, 22/12/2026: every game of the catalog (PLAY_CHOICES) is shown. A game switched off in
// config/gameFlags (playChoicesOn leaves it out) is a "Sắp có" card: readable, not pickable.

/** Why a switched-off game cannot be picked yet. */
export const SOON_NOTE = 'Game đang được thử, chưa giao cho học sinh được.';

function Option({ on, onClick, title, sub, icon, soon, soonLabel = 'sắp có', soonNote, id }: { on: boolean; onClick: () => void; title: string; sub: string; icon?: string; soon?: boolean; soonLabel?: string; soonNote?: string; id?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      aria-disabled={soon || undefined}
      disabled={soon}
      onClick={onClick}
      data-play-choice={id}
      data-soon={soon || undefined}
      className={`flex min-h-11 items-start gap-3 rounded-tc-card border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${on ? 'border-tc-straw bg-tc-straw text-tc-on-straw' : soon ? 'cursor-not-allowed border-dashed border-tc-line-strong bg-tc-paper text-tc-ash' : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'}`}
    >
      {icon && <span aria-hidden className="text-2xl leading-none">{icon}</span>}
      <span className="min-w-0">
        <span className="block text-base font-bold">
          {title}
          {soon && <span className="ml-2 rounded-full border border-tc-line-strong px-2 py-0.5 align-middle text-sm font-semibold text-tc-ink">{soonLabel}</span>}
        </span>
        <span className={`block text-base ${on ? 'text-tc-on-straw' : 'text-tc-ash'}`}>{sub}</span>
        {soon && soonNote && <span className="mt-1 block text-base font-semibold text-tc-ink">{soonNote}</span>}
      </span>
    </button>
  );
}

export default function PlayPicker({ choice, place, onChange }: { choice: PlayChoiceId; place: PlayPlace; onChange: (choice: PlayChoiceId, place: PlayPlace) => void }) {
  const open = new Set(playChoicesOn().map((c) => c.id));
  const current = PLAY_CHOICES.find((c) => c.id === choice && open.has(c.id));
  const games = PLAY_CHOICES.filter((c) => c.game);
  const gamesOpen = games.filter((c) => open.has(c.id)).length;
  // A "sắp có" place (Leo núi: Trên lớp) is shown, not picked: the choice is saved at the open place.
  const shownPlace = current && !placeOpen(current.id, place) ? (PLAY_PLACES.find((p) => placeOpen(current.id, p.id))?.id ?? place) : place;
  return (
    <div className="space-y-5">
      <p className="text-base text-tc-ash" data-play-count>
        {games.length} trò chơi · {gamesOpen} chơi được ngay{games.length > gamesOpen ? ` · ${games.length - gamesOpen} sắp có` : ''}
      </p>
      <div role="radiogroup" aria-label="Trò chơi" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {PLAY_CHOICES.map((c) => {
          const soon = !open.has(c.id);
          return (
            <Option key={c.id} id={c.id} on={!soon && c.id === choice} soon={soon} soonLabel="Sắp có" soonNote={SOON_NOTE} onClick={() => !soon && onChange(c.id, place)} title={c.name} sub={c.blurb} icon={c.icon} />
          );
        })}
      </div>
      {current?.asksPlace && (
        <div>
          <p className="mb-2 text-sm font-semibold text-tc-ash" id="play-place">Học sinh làm ở đâu?</p>
          <div role="radiogroup" aria-labelledby="play-place" className="grid grid-cols-2 gap-3">
            {PLAY_PLACES.map((p) => {
              const soon = !placeOpen(choice, p.id);
              return <Option key={p.id} on={p.id === shownPlace} soon={soon} onClick={() => !soon && onChange(choice, p.id)} title={p.name} sub={soon ? 'Cả lớp cùng leo: sắp có.' : p.blurb} />;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
