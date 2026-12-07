'use client';

import { placeOpen, playChoicesOn, PLAY_PLACES, type PlayChoiceId, type PlayPlace } from '../../config/playChoices';

// Game Studio step 1 (owner, 05/12/2026): what the students play, one choice, then "Ở nhà / Trên lớp"
// for the choices that ask it. Saved through config/playChoices (same fields as before).

function Option({ on, onClick, title, sub, icon, soon }: { on: boolean; onClick: () => void; title: string; sub: string; icon?: string; soon?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      aria-disabled={soon || undefined}
      disabled={soon}
      onClick={onClick}
      className={`flex min-h-11 items-start gap-3 border-2 p-3 text-left transition ${on ? 'border-slate-950 bg-amber-300 text-slate-950 shadow-[4px_4px_0_#000]' : soon ? 'cursor-not-allowed border-dashed border-slate-700 text-slate-500' : 'border-slate-600 hover:border-amber-300'}`}
    >
      {icon && <span aria-hidden className="text-2xl leading-none">{icon}</span>}
      <span className="min-w-0">
        <span className="block text-sm font-extrabold">
          {title}
          {soon && <span className="ml-2 rounded-full border border-slate-600 px-2 py-0.5 align-middle text-[11px] font-bold text-slate-400">sắp có</span>}
        </span>
        <span className={`block text-xs ${on ? 'text-slate-800' : 'text-slate-400'}`}>{sub}</span>
      </span>
    </button>
  );
}

export default function PlayPicker({ choice, place, onChange }: { choice: PlayChoiceId; place: PlayPlace; onChange: (choice: PlayChoiceId, place: PlayPlace) => void }) {
  const choices = playChoicesOn();
  const current = choices.find((c) => c.id === choice);
  // A "sắp có" place (Leo núi: Trên lớp) is shown, not picked: the choice is saved at the open place.
  const shownPlace = current && !placeOpen(current.id, place) ? (PLAY_PLACES.find((p) => placeOpen(current.id, p.id))?.id ?? place) : place;
  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Trò chơi" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {choices.map((c) => (
          <Option key={c.id} on={c.id === choice} onClick={() => onChange(c.id, place)} title={c.name} sub={c.blurb} icon={c.icon} />
        ))}
      </div>
      {current?.asksPlace && (
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-300" id="play-place">Học sinh làm ở đâu?</p>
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
