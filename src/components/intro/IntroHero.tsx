import Link from 'next/link';
import { tcButtonClasses } from '../ui/TcButton';

const SECTION = 'mx-auto w-full max-w-5xl px-4';
const KICKER = 'text-xs font-bold uppercase tracking-[0.18em] text-tc-ash';

export interface IntroHighlight {
  readonly label: string;
  readonly value: string;
}

export interface IntroHeroProps {
  kicker: string;
  title: string;
  lead: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  highlightsTitle: string;
  highlights: readonly IntroHighlight[];
}

export function IntroHero({
  kicker,
  title,
  lead,
  primaryLabel,
  primaryHref,
  secondaryLabel = 'Về trang chủ',
  secondaryHref = '/',
  highlightsTitle,
  highlights,
}: IntroHeroProps) {
  return (
    <section
      aria-labelledby="intro-title"
      className="bg-tc-air"
      data-intro-hero
    >
      <div
        className={`${SECTION} grid gap-10 py-14 sm:py-20 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:items-center`}
      >
        <div className="min-w-0 space-y-5">
          <p className={KICKER}>{kicker}</p>
          <h1
            id="intro-title"
            className="break-words text-4xl font-semibold tracking-tight text-tc-ink sm:text-5xl"
          >
            {title}
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-tc-ink">{lead}</p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href={primaryHref}
              className={tcButtonClasses({ variant: 'primary', size: 'student' })}
              data-intro-cta="primary"
            >
              {primaryLabel}
            </Link>
            <Link
              href={secondaryHref}
              className={tcButtonClasses({
                variant: 'secondary',
                size: 'student',
              })}
              data-intro-cta="home"
            >
              {secondaryLabel}
            </Link>
          </div>
        </div>

        <aside
          aria-label={highlightsTitle}
          className="space-y-4 border-t border-tc-line-strong pt-5 md:border-l md:border-t-0 md:border-tc-line md:pl-8 md:pt-0"
        >
          <p className={KICKER}>{highlightsTitle}</p>
          <dl className="divide-y divide-tc-line">
            {highlights.map((item) => (
              <div
                key={item.label}
                className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
              >
                <dt className="text-base text-tc-ash">{item.label}</dt>
                <dd className="text-base font-semibold text-tc-ink">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </section>
  );
}
