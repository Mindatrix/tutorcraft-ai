import Link from 'next/link';
import { tcButtonClasses } from '../ui/TcButton';
import { tcCardClasses } from '../ui/TcCard';

const SECTION = 'mx-auto w-full max-w-5xl px-4';
const KICKER = 'text-xs font-bold uppercase tracking-[0.18em] text-tc-ash';
const BODY_FONT = { fontFamily: 'var(--font-tc-body)' } as const;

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

/** Đường sóng mỏng chân hero, đồng bộ với trang bìa. */
export function IntroSeaLine() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-intro-sea-line
      viewBox="0 0 480 16"
      preserveAspectRatio="none"
      className="block h-4 w-full"
    >
      <path
        d="M0 8 C 30 1, 50 1, 80 8 S 130 15, 160 8 S 210 1, 240 8 S 290 15, 320 8 S 370 1, 400 8 S 450 15, 480 8"
        fill="none"
        stroke="var(--tc-sea-line)"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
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
      className="bg-tc-sea-surface"
      data-intro-hero
    >
      <div
        className={`${SECTION} grid gap-10 py-14 sm:py-20 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:items-center`}
      >
        <div className="min-w-0 space-y-5">
          <p className={KICKER}>{kicker}</p>
          <h1
            id="intro-title"
            style={BODY_FONT}
            className="break-words text-4xl font-semibold leading-[1.15] tracking-tight text-tc-ink sm:text-5xl"
          >
            {title}
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-tc-ink">{lead}</p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href={primaryHref}
              className={tcButtonClasses({ size: 'student' })}
              data-intro-cta="primary"
            >
              {primaryLabel}
            </Link>
            <Link
              href={secondaryHref}
              className={tcButtonClasses({
                variant: 'secondary',
                size: 'student',
                className: 'bg-tc-card',
              })}
              data-intro-cta="home"
            >
              {secondaryLabel}
            </Link>
          </div>
        </div>

        <aside
          aria-label={highlightsTitle}
          className={tcCardClasses('default', 'space-y-4')}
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
      <IntroSeaLine />
    </section>
  );
}
