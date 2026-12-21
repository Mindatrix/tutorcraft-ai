import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildLinkGraph, linkGraphReport, linkSegments, listRoutes, orphans, routeTakes } from './helpers/linkGraph';

// N0 (21/12/2026): the link graph. (a) every internal path written in src/ and app/ goes to a page
// that exists: an error. (b) every page has a link in: only a warning for now (N6 turns it on).
// LINK_GRAPH_WRITE=1 npm test also writes docs/link-graph-report.md.

/** N6: set to true to make an orphan page fail the test. */
const ENFORCE_ORPHANS = false;

/** Pages reached from outside (typed, bookmarked, sent by a tutor, sign-in, search), internal pages. */
const ORPHAN_EXCEPTIONS = ['/', '/privacy', '/terms', '/credits', '/tools', '/tutor', '/student/me', '/game-kit-demo', '/tutor/reset-password'];

const ROOT = join(__dirname, '..', '..');
const graph = buildLinkGraph(ROOT);

describe('N0: the link graph', () => {
  it('finds the pages and the links (sanity)', () => {
    assert.ok(graph.routes.length >= 40, `routes: ${graph.routes.length}`);
    assert.ok(graph.links.length >= 50, `links: ${graph.links.length}`);
    for (const p of ['/', '/tools', '/tutor', '/student/me', '/flashcard-demo/deck/[id]']) assert.ok(graph.routes.some((r) => r.path === p), p);
  });

  it('route patterns: [id] takes one segment, a static route wins, ?query and #hash are ignored', () => {
    const routes = listRoutes(ROOT);
    const deck = routes.find((r) => r.path === '/flashcard-demo/deck/[id]/learn')!;
    assert.ok(routeTakes(deck, linkSegments('/flashcard-demo/deck/abc/learn?x=1#y')));
    assert.ok(routeTakes(deck, linkSegments('/flashcard-demo/deck/${id}/learn')));
    assert.ok(!routeTakes(deck, linkSegments('/flashcard-demo/deck/abc')));
    const login = routes.find((r) => r.path === '/student/login')!;
    assert.ok(routeTakes(login, linkSegments('/student/login?reason=bye')));
  });

  it('(a) every internal link goes to a page that exists', () => {
    const broken = graph.broken.map((b) => `${b.raw} at ${b.file}:${b.line}`);
    assert.deepEqual(broken, [], `broken links:\n${broken.join('\n')}`);
  });

  it('(b) orphan pages (no link in): a warning until N6', () => {
    const list = orphans(graph, ORPHAN_EXCEPTIONS);
    if (list.length) console.warn(`[link-graph] ${list.length} orphan page(s): ${list.join(', ')}`);
    if (ENFORCE_ORPHANS) assert.deepEqual(list, []);
    if (process.env.LINK_GRAPH_WRITE === '1') writeFileSync(join(ROOT, 'docs/link-graph-report.md'), linkGraphReport(graph, list, ORPHAN_EXCEPTIONS));
  });
});
