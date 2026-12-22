import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTACT_EMAIL, SITE_FOOTER_LINKS, soundLicenceSettled } from '../src/components/site/siteLinks';

// N5 (21/12/2026): /privacy, /terms, /credits; the site footer on the pages that need it (never in
// app/layout.tsx, so never on a full-screen game); /game-kit-demo not indexed.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const pageOf = (href: string) => join(ROOT, 'app', href, 'page.tsx');

describe('N5: the legal pages', () => {
  it('/privacy, /terms and /credits exist', () => {
    for (const p of ['privacy', 'terms', 'credits']) assert.ok(existsSync(pageOf(p)), p);
  });

  it('each: back to the home page, one h1, the date, the footer; Vietnamese; text 16 px', () => {
    const frame = src('src/components/site/LegalPage.tsx');
    assert.match(frame, /href="\/"[\s\S]*← Về trang chủ/);
    assert.equal((frame.match(/<h1/g) ?? []).length, 1);
    assert.match(frame, /Cập nhật: \{LEGAL_UPDATED\}/);
    assert.match(frame, /<SiteFooter tone="light" \/>/);
    assert.ok(!/text-(xs|sm)\b/.test(frame));
    for (const p of ['app/privacy/page.tsx', 'app/terms/page.tsx']) {
      const page = src(p);
      assert.match(page, /<LegalPage/);
      assert.ok(!/text-(xs|sm)\b|border-l-4/.test(page), p);
    }
    const credits = src('app/credits/page.tsx');
    assert.match(credits, /← Về trang chủ/);
    assert.match(credits, /Cập nhật: \{LEGAL_UPDATED\}/);
    assert.match(credits, /<SiteFooter tone="light" \/>/);
    assert.ok(!/text-(xs|sm)\b/.test(credits));
  });

  it('/privacy: no selling, no ads, how to ask for deletion (the email), Supabase, Vercel, Gemini', () => {
    const p = src('app/privacy/page.tsx');
    for (const s of ['Không bán dữ liệu', 'Không hiện quảng cáo', 'Supabase', 'Vercel', 'Google Gemini', 'mã lớp', '14 ngày']) assert.ok(p.includes(s), s);
    // Đạt's five points (21/12/2026).
    assert.ok(p.includes('Dữ liệu được lưu cho tới khi bạn yêu cầu xoá; hiện chưa có cơ chế tự động xoá.'));
    assert.ok(!/vùng máy chủ|region|ảnh đại diện Google/i.test(p));
    assert.ok(p.includes('gia sư chịu trách nhiệm xin phép phụ huynh'));
    assert.ok(p.includes('chưa qua thẩm định pháp lý'));
    assert.ok(p.includes('Không dùng dịch vụ thống kê hay quảng cáo của bên thứ ba. Máy chủ (Vercel) có nhật ký truy cập kỹ thuật thông thường.'));
    assert.equal(CONTACT_EMAIL, 'datnguyenelando@gmail.com');
    assert.match(p, /mailto:\$\{CONTACT_EMAIL\}/);
  });

  it('/terms: a draft, not legal advice; the tutor answers for their content; "như hiện có"', () => {
    const t = src('app/terms/page.tsx');
    for (const s of ['không phải là tư vấn pháp lý', 'Gia sư chịu trách nhiệm', 'Không lạm dụng', 'như hiện có', 'có thể thay đổi']) assert.ok(t.includes(s), s);
  });

  it('/credits: a sound whose licence is still to be checked is left out', () => {
    assert.equal(soundLicenceSettled('CC0'), true);
    assert.equal(soundLicenceSettled('Public domain (theo trang)'), true);
    assert.equal(soundLicenceSettled('CC0 (theo ghi chú trước; chưa kiểm lại trang gốc)'), false);
    const credits = src('app/credits/page.tsx');
    assert.match(credits, /if \(!soundLicenceSettled\(s\.license\)\) continue;/);
    for (const f of ["'Geist'", "'Geist Mono'", "'Be Vietnam Pro'", "'Baloo 2'"]) assert.ok(credits.includes(f), f);
    assert.ok(credits.includes("'SIL Open Font License 1.1'"));
    assert.ok(!credits.includes('characters/thumbs'), 'the 62 character images stay off until Đạt gives their source');
  });
});

describe('N5: the site footer', () => {
  it('three links, each to a page that exists', () => {
    assert.deepEqual(SITE_FOOTER_LINKS.map((l) => [l.label, l.href]), [['Ghi công', '/credits'], ['Quyền riêng tư', '/privacy'], ['Điều khoản', '/terms']]);
    for (const l of SITE_FOOTER_LINKS) assert.ok(existsSync(pageOf(l.href.slice(1))), l.href);
    const footer = src('src/components/site/SiteFooter.tsx');
    assert.match(footer, /SITE_FOOTER_LINKS\.map/);
    assert.match(footer, /min-h-11[^`]*text-base/);
    assert.match(footer, /\{PRODUCT_NAME\}/);
  });

  it('on the home page, /tools, the tutor frame, the tutor and student sign-in; not in app/layout.tsx', () => {
    for (const f of ['app/page.tsx', 'src/components/tools/ToolsHub.tsx', 'src/components/tutor/TutorShell.tsx', 'src/components/auth/TutorGate.tsx', 'src/components/student/StudentLogin.tsx']) {
      assert.match(src(f), /<SiteFooter( tone="(dark|light)")? \/>/, f);
    }
    assert.ok(!src('app/layout.tsx').includes('SiteFooter'), 'never over a full-screen game');
  });

  it('/game-kit-demo is not indexed', () => {
    assert.match(src('app/game-kit-demo/page.tsx'), /robots: \{ index: false/);
  });
});
