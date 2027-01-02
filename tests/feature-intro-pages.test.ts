import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import WritingIntroPage from '../app/gioi-thieu/luyen-viet/page';
import ListeningIntroPage from '../app/gioi-thieu/luyen-nghe/page';
import { homeTools } from '../src/components/home/homeData';

const ROOT = process.cwd();

const INTRO_FILES = [
  'app/gioi-thieu/luyen-viet/page.tsx',
  'app/gioi-thieu/luyen-nghe/page.tsx',
  'src/components/intro/FeatureIntroPage.tsx',
  'src/components/intro/IntroBand.tsx',
  'src/components/intro/IntroFeatureList.tsx',
  'src/components/intro/IntroHero.tsx',
];

test('feature-intro: 2 trang giới thiệu có data-tc-page, TcSiteBar, SiteFooter và dẫn đúng vào /writing-demo & /listening-demo', () => {
  const writingHtml = renderToStaticMarkup(createElement(WritingIntroPage));
  assert.match(writingHtml, /data-tc-page/);
  assert.match(writingHtml, /data-tc-site-bar/);
  // Nút quay về (02/01/2027): the intro pages are reached from Trang chủ, so they pass from=home on.
  assert.match(writingHtml, /href="\/writing-demo\?from=home"/);
  assert.match(writingHtml, /Vào luyện viết/);
  assert.match(writingHtml, /href="\/"/);
  assert.match(writingHtml, /Về trang chủ/);
  assert.match(writingHtml, /32 đề viết/);

  const listeningHtml = renderToStaticMarkup(createElement(ListeningIntroPage));
  assert.match(listeningHtml, /data-tc-page/);
  assert.match(listeningHtml, /data-tc-site-bar/);
  assert.match(listeningHtml, /href="\/listening-demo\?from=home"/);
  assert.match(listeningHtml, /Vào luyện nghe/);
  assert.match(listeningHtml, /href="\/"/);
  assert.match(listeningHtml, /Về trang chủ/);
  assert.match(listeningHtml, /70 bài nghe/);
});

test('feature-intro: thẻ trang bìa trỏ tới /gioi-thieu/luyen-viet và /gioi-thieu/luyen-nghe', () => {
  const tools = homeTools();
  const writing = tools.find((t) => t.id === 'writing');
  const listening = tools.find((t) => t.id === 'listening');
  assert.equal(writing?.href, '/gioi-thieu/luyen-viet');
  assert.equal(listening?.href, '/gioi-thieu/luyen-nghe');
});

test('feature-intro: không dùng màu cứng, bóng đổ, gradient hay border-l-4 trong app/gioi-thieu/** và src/components/intro/**', () => {
  const forbidden =
    /#[0-9a-fA-F]{3,8}\b|\b(?:bg|text|border|ring|from|to|via)-(?:slate|zinc|neutral|gray|white|black)\b|\b(?:bg|text|border)-(?:white|black)\/\d+|\b(?:shadow-(?:sm|md|lg|xl|2xl)|bg-gradient-|border-l-4|text-tc-straw)\b/;

  for (const rel of INTRO_FILES) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(forbidden);
      assert.equal(m, null, `${rel}:${i + 1} chứa màu/kiểu cấm: ${m?.[0]}`);
    }
  }
});
