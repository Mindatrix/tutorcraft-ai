import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// N0 (21/12/2026): the site's link graph, read from the source. Routes = app/**/page.tsx; links =
// internal paths written in src/ and app/ (href, router.push/replace, redirect, location, the link
// lists: href: '…' keys and *_HREF / *_PATH constants). A path built from a variable is "uncertain",
// never an error. Used by tests/link-graph.test.ts (and its report, docs/link-graph-report.md).

export interface Route {
  path: string;
  segments: string[];
  file: string;
}

export interface FoundLink {
  /** As written, ?query and #hash dropped; `${…}` parts become ":var". */
  path: string;
  raw: string;
  file: string;
  line: number;
}

export interface Uncertain {
  expr: string;
  file: string;
  line: number;
}

export interface LinkGraph {
  routes: Route[];
  links: FoundLink[];
  uncertain: Uncertain[];
  broken: FoundLink[];
  /** Links with a variable part that no route can take: listed with the uncertain ones. */
  unresolved: FoundLink[];
  inbound: Map<string, number>;
}

const VAR = ':var';

function walk(dir: string, keep: (file: string) => boolean, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, keep, out);
    else if (keep(full)) out.push(full);
  }
  return out;
}

const rel = (root: string, f: string) => relative(root, f).split(sep).join('/');

/** Every page route in app/: route groups "(x)" dropped, [id] / [...rest] kept as patterns. */
export function listRoutes(root: string): Route[] {
  const app = join(root, 'app');
  return walk(app, (f) => /[\\/]page\.(tsx|ts|jsx|js)$/.test(f))
    .map((file) => {
      const dir = rel(app, file).replace(/\/?page\.(tsx|ts|jsx|js)$/, '');
      const segments = dir ? dir.split('/').filter((s) => !/^\(.*\)$/.test(s)) : [];
      return { path: `/${segments.join('/')}`, segments, file: rel(root, file) };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

const isDynamic = (seg: string) => /^\[.+\]$/.test(seg);
const isCatchAll = (seg: string) => /^\[\[?\.\.\..+\]\]?$/.test(seg);

/** Does `route` take this link path (segments, ":var" for a variable part)? */
export function routeTakes(route: Route, linkSegs: string[]): boolean {
  const r = route.segments;
  for (let i = 0; i < r.length; i += 1) {
    if (isCatchAll(r[i])) return linkSegs.length >= i + (r[i].startsWith('[[') ? 0 : 1);
    if (i >= linkSegs.length) return false;
    if (isDynamic(r[i])) continue;
    if (r[i] !== linkSegs[i]) return false;
  }
  return r.length === linkSegs.length;
}

/** "/a/b?x#y" → ["a","b"]; a segment with a `${…}` part → ":var". */
export function linkSegments(path: string): string[] {
  const clean = path.replace(/[?#].*$/, '').replace(/\/+$/, '');
  return clean
    .split('/')
    .filter(Boolean)
    .map((s) => (s.includes('${') || s === VAR ? VAR : decodeURIComponent(s)));
}

/** A string that names a page of this site (not /api, not a file in public/, not "//host"). */
function internalPath(s: string): boolean {
  if (!s.startsWith('/') || s.startsWith('//')) return false;
  const path = s.replace(/[?#].*$/, '');
  if (/^\/(api|_next|dev-assets)(\/|$)/.test(path)) return false;
  const last = path.split('/').pop() ?? '';
  if (/\.[a-z0-9]{2,5}$/i.test(last)) return false; // an asset: /audio/x.mp3, /icon.svg
  return true;
}

const STR = String.raw`(['"\x60])((?:\\.|(?!\1)[^\\])*?)\1`;
/** The builder pattern (last one): a value that is not a path is just some other string, never "uncertain". */
const RETURN_PATTERN = 6;
const LINK_PATTERNS: RegExp[] = [
  new RegExp(String.raw`\bhref=\s*["']([^"']*)["']`, 'g'),
  new RegExp(String.raw`\bhref=\{\s*${STR}\s*\}`, 'g'),
  new RegExp(String.raw`\b(?:router\.(?:push|replace|prefetch)|redirect|permanentRedirect|location\.(?:assign|replace))\(\s*${STR}`, 'g'),
  new RegExp(String.raw`\blocation\.href\s*=\s*${STR}`, 'g'),
  new RegExp(String.raw`\bhref:\s*${STR}`, 'g'),
  new RegExp(String.raw`\b(?:const|let)\s+[A-Z0-9_]*(?:HREF|PATH|HOME|CREATE|LESSONS|RESULTS|SIGN_IN|LINK)[A-Z0-9_]*\s*(?::[^=]+)?=\s*${STR}`, 'g'),
  // Link builders: `return '/…'` and `=> '/…'` (soloPlayHref, duel rooms, classLinks…).
  new RegExp(String.raw`(?:\breturn|=>)\s*(?:[\w.!]+\s*\?\s*)?${STR}`, 'g'),
];
/** A constant whose value is read above (TUTOR_CREATE…): `href={TUTOR_CREATE}` is then not uncertain. */
const CONST_NAME = /\b(?:export\s+)?(?:const|let)\s+([A-Z][A-Z0-9_]*)\s*(?::[^=]+)?=\s*(['"`])\//;
/** href={something} or router.push(something) that is not a plain string: uncertain. */
const UNCERTAIN_PATTERNS: RegExp[] = [
  /\bhref=\{(?!\s*['"`])([^}]{1,80})\}/g,
  /\b(?:router\.(?:push|replace)|redirect)\((?!\s*['"`])([^)]{1,80})\)/g,
];

/** The value of a match: the plain string (first pattern) or the quoted one. */
function valueOf(m: RegExpExecArray): string {
  return m.length === 2 ? m[1] : m[2];
}

export function scanLinks(root: string): { links: FoundLink[]; uncertain: Uncertain[] } {
  const files = [...walk(join(root, 'src'), (f) => /\.(tsx?|jsx?)$/.test(f)), ...walk(join(root, 'app'), (f) => /\.(tsx?|jsx?)$/.test(f))];
  const links: FoundLink[] = [];
  const uncertain: Uncertain[] = [];
  const known = new Set<string>();
  for (const full of files) {
    for (const text of readFileSync(full, 'utf8').split('\n')) {
      const c = CONST_NAME.exec(text);
      if (c) known.add(c[1]);
    }
  }
  for (const full of files) {
    const file = rel(root, full);
    const lines = readFileSync(full, 'utf8').split('\n');
    lines.forEach((text, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(text)) return; // comments
      const seen = new Set<string>();
      LINK_PATTERNS.forEach((re, k) => {
        re.lastIndex = 0;
        for (let m = re.exec(text); m; m = re.exec(text)) {
          const raw = valueOf(m);
          if (seen.has(`${m.index}`)) continue;
          seen.add(`${m.index}`);
          if (k === RETURN_PATTERN && !raw.startsWith('/')) continue;
          if (raw.startsWith('${')) {
            uncertain.push({ expr: raw, file, line: i + 1 });
            continue;
          }
          if (!internalPath(raw)) continue;
          links.push({ path: raw.replace(/[?#].*$/, '') || '/', raw, file, line: i + 1 });
        }
      });
      for (const re of UNCERTAIN_PATTERNS) {
        re.lastIndex = 0;
        for (let m = re.exec(text); m; m = re.exec(text)) {
          const expr = m[1].trim();
          if (known.has(expr)) continue; // its value is one of the links above
          uncertain.push({ expr, file, line: i + 1 });
        }
      }
    });
  }
  return { links, uncertain };
}

export function buildLinkGraph(root: string): LinkGraph {
  const routes = listRoutes(root);
  const { links, uncertain } = scanLinks(root);
  const inbound = new Map(routes.map((r) => [r.path, 0]));
  const broken: FoundLink[] = [];
  const unresolved: FoundLink[] = [];
  for (const l of links) {
    const segs = linkSegments(l.path);
    const hits = routes.filter((r) => routeTakes(r, segs));
    if (hits.length === 0) {
      (segs.includes(VAR) ? unresolved : broken).push(l);
      continue;
    }
    // The most specific route takes it (a static segment before a [param]).
    const best = hits.sort((a, b) => a.segments.filter(isDynamic).length - b.segments.filter(isDynamic).length)[0];
    inbound.set(best.path, (inbound.get(best.path) ?? 0) + 1);
  }
  return { routes, links, uncertain, broken, unresolved, inbound };
}

/** Routes nobody links to, minus the ones reached from outside (home page, legal pages, sign-in…). */
export function orphans(g: LinkGraph, exceptions: readonly string[]): string[] {
  return g.routes.filter((r) => (g.inbound.get(r.path) ?? 0) === 0 && !exceptions.includes(r.path)).map((r) => r.path);
}

/** docs/link-graph-report.md: the same every run for the same source (no date, sorted). */
export function linkGraphReport(g: LinkGraph, orphanList: readonly string[], exceptions: readonly string[]): string {
  const at = (x: { file: string; line: number }) => `\`${x.file}:${x.line}\``;
  const lines: string[] = [
    '# Đồ thị liên kết (N0)',
    '',
    'Tạo bởi `tests/link-graph.test.ts` (chạy lại: `npm test` với `LINK_GRAPH_WRITE=1`). Đọc từ mã nguồn, không chạy trang.',
    '',
    '## Tổng',
    '',
    `- Route trang (app/**/page.tsx): ${g.routes.length}`,
    `- Liên kết nội bộ quét được: ${g.links.length}`,
    `- Đường dẫn sai: ${g.broken.length}`,
    `- Route mồ côi (không có liên kết vào, trừ ngoại lệ): ${orphanList.length}`,
    `- Liên kết không chắc (ghép bằng biến): ${g.uncertain.length + g.unresolved.length}`,
    '',
    '## Đường dẫn sai',
    '',
    ...(g.broken.length ? g.broken.map((b) => `- \`${b.raw}\` ở ${at(b)}`) : ['Không có.']),
    '',
    '## Route mồ côi',
    '',
    ...(orphanList.length ? orphanList.map((p) => `- \`${p}\``) : ['Không có.']),
    '',
    `Ngoại lệ (vào từ ngoài, không cần liên kết vào): ${exceptions.map((e) => `\`${e}\``).join(', ')}.`,
    '',
    '## Số liên kết vào mỗi route',
    '',
    '| Route | Liên kết vào |',
    '|---|---|',
    ...g.routes.map((r) => `| \`${r.path}\` | ${g.inbound.get(r.path) ?? 0} |`),
    '',
    '## Liên kết không chắc',
    '',
    'Đường dẫn ghép bằng biến hoặc hàm: không đoán được trang đích, không tính là lỗi.',
    '',
    ...g.unresolved.map((u) => `- \`${u.raw}\` ở ${at(u)} (phần biến không khớp route nào)`),
    ...g.uncertain.map((u) => `- \`${u.expr.replace(/`/g, "'")}\` ở ${at(u)}`),
    '',
  ];
  return lines.join('\n');
}
