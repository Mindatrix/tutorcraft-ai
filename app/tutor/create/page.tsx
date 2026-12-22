'use client';

import { useState } from 'react';
import Link from 'next/link';
import LessonStep, { DEFAULT_SETTINGS } from '../../../src/components/studio/LessonStep';
import PreviewStep from '../../../src/components/studio/PreviewStep';
import ShareStep from '../../../src/components/studio/ShareStep';
import TutorGate from '../../../src/components/auth/TutorGate';
import TutorShell from '../../../src/components/tutor/TutorShell';
import type { PublishedBattle, StudioDraft, StudioSettings } from '../../../src/components/studio/types';

const STEPS = ['Bài học', 'Thiết kế Đấu trường', 'Chia sẻ'];

export default function GameStudioPage() {
  return <TutorGate>{({ email, signOut }) => <GameStudio email={email} signOut={signOut} />}</TutorGate>;
}

function GameStudio({ email, signOut }: { email: string; signOut: () => void }) {
  const [settings, setSettings] = useState<StudioSettings>(DEFAULT_SETTINGS);
  const [draft, setDraft] = useState<StudioDraft | null>(null);
  const [published, setPublished] = useState<PublishedBattle | null>(null);
  const step = published ? 2 : draft ? 1 : 0;

  const reset = () => {
    setDraft(null);
    setPublished(null);
    window.scrollTo({ top: 0 });
  };

  // Light tutor frame (DESIGN.md, 21/12/2026): the tutor menu with "Giao bài" lit, the account line
  // with Đăng xuất, then the three steps. The steps themselves are unchanged.
  return (
    <TutorShell kicker="Soạn bài" title="Tạo trận từ bài học" email={email} signOut={signOut} current="create">
        <nav aria-label="Liên quan" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-base">
          <Link href="/tutor" className="inline-flex min-h-11 items-center text-base text-tc-focus underline underline-offset-4">Bàn làm việc</Link>
          <Link href="/tutor/battles" className="inline-flex min-h-11 items-center text-base text-tc-focus underline underline-offset-4">Đấu trường của tôi</Link>
        </nav>
        {/* One sea wave line as the divider at the top of the Studio (DESIGN bản 2). */}
        <svg aria-hidden="true" data-sea-wave viewBox="0 0 320 12" preserveAspectRatio="none" className="block h-3 w-full">
          <path d="M0 6 Q 5 0 10 6 T 20 6 Q 25 0 30 6 T 40 6 Q 45 0 50 6 T 60 6 Q 65 0 70 6 T 80 6 Q 85 0 90 6 T 100 6 Q 105 0 110 6 T 120 6 Q 125 0 130 6 T 140 6 Q 145 0 150 6 T 160 6 Q 165 0 170 6 T 180 6 Q 185 0 190 6 T 200 6 Q 205 0 210 6 T 220 6 Q 225 0 230 6 T 240 6 Q 245 0 250 6 T 260 6 Q 265 0 270 6 T 280 6 Q 285 0 290 6 T 300 6 Q 305 0 310 6 T 320 6" fill="none" stroke="var(--tc-sea-line)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
        {/* Progress: one thin bar, the current step a small straw label (no dashed rail, no big circles). */}
        <div className="rounded-tc-card border border-tc-line bg-tc-card p-4 space-y-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-tc-line" role="progressbar" aria-label="Tiến độ soạn bài" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
            <div className="h-full rounded-full bg-tc-ink" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
          </div>
          <ol className="grid grid-cols-3 gap-2" aria-label="Các bước">
            {STEPS.map((name, i) => (
              <li key={name} aria-current={i === step ? 'step' : undefined} className="min-w-0 text-center text-base">
                {i === step ? (
                  <span className="inline-flex max-w-full items-center rounded-tc-chip bg-tc-straw px-2 py-0.5 font-semibold text-tc-on-straw">{i + 1}. {name}</span>
                ) : (
                  <span className={i < step ? 'text-tc-ink' : 'text-tc-ash'}>{i < step ? '✓ ' : `${i + 1}. `}{name}</span>
                )}
              </li>
            ))}
          </ol>
        </div>

        {step === 0 && (
          <LessonStep
            initial={settings}
            onGenerated={(d) => {
              setSettings(d.settings);
              setDraft(d);
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {step === 1 && draft && (
          <PreviewStep
            draft={draft}
            onBack={() => setDraft(null)}
            onPublished={(p) => {
              setPublished(p);
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {step === 2 && published && <ShareStep battle={published} onNew={reset} />}
    </TutorShell>
  );
}
