import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import nextConfig from '../next.config';
import { linkSegments, listRoutes, routeTakes } from './helpers/linkGraph';

// /tutor is Bàn làm việc (N2): an old next.config redirect (/tutor → /tutor/create) ran before the page
// and kept showing the Game Studio. No redirect may shadow a page that exists in app/.

const ROOT = join(__dirname, '..', '..');

/** Redirects kept on purpose over an existing page: { source: reason }. None today. */
const INTENDED_OVER_A_PAGE: Record<string, string> = {};

async function redirects(): Promise<{ source: string; destination: string }[]> {
  return (await nextConfig.redirects?.()) ?? [];
}

describe('next.config redirects', () => {
  it('(a) no redirect from /tutor: the page renders Bàn làm việc (TutorHome)', async () => {
    const list = await redirects();
    assert.ok(!list.some((r) => r.source.replace(/\/+$/, '') === '/tutor'), JSON.stringify(list));
    assert.match(readFileSync(join(ROOT, 'app/tutor/page.tsx'), 'utf8'), /return <TutorHome \/>;/);
  });

  it('(b) no redirect source is a route that has an app/**/page.tsx (unless listed on purpose)', async () => {
    const routes = listRoutes(ROOT);
    const shadowing = (await redirects())
      .filter((r) => !/[:(*]/.test(r.source)) // a pattern source (":path*") is not one page
      .filter((r) => routes.some((route) => routeTakes(route, linkSegments(r.source))))
      .filter((r) => !(r.source in INTENDED_OVER_A_PAGE))
      .map((r) => `${r.source} → ${r.destination}`);
    assert.deepEqual(shadowing, []);
  });

  it('the Studio header links back to Bàn làm việc (≥ 44 px, 16 px)', () => {
    const studio = readFileSync(join(ROOT, 'app/tutor/create/page.tsx'), 'utf8');
    assert.match(studio, /<Link href="\/tutor" className="inline-flex min-h-11 items-center text-base[^"]*">Bàn làm việc<\/Link>/);
  });
});
