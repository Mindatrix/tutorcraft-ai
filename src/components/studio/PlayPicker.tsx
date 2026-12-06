'use client';

import { playChoicesOn, PLAY_PLACES, type PlayChoiceId, type PlayPlace } from '../../config/playChoices';

// Game Studio step 1 (owner, 05/12/2026): what the students play, one choice, then "Ở nhà / Trên lớp"
// for the choices that ask it. Saved through config/playChoices (same fields as before).

function Option({ on, onClick, title, sub, icon }: { on: boolean; onClick: () => void; title: string; sub: string; icon?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={`flex min-h-11 items-start gap-3 border-2 p-3 text-left transition ${on ? 'border-slate-950 bg-amber-300 text-slate-950 shadow-[4px_4px_0_#000]' : 'border-slate-600 hover:border-amber-300'}`}
    >
      {icon && <span aria-hidden className="text-2xl leading-none">{icon}</span>}
      <span className="min-w-0">
        <span className="block text-sm font-extrabold">{title}</span>
        <span className={`block text-xs ${on ? 'text-slate-800' : 'text-slate-400'}`}>{sub}</span>
      </span>
    </button>
  );
}

export default function PlayPicker({ choice, place, onChange }: { choice: PlayChoiceId; place: PlayPlace; onChange: (choice: PlayChoiceId, place: PlayPlace) => void }) {
  const choices = playChoicesOn();
  const current = choices.find((c) => c.id === choice);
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
            {PLAY_PLACES.map((p) => (
              <Option key={p.id} on={p.id === place} onClick={() => onChange(choice, p.id)} title={p.name} sub={p.blurb} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
