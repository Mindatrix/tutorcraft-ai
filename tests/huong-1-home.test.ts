import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import HomeTopBar from '../src/components/home/HomeTopBar';
import { HomeSteps, HomeWave } from '../src/components/home/HomePage';
import { HOME_HERO_SCRIM } from '../src/components/home/homeData';

// Hướng 1, bước 3 (Đạt, 22/12/2026): the home page on Hướng 1, keeping trang bìa v2's layout (the
// full-screen video hero). DESIGN.md lists it; one main button on the first screen; no gradient or
// shade anywhere but the hero scrim (which is flat).

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const PAGE = src('app/page.tsx');
const HOME = src('src/components/home/HomePage.tsx');
const HOME_FILES = ['app/page.tsx', ...['HomePage.tsx', 'HomeTopBar.tsx', 'HomeGamesStage.tsx', 'HomeFaqList.tsx', 'HomeArt.tsx', 'HomeMagneticLink.tsx', 'HomeHeroVideo.tsx', 'homeData.ts'].map((f) => `src/components/home/${f}`)];
const code = (f: string) => src(f).replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const hero = HOME.slice(HOME.indexOf('export function HomeHero('), HOME.indexOf('\nexport function ', HOME.indexOf('export function HomeHero(') + 1));

describe('Hướng 1: the home page', () => {
  it('is on Hướng 1 (data-tc-h1) with the tutor accent, and DESIGN.md lists it', () => {
    assert.match(PAGE, /<div data-tc-page data-tc-h1 data-tc-zone="tutor" /);
    const design = src('DESIGN.md');
    const listed = design.slice(design.indexOf('### Trang đã chuyển sang Hướng 1'), design.indexOf('### Gỡ thuộc tính'));
    assert.match(listed, /Trang bìa `\/`: `app\/page\.tsx`/);
  });

  it('the first screen has exactly one main button: the hero\'s "Mở bàn làm việc"; the bar and "Tôi là học sinh" are outlines', () => {
    const calls = [...hero.matchAll(/tcButtonClasses\(\{([\s\S]*?)\}\)/g)].map((m) => m[1]);
    assert.equal(calls.filter((c) => !/variant:/.test(c)).length, 1, 'one main button in the hero');
    assert.equal(calls.filter((c) => /variant: 'secondary'/.test(c)).length, 1, 'the student button is an outline');
    assert.match(hero, /<HomeMagneticLink href=\{HOME_TUTOR\.href\} className=\{tcButtonClasses\(\{ size: 'student'/);
    const bar = renderToStaticMarkup(createElement(HomeTopBar));
    assert.doesNotMatch(bar, /bg-tc-accent|bg-tc-straw/, 'no main button in the bar');
    assert.match(bar, /rounded-full border border-tc-ink[^"]*"[^>]*>Đăng nhập \/ Đăng ký</);
    // The hero stays the dark stage in both themes, its words light on the scrim.
    assert.match(hero, /data-theme="dark"/);
    assert.match(hero, /data-home-scrim className="absolute inset-0 -z-10 bg-tc-paper\/64"/);
    assert.equal(HOME_HERO_SCRIM, 0.64);
  });

  it('no gradient or shade anywhere on the home page; the hero scrim is one flat colour', () => {
    for (const f of HOME_FILES) assert.doesNotMatch(code(f), /gradient|bg-linear|bg-radial|shadow|drop-shadow|text-shadow/, f);
  });

  it('light waves between the bands, each the next band\'s colour on the one above', () => {
    assert.deepEqual([...PAGE.matchAll(/<HomeWave from="(\w+)" to="(\w+)" \/>/g)].map((m) => `${m[1]}>${m[2]}`), ['paper>air', 'air>paper', 'paper>air', 'air>paper']);
    const wave = renderToStaticMarkup(createElement(HomeWave, { from: 'paper', to: 'air' }));
    assert.match(wave, /^<div aria-hidden="true" data-home-wave="true" class="bg-tc-paper"><svg [^>]*class="block h-6 w-full sm:h-10 text-tc-air"/);
    assert.ok(wave.length < 2048, 'about 2 KB at most');
  });

  it('only what can be pressed is framed: the steps are a hairline timeline with pill numbers; game scenes are 16:9', () => {
    const steps = renderToStaticMarkup(createElement(HomeSteps));
    assert.equal((steps.match(/<li class="flex min-w-0 flex-col gap-2 border-t border-tc-sea-line pt-5">/g) ?? []).length, 3);
    assert.doesNotMatch(steps, /rounded-tc-card|border-tc-line-strong/);
    assert.match(steps, /rounded-full bg-tc-card px-3 py-0\.5[^"]*text-tc-sea-text">01</);
    assert.match(HOME, /data-game-scene className=\{`relative aspect-video /);
    assert.match(HOME, /rounded-full bg-tc-card px-3 py-0\.5 font-tc-body text-base font-semibold text-tc-ink">Sắp có</);
    // The tool and game cards are links: framed at ≥ 3:1 (#64748B).
    assert.equal((HOME.match(/rounded-tc-card border border-tc-line-strong bg-tc-card p-\d text-tc-ink hover:bg-tc-air/g) ?? []).length, 2);
  });

  it('the press of the magnetic main button keeps its 120ms (translate), the pull its own timing', () => {
    assert.match(src('src/components/home/HomeMagneticLink.tsx'), /transition: `transform \$\{pull\.on \? 160 : 420\}ms cubic-bezier\(0\.22, 1, 0\.36, 1\), translate 120ms ease-out`/);
  });
});
