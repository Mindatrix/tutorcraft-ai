import type { ReactNode } from 'react';

const SECTION = 'mx-auto w-full max-w-5xl px-4';
const KICKER = 'text-xs font-bold uppercase tracking-[0.18em] text-tc-ash';
const H2 = 'mt-2 text-3xl font-semibold leading-tight text-tc-ink sm:text-4xl';

export type IntroBandSurface = 'paper' | 'card' | 'sea';

const SURFACE_CLASS: Record<IntroBandSurface, string> = {
  paper: 'bg-tc-paper',
  card: 'border-y border-tc-line bg-tc-card',
  sea: 'border-t border-tc-line bg-tc-sea-surface',
};

export interface IntroBandProps {
  id: string;
  surface: IntroBandSurface;
  kicker?: string;
  heading: string;
  lead?: string;
  children: ReactNode;
}

export function IntroBand({
  id,
  surface,
  kicker,
  heading,
  lead,
  children,
}: IntroBandProps) {
  return (
    <section aria-labelledby={id} className={SURFACE_CLASS[surface]}>
      <div className={`${SECTION} py-14 sm:py-20`}>
        {kicker && <p className={KICKER}>{kicker}</p>}
        <h2 id={id} className={H2}>
          {heading}
        </h2>
        {lead && (
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-tc-ash">
            {lead}
          </p>
        )}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}
