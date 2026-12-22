import Link from 'next/link';
import { HomeWave } from '../home/HomePage';
import SiteFooter from '../site/SiteFooter';
import { tcButtonClasses } from '../ui/TcButton';
import { TcSiteBar } from '../ui/TcSiteBar';
import { IntroBand } from './IntroBand';
import {
  IntroFeatureList,
  IntroTutorList,
  type IntroFeatureItem,
  type IntroTutorStep,
} from './IntroFeatureList';
import { IntroHero, type IntroHighlight } from './IntroHero';

export interface FeatureIntroConfig {
  kicker: string;
  title: string;
  lead: string;
  primaryLabel: string;
  primaryHref: string;
  highlightsTitle: string;
  highlights: readonly IntroHighlight[];
  insideKicker: string;
  insideHeading: string;
  insideLead: string;
  insideItems: readonly IntroFeatureItem[];
  tutorHeading: string;
  tutorLead: string;
  tutorSteps: readonly IntroTutorStep[];
  closingHeading: string;
  closingText: string;
}

/** Khung dùng chung Hướng 1 cho các trang giới thiệu từng tính năng (/gioi-thieu/*). */
export function FeatureIntroPage({ config }: { config: FeatureIntroConfig }) {
  return (
    <div
      data-tc-page
      data-tc-h1
      data-tc-zone="tutor"
      className="min-h-screen overflow-x-hidden bg-tc-paper text-tc-ink"
    >
      <TcSiteBar />
      <main>
        <IntroHero
          kicker={config.kicker}
          title={config.title}
          lead={config.lead}
          primaryLabel={config.primaryLabel}
          primaryHref={config.primaryHref}
          highlightsTitle={config.highlightsTitle}
          highlights={config.highlights}
        />

        <HomeWave from="air" to="paper" />

        <IntroBand
          id="intro-inside"
          surface="paper"
          kicker={config.insideKicker}
          heading={config.insideHeading}
          lead={config.insideLead}
        >
          <IntroFeatureList
            items={config.insideItems}
            ariaLabel={config.insideHeading}
          />
        </IntroBand>

        <IntroBand
          id="intro-tutor"
          surface="card"
          kicker="Cho gia sư"
          heading={config.tutorHeading}
          lead={config.tutorLead}
        >
          <IntroTutorList steps={config.tutorSteps} />
        </IntroBand>

        <HomeWave from="paper" to="air" />

        <section aria-labelledby="intro-closing" className="bg-tc-air">
          <div className="mx-auto flex w-full max-w-5xl flex-col items-start gap-6 px-4 py-14 sm:py-20 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 space-y-2">
              <h2
                id="intro-closing"
                className="text-3xl font-semibold text-tc-ink sm:text-4xl"
              >
                {config.closingHeading}
              </h2>
              <p className="max-w-xl text-base leading-relaxed text-tc-ash">
                {config.closingText}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href={config.primaryHref}
                className={tcButtonClasses({
                  variant: 'secondary',
                  size: 'student',
                })}
                data-intro-cta="closing"
              >
                {config.primaryLabel}
              </Link>
              <Link
                href="/"
                className={tcButtonClasses({
                  variant: 'link',
                  size: 'student',
                })}
              >
                Về trang chủ
              </Link>
            </div>
          </div>
        </section>
      </main>
      <div className="bg-tc-paper">
        <SiteFooter tone="light" />
      </div>
    </div>
  );
}
