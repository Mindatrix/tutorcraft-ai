import { NextResponse, type NextRequest } from 'next/server';
import { gateDecision, hasCookie, LOGIN_GATE_ENV, loginGateOn, STUDENT_COOKIE, TUTOR_MARK_COOKIE } from './src/server/loginGate';

// Front-line protection for every /api route (Next 16 "proxy", formerly middleware):
//  - sliding-window rate limits per IP (class-sized, see below) and per battle-session token
//  - stricter limits on the expensive / scoring routes
//  - request size cap and a cross-site POST block
// Route handlers keep their own limits too (defence in depth).
// Memory is per server instance: behind several instances or a CDN edge, move
// these counters to a shared store (e.g. Redis/Upstash) — see README note.

type Rule = { limit: number; windowMs: number };

// Per-IP limits are sized for a whole class behind ONE school / tutoring-centre Wi-Fi (NAT):
// ~60 students share an IP. Abuse is held back per battle-session token (one per student)
// and by the per-tutor limits in the route handlers.
const GLOBAL_IP: Rule = { limit: 1500, windowMs: 60_000 };
const PER_TOKEN: Rule = { limit: 150, windowMs: 60_000 };
const ROUTE_RULES: { path: string; exact?: boolean; method?: string; scope: 'ip' | 'token'; rule: Rule }[] = [
  { path: '/api/generate-battle', method: 'POST', scope: 'ip', rule: { limit: 12, windowMs: 60_000 } },
  { path: '/api/battles', method: 'POST', scope: 'ip', rule: { limit: 30, windowMs: 60_000 } },
  // Joining a battle (the start of a session), not the answers under /api/session/*.
  { path: '/api/session', exact: true, method: 'POST', scope: 'ip', rule: { limit: 150, windowMs: 60_000 } },
  { path: '/api/battle-result', method: 'POST', scope: 'ip', rule: { limit: 150, windowMs: 60_000 } },
  // Class match: joining is per IP (the whole class at once).
  { path: '/api/match/join', method: 'POST', scope: 'ip', rule: { limit: 150, windowMs: 60_000 } },
  { path: '/api/battle-result', method: 'POST', scope: 'token', rule: { limit: 10, windowMs: 60_000 } },
  // Student sign-in (class code + name + PIN): a whole class at once from one Wi-Fi; the route
  // also limits per class code and keeps its own lock per student.
  { path: '/api/student/login', method: 'POST', scope: 'ip', rule: { limit: 120, windowMs: 60_000 } },
  { path: '/api/student/pin', method: 'POST', scope: 'ip', rule: { limit: 60, windowMs: 60_000 } },
];
const MAX_BODY_BYTES = 6 * 1024 * 1024;

const hits = new Map<string, number[]>();

/** Sliding window: keeps request timestamps per key. Returns seconds to wait, or 0. */
function check(key: string, rule: Rule, now: number): number {
  const since = now - rule.windowMs;
  const list = (hits.get(key) ?? []).filter((t) => t > since);
  if (list.length >= rule.limit) {
    hits.set(key, list);
    return Math.max(1, Math.ceil((list[0] + rule.windowMs - now) / 1000));
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 20_000) {
    for (const [k, v] of hits) if (!v.length || v[v.length - 1] < since) hits.delete(k);
  }
  return 0;
}

function ipOf(req: NextRequest): string {
  return (req.headers.get('x-forwarded-for')?.split(',')[0] || req.headers.get('x-real-ip') || 'local').trim();
}

function tooMany(retryAfter: number, scope: string) {
  return NextResponse.json(
    { error: `Quá nhiều yêu cầu (${scope}). Thử lại sau ${retryAfter}s.` },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } },
  );
}

/**
 * Cổng đăng nhập for the pages (src/server/loginGate.ts): off unless REQUIRE_LOGIN_GATE is on (server
 * only). Reads only whether a session cookie exists: no network, no database. The redirect carries no
 * page content and nothing is logged (no class code, PIN or token).
 */
function gate(req: NextRequest) {
  const cookie = req.headers.get('cookie');
  const d = gateDecision({
    on: loginGateOn(process.env[LOGIN_GATE_ENV]),
    pathname: req.nextUrl.pathname,
    search: req.nextUrl.search,
    hasTutor: hasCookie(cookie, TUTOR_MARK_COOKIE),
    hasStudent: hasCookie(cookie, STUDENT_COOKIE),
  });
  if (d.action === 'pass') return NextResponse.next();
  const res = NextResponse.redirect(new URL(d.to, req.nextUrl.origin), 307);
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export function proxy(req: NextRequest) {
  const now = Date.now();
  const { pathname } = req.nextUrl;
  // Pages (the matcher below also sends them here): only the sign-in gate, never the API limits.
  if (pathname !== '/api' && !pathname.startsWith('/api/')) return gate(req);
  const ip = ipOf(req);

  if (req.method === 'POST') {
    const len = Number(req.headers.get('content-length') ?? 0);
    if (len > MAX_BODY_BYTES) return NextResponse.json({ error: 'Payload quá lớn.' }, { status: 413 });

    // Browsers always send Origin on cross-site POSTs: block other sites from driving our API.
    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== req.headers.get('host')) {
      return NextResponse.json({ error: 'Cross-site request blocked.' }, { status: 403 });
    }
  }

  let wait = check(`ip:${ip}`, GLOBAL_IP, now);
  if (wait) return tooMany(wait, 'IP');

  const token = req.headers.get('x-battle-session');
  if (token) {
    wait = check(`tok:${token.slice(-32)}`, PER_TOKEN, now);
    if (wait) return tooMany(wait, 'phiên đấu');
  }

  for (const r of ROUTE_RULES) {
    const hit = r.exact ? pathname === r.path : pathname === r.path || pathname.startsWith(`${r.path}/`);
    if (!hit || (r.method && r.method !== req.method)) continue;
    if (r.scope === 'token' && !token) continue; // no token: the route answers 401 anyway
    const who = r.scope === 'token' ? `tok:${token!.slice(-32)}` : `ip:${ip}`;
    wait = check(`route:${r.path}:${r.scope}:${who}`, r.rule, now);
    if (wait) return tooMany(wait, r.path);
  }
  return NextResponse.next();
}

// The API (rate limits) and every page (sign-in gate); never the static files of Next.js.
export const config = {
  matcher: ['/api/:path*', '/((?!api/|_next/static/|_next/image/|favicon\\.ico$).*)'],
};
