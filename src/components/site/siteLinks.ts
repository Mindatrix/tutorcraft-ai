// N5 (21/12/2026): the links of the site footer (SiteFooter.tsx), and the product name.

export const PRODUCT_NAME = 'TutorCraft';

export const SITE_FOOTER_LINKS: readonly { label: string; href: string }[] = [
  { label: 'Ghi công', href: '/credits' },
  { label: 'Quyền riêng tư', href: '/privacy' },
  { label: 'Điều khoản', href: '/terms' },
];

/** The date the legal pages were last changed (shown on them). */
export const LEGAL_UPDATED = '21/12/2026';
/** Where to ask for your data to be deleted (Đạt, N5). */
export const CONTACT_EMAIL = 'datnguyenelando@gmail.com';

/** /credits: a sound whose licence is still to be checked ("chưa kiểm lại trang gốc") is not listed as settled. */
export function soundLicenceSettled(license: string): boolean {
  return !/chưa kiểm|chờ xác nhận/i.test(license);
}
