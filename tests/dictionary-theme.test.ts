import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

const SCOPE_DIRS = [
  'app/dictionary-demo',
  'app/ipa-demo',
  'src/components/dictionary',
  'src/components/grammar',
  'src/components/ipa',
];

const PAGE_ROOT_MAP: Record<string, string> = {
  'app/dictionary-demo/page.tsx': 'src/components/dictionary/DictionaryHome.tsx',
  'app/dictionary-demo/dang-bai-ky-thi/page.tsx': 'src/components/grammar/ExamFormatsPage.tsx',
  'app/ipa-demo/page.tsx': 'src/components/ipa/IpaChartView.tsx',
  'app/ipa-demo/listening/page.tsx': 'src/components/ipa/ListeningView.tsx',
  'app/ipa-demo/review/page.tsx': 'src/components/ipa/ReviewView.tsx',
};

function walkTsxFiles(dirRel: string): string[] {
  const full = path.join(ROOT, dirRel);
  if (!fs.existsSync(full)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const rel = path.join(dirRel, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsxFiles(rel));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      results.push(rel);
    }
  }
  return results.sort();
}

const FORBIDDEN_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: 'hardcoded hex color', regex: /#[0-9A-Fa-f]{3,8}\b/g },
  { label: 'slate/zinc/neutral/gray palette', regex: /\b(?:bg|text|border|ring|divide|outline|from|to|via)-(?:slate|zinc|neutral|gray)-\d{2,3}\b/g },
  { label: 'bg-white / bg-black / text-white', regex: /\b(?:bg-white|bg-black|text-white)\b/g },
  { label: 'legacy theme token (bg-background/text-background/text-foreground)', regex: /\b(?:bg-background|text-background|text-foreground)\b/g },
  { label: 'drop shadow', regex: /\bshadow-(?:sm|md|lg|xl|2xl)\b/g },
  { label: 'decorative gradient', regex: /\bbg-gradient-to-[a-z]+\b/g },
];

test('all dictionary, grammar, and IPA TSX files use tc-* theme tokens without forbidden hardcoded colors', () => {
  const files = SCOPE_DIRS.flatMap(walkTsxFiles);
  assert.ok(files.length >= 14, `Expected at least 14 TSX files in scope, found ${files.length}`);

  const violations: string[] = [];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    // Strip single-line comments so prose comments don't cause false positives
    const withoutComments = content.replace(/^\s*\/\/.*$/gm, '');
    for (const { label, regex } of FORBIDDEN_PATTERNS) {
      const matches = withoutComments.match(regex);
      if (matches) {
        violations.push(`${rel}: ${label} -> ${Array.from(new Set(matches)).join(', ')}`);
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Found forbidden hardcoded styles in scope:\n${violations.join('\n')}`,
  );
});

test('every page in dictionary-demo and ipa-demo mounts data-tc-page and TcSiteBar', () => {
  for (const [pageRel, rootComponentRel] of Object.entries(PAGE_ROOT_MAP)) {
    const pageSrc = fs.readFileSync(path.join(ROOT, pageRel), 'utf8');
    const rootSrc = fs.readFileSync(path.join(ROOT, rootComponentRel), 'utf8');
    const combined = `${pageSrc}\n${rootSrc}`;

    assert.ok(
      combined.includes('data-tc-page'),
      `${pageRel} (${rootComponentRel}) must set data-tc-page on its root element`,
    );
    assert.ok(
      combined.includes('<TcSiteBar'),
      `${pageRel} (${rootComponentRel}) must render <TcSiteBar />`,
    );
  }
});

test('grammar DraftBadge is preserved', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/components/grammar/GrammarTopicPage.tsx'),
    'utf8',
  );
  assert.ok(src.includes('export function DraftBadge'), 'DraftBadge must remain exported');
  assert.ok(src.includes('Chưa duyệt'), 'DraftBadge text must remain intact');
});
